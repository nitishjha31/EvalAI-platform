"""Domain-aware semantic heuristic engine.

Used when no Gemini key is available (offline / demo reliability) or when the AI call fails.
Each rubric criterion is matched to one or more *concepts* by its name and description; each
concept looks for concrete evidence in the parsed submission. Marks scale with the evidence found,
and every mark comes with a short, factual justification naming what was and was not found.
"""
import re
from dataclasses import dataclass, field
from typing import Callable, Optional


@dataclass
class Concept:
    key: str
    label: str
    aliases: list[str]
    signals: list[tuple[str, str]] = field(default_factory=list)  # (regex, human label)
    tip: str = ""
    domains: tuple[str, ...] = ()  # empty = all domains
    custom: Optional[Callable] = None  # custom(code, summary, ctx) -> (score, found, missing)


def _signals(code: str, signals: list[tuple[str, str]]) -> tuple[list[str], list[str]]:
    found, missing = [], []
    for pattern, label in signals:
        (found if re.search(pattern, code, re.I | re.M) else missing).append(label)
    return found, missing


def _strength(found: int, total: int) -> float:
    if total == 0:
        return 0.5
    if found == 0:
        return 0.15
    need = min(total, 3)
    return min(1.0, 0.4 + 0.6 * min(1.0, found / need))


# ----------------------------------------------------------------------------- custom concepts

def _leakage(code: str, summary: dict, ctx: dict):
    c = code.lower()
    m = re.search(r"train_test_split\s*\(", c)  # the call, not the import
    split = m.start() if m else -1
    has_pipeline = bool(re.search(r"\bpipeline\s*\(|make_pipeline|columntransformer", c))
    if split == -1:
        return 0.2, [], ["train/test split before any preprocessing"]
    before = c[:split]
    early_fit = re.search(r"\.(fit|fit_transform)\s*\(", before)
    found = ["train_test_split used"]
    if has_pipeline:
        found.append("preprocessing wrapped in a Pipeline")
        return 1.0, found, []
    if early_fit:
        return 0.45, found, ["preprocessing fitted only after the split (a scaler/encoder is fitted before it, so test data leaks into training)"]
    return 0.75, found, ["Pipeline/ColumnTransformer to lock preprocessing to training folds"]


def _code_quality(code: str, summary: dict, ctx: dict):
    found, missing = [], []
    score = 0.3
    funcs, classes = len(summary.get("functions", [])), len(summary.get("classes", []))
    if funcs >= 2:
        score += 0.25
        found.append(f"{funcs} functions")
    else:
        missing.append("logic split into reusable functions")
    if funcs >= 4 or classes:
        score += 0.15
        if classes:
            found.append(f"{classes} classes")
    if summary.get("comment_ratio", 0) >= 0.05 or summary.get("docstrings", 0):
        score += 0.15
        found.append("comments/docstrings")
    else:
        missing.append("comments or docstrings")
    if not summary.get("syntax_errors") and summary.get("total_lines", 0) > 15:
        score += 0.15
    if summary.get("syntax_errors"):
        missing.append("code that parses without syntax errors")
        score -= 0.2
    return max(0.1, min(1.0, score)), found, missing


def _documentation(code: str, summary: dict, ctx: dict):
    found, missing = [], []
    score = 0.2
    nb = summary.get("notebook") or {}
    if nb.get("markdown_cells", 0) >= 3 or summary.get("has_readme"):
        score += 0.3
        found.append(f"{nb.get('markdown_cells', 0)} markdown cells" if nb else "README file")
    else:
        missing.append("markdown narrative or README")
    if summary.get("comment_ratio", 0) >= 0.08:
        score += 0.25
        found.append("inline comments")
    else:
        missing.append("inline comments explaining key steps")
    if summary.get("docstrings", 0) or len(nb.get("headings", [])) >= 2:
        score += 0.25
        found.append("docstrings/section headings")
    return min(1.0, score), found, missing


STOP = set("""the a an and or of to in for on with by from as is are be this that these those your you
using use used into each per should must will can will at it its their they them also any all than then
build create write develop implement project assignment dataset data task given following based""".split())


def _relevance(code: str, summary: dict, ctx: dict):
    words = [w for w in re.findall(r"[a-z][a-z_]{3,}", ctx.get("problem", "").lower()) if w not in STOP]
    keywords = sorted(set(words), key=words.index)[:25]
    if not keywords:
        return 0.6, ["submission addresses the task"], []
    c = code.lower()
    hit = [w for w in keywords if w in c]
    frac = len(hit) / len(keywords)
    score = 0.3 + 0.7 * min(1.0, frac * 1.6)
    if summary.get("syntax_errors"):
        score -= 0.15
    found = [f"covers task terms: {', '.join(hit[:5])}"] if hit else []
    missing = [f"task terms not addressed: {', '.join([w for w in keywords if w not in hit][:4])}"] if frac < 0.6 else []
    if summary.get("total_lines", 0) < 8:
        score = min(score, 0.35)
        missing.append("a complete solution (submission is very short)")
    return max(0.1, min(1.0, score)), found, missing


def _error_handling(code: str, summary: dict, ctx: dict):
    n = summary.get("error_handling", 0)
    found, missing = _signals(code, [
        (r"HTTPException|status_code|res\.status\(|response\.status", "explicit HTTP error responses"),
        (r"\braise\b|\bthrow\b", "raises/throws on invalid input"),
        (r"logging\.|logger\.|console\.error", "error logging"),
    ])
    if n:
        found.insert(0, f"{n} try/except or try/catch blocks")
    else:
        missing.insert(0, "try/except (or try/catch) around risky operations")
    score = _strength(len(found), 4)
    return score, found, missing


# ----------------------------------------------------------------------------- concept bank

CONCEPTS: list[Concept] = [
    # ---------------- Data Analytics
    Concept("cte", "CTEs", ["cte", "common table", "with clause"],
            [(r"\bwith\s+(recursive\s+)?\w+\s+as\s*\(", "WITH ... AS CTE"), (r"\)\s*,\s*\w+\s+as\s*\(", "chained CTEs")],
            "Break the query into named CTEs (WITH ... AS) so each step is readable and testable.", ("DA",)),
    Concept("window", "window functions", ["window", "rank", "partition", "running", "row_number", "lag", "lead", "moving"],
            [(r"\bover\s*\(", "OVER() clause"), (r"partition\s+by", "PARTITION BY"),
             (r"row_number|dense_rank|\brank\s*\(|\blag\s*\(|\blead\s*\(|ntile", "ranking/offset functions"),
             (r"rows\s+between|range\s+between", "window frame")],
            "Use window functions (ROW_NUMBER, LAG, SUM() OVER (PARTITION BY ...)) instead of self-joins.", ("DA",)),
    Concept("indexing", "indexing & performance", ["index", "performance", "optimi", "efficien"],
            [(r"create\s+(unique\s+)?index", "CREATE INDEX"), (r"\bexplain\b", "EXPLAIN plan"),
             (r"\blimit\b|\btop\s+\d", "result limiting")],
            "Add indexes on join/filter columns and check the plan with EXPLAIN.", ("DA",)),
    Concept("joins", "joins", ["join", "relationship", "combine", "merge"],
            [(r"\b(inner|left|right|full)?\s*join\b", "JOINs"), (r"\bon\s+\w+\.\w+\s*=", "explicit join keys"),
             (r"\.merge\(", "pandas merge")],
            "Join tables on explicit keys and state the join type.", ("DA", "DS")),
    Concept("aggregation", "aggregation", ["aggregat", "group", "summar", "kpi", "metric", "total", "revenue"],
            [(r"group\s+by", "GROUP BY"), (r"\b(sum|avg|count|min|max)\s*\(", "aggregate functions"),
             (r"\bhaving\b", "HAVING"), (r"\.groupby\(", "pandas groupby")],
            "Summarise with GROUP BY and clear aggregate aliases.", ("DA",)),
    Concept("query_correctness", "query correctness", ["query", "correct", "accura", "output"],
            [(r"\bselect\b", "SELECT queries"), (r"\bwhere\b", "filters"), (r"\border\s+by\b", "ordering"),
             (r"\bas\s+\w+", "named output columns"), (r"coalesce|is\s+not\s+null|nullif", "NULL handling")],
            "Handle NULLs explicitly and name every output column.", ("DA",)),
    Concept("dashboard", "dashboard/visuals", ["dashboard", "visual", "chart", "plot", "story"],
            [(r"plt\.|matplotlib|seaborn|sns\.", "matplotlib/seaborn"), (r"plotly|altair|bokeh", "interactive charts"),
             (r"streamlit|dash\b|recharts|chart\.js|power\s?bi|tableau", "dashboard tooling"),
             (r"title|xlabel|ylabel|legend", "labelled axes/titles")],
            "Label every chart (title, axes, units) and pick chart types that match the question."),
    # ---------------- Data Science
    Concept("eda", "EDA", ["eda", "explorat", "data understanding", "distribution", "profil"],
            [(r"\.describe\(|\.info\(", "describe/info"), (r"value_counts|\.nunique\(", "category counts"),
             (r"isnull\(\)|isna\(\)", "missing-value checks"), (r"\.corr\(|heatmap", "correlations"),
             (r"\.hist\(|histplot|boxplot|countplot|plt\.", "distribution plots")],
            "Profile the data: missing values, class balance, distributions and correlations.", ("DS", "DA")),
    Concept("leakage", "data leakage prevention", ["leak"], tip="Split first, then fit scalers/encoders inside a Pipeline so test data never influences training.",
            domains=("DS",), custom=_leakage),
    Concept("cv", "cross-validation", ["cross", "validation", "cv", "k-fold", "kfold", "fold"],
            [(r"cross_val_score|cross_validate", "cross_val_score/cross_validate"),
             (r"stratifiedkfold|\bkfold\b", "K-fold splitter"), (r"gridsearchcv|randomizedsearchcv", "CV-based tuning"),
             (r"stratif", "stratification")],
            "Validate with (stratified) K-fold cross-validation rather than a single split.", ("DS",)),
    Concept("metrics", "evaluation metrics", ["roc", "auc", "metric", "evaluat", "precision", "recall", "f1", "score"],
            [(r"roc_auc|roc_curve|\bauc\s*\(", "ROC-AUC"), (r"f1_score|precision_score|recall_score", "precision/recall/F1"),
             (r"classification_report|confusion_matrix", "classification report"),
             (r"mean_squared_error|mean_absolute_error|r2_score|rmse", "regression metrics")],
            "Report metrics that fit the problem (ROC-AUC, precision/recall for imbalance) and interpret them.", ("DS",)),
    Concept("modeling", "modelling", ["model", "algorithm", "train", "classif", "regress", "predict"],
            [(r"\.fit\(", "model training"), (r"\.predict(_proba)?\(", "predictions"),
             (r"logisticregression|randomforest|xgb|lightgbm|gradientboost|decisiontree|linearregression", "named estimators"),
             (r"random_state", "reproducible seeds")],
            "Compare at least one baseline with a stronger model and fix random seeds.", ("DS",)),
    Concept("features", "feature engineering", ["feature", "preprocess", "encod", "scal", "imput", "clean"],
            [(r"onehotencoder|get_dummies|labelencoder|ordinalencoder", "categorical encoding"),
             (r"standardscaler|minmaxscaler|robustscaler", "feature scaling"), (r"simpleimputer|fillna|dropna", "missing-value handling"),
             (r"columntransformer", "ColumnTransformer")],
            "Encode categoricals and impute/scale numerics inside the training pipeline.", ("DS",)),
    # ---------------- Full Stack Development
    Concept("rest", "REST API design", ["rest", "api", "endpoint", "route", "crud", "http"],
            [(r"@(app|router)\.(get|post|put|patch|delete)|(app|router)\.(get|post|put|patch|delete)\(", "HTTP route handlers"),
             (r"\.(post|put|patch|delete)\b", "write operations (POST/PUT/DELETE)"),
             (r"/\w+/\{?:?\w+\}?|/:\w+|\{\w+_?id\}", "resource paths with IDs"),
             (r"status_code\s*=|res\.status\(|HTTP_\d{3}|status\.HTTP", "explicit status codes")],
            "Use resource-oriented routes (GET/POST/PUT/DELETE /tasks/{id}) with correct status codes.", ("FSD",)),
    Concept("auth", "JWT & security", ["jwt", "auth", "security", "token", "password", "login", "secure"],
            [(r"jwt|jsonwebtoken|jose", "JWT tokens"), (r"bearer|authorization", "Authorization header"),
             (r"bcrypt|passlib|argon2|pbkdf2|hashpw|hash_password", "password hashing"),
             (r"secret_key|process\.env|os\.getenv|os\.environ", "secrets from environment"), (r"cors|helmet|rate.?limit", "CORS/hardening")],
            "Hash passwords, sign short-lived JWTs, read secrets from the environment and protect routes.", ("FSD",)),
    Concept("validation", "input validation", ["validat", "input", "sanitiz", "schema"],
            [(r"basemodel|pydantic|marshmallow", "Pydantic/Marshmallow schemas"), (r"\bjoi\b|\bzod\b|yup|express-validator", "JS validation library"),
             (r"field\(|min_length|max_length|regex|pattern", "field constraints"), (r"422|400", "client-error responses")],
            "Validate every request body with a schema and return 400/422 with clear messages.", ("FSD", "GenAI")),
    Concept("database", "data persistence", ["database", "persist", "orm", "storage", "schema", "model"],
            [(r"sqlalchemy|mongoose|sequelize|prisma|typeorm|peewee|django\.db", "ORM"),
             (r"sqlite|postgres|mysql|mongodb", "database engine"), (r"create\s+table|declarative_base|Schema\(", "schema definition"),
             (r"commit\(\)|\.save\(\)", "transactions/saves")],
            "Persist data through an ORM with a defined schema and handle transactions.", ("FSD",)),
    Concept("frontend", "frontend/UI", ["ui", "frontend", "react", "component", "responsive", "interface", "page"],
            [(r"usestate|useeffect|react", "React components/hooks"), (r"classname=|tailwind|\.css", "styling"),
             (r"fetch\(|axios", "API calls from UI"), (r"<form|onsubmit|onchange", "forms & events")],
            "Keep components small, handle loading/error states and call the API from one client module.", ("FSD",)),
    Concept("structure", "project structure", ["structure", "architecture", "modular", "organis", "organiz", "layer"],
            [(r"### FILE: .*/", "files organised in folders"), (r"router|blueprint|controller|service", "separated routes/services"),
             (r"config|settings|\.env", "central configuration"), (r"^\s*(def|function|class)\s", "reusable units")],
            "Separate routes, services, models and configuration into their own modules."),
    # ---------------- Generative AI
    Concept("rag", "RAG chunking & retrieval", ["rag", "chunk", "retriev", "embedding", "vector", "context"],
            [(r"chunk_size|chunk_overlap|textsplitter|recursivecharacter|split_text|chunk", "document chunking"),
             (r"embed", "embeddings"), (r"faiss|chroma|pinecone|weaviate|qdrant|vectorstore|vector_store", "vector store"),
             (r"similarity_search|retriever|top_k|k\s*=\s*\d|cosine", "top-k retrieval"), (r"overlap", "chunk overlap")],
            "Chunk documents with overlap, embed them, retrieve top-k and cite the retrieved passages.", ("GenAI",)),
    Concept("guardrails", "prompt guardrails", ["guardrail", "safety", "moderat", "hallucin", "grounded", "output"],
            [(r"system_prompt|\"role\"\s*:\s*\"system\"|role=.system|systeminstruction|system_instruction", "system prompt"),
             (r"only answer|don't know|do not know|not in the context|cannot answer", "grounding/refusal rule"),
             (r"moderation|safety_settings|content_filter|guardrail", "moderation/safety settings"),
             (r"json\.loads|response_format|response_mime_type|pydantic|schema", "structured output validation"),
             (r"temperature|max_tokens|max_output_tokens", "generation limits")],
            "Ground answers in retrieved context, refuse when unsure, and validate the model's output.", ("GenAI",)),
    Concept("injection", "prompt-injection defense", ["injection", "jailbreak", "attack", "defen", "adversar"],
            [(r"injection|jailbreak", "explicit injection handling"),
             (r"ignore (all )?(previous|prior)|disregard", "detection of override phrases"),
             (r"sanitiz|escape|strip\(|re\.sub|clean_input", "input sanitising"),
             (r"allowlist|whitelist|blocklist|denylist|blocked", "allow/deny lists"),
             (r"<context>|<user_input>|delimit|```", "delimited untrusted input")],
            "Wrap user input in delimiters, strip override phrases and never let retrieved text change instructions.", ("GenAI",)),
    Concept("prompting", "prompt design", ["prompt", "template", "few-shot", "instruction"],
            [(r"prompttemplate|chatprompttemplate|template", "prompt templates"), (r"few.?shot|example", "examples in prompt"),
             (r"messages\s*=|\{context\}|\{question\}|f\"\"\"|f'''", "parameterised prompts")],
            "Keep prompts in templates with clear roles, variables and a few worked examples.", ("GenAI",)),
    Concept("llm", "LLM integration", ["llm", "integration", "generation", "chatbot", "assistant", "api call"],
            [(r"openai|gemini|anthropic|generativeai|genai|ollama|huggingface|transformers", "LLM SDK"),
             (r"langchain|llama_index|llamaindex", "orchestration framework"),
             (r"generate_content|chat\.completions|invoke\(|\.generate\(", "model calls"), (r"try\s*:|except|retry|timeout", "call error handling")],
            "Wrap model calls with timeouts, retries and error handling.", ("GenAI",)),
    # ---------------- Generic
    Concept("testing", "testing", ["test", "unit test", "verify"],
            [(r"\bassert\b|pytest|unittest", "Python tests"), (r"describe\(|it\(|expect\(|jest|vitest", "JS tests"),
             (r"test_\w+\(|def test", "named test cases")],
            "Add a few automated tests for the core logic."),
    Concept("error_handling", "error handling", ["error", "exception", "edge case", "robust", "fail"],
            tip="Wrap I/O and external calls in try/except and return clear error messages.", custom=_error_handling),
    Concept("code_quality", "code quality", ["code quality", "readab", "clean", "quality", "maintain", "style", "best practice"],
            tip="Split logic into small named functions and remove repetition.", custom=_code_quality),
    Concept("documentation", "documentation", ["document", "comment", "markdown", "readme", "explain", "docstring", "narrat", "insight", "interpret"],
            tip="Explain each step in markdown/comments and close with clear conclusions.", custom=_documentation),
    Concept("relevance", "problem coverage", ["correct", "requirement", "complete", "problem", "solution", "functional", "approach"],
            tip="Address every requirement in the problem statement explicitly.", custom=_relevance),
]


GENERIC = ("relevance", "code_quality", "documentation")


def _match_text(text: str, domain: str) -> list[Concept]:
    text = text.lower()
    matched = []
    for concept in CONCEPTS:
        if concept.domains and domain not in concept.domains:
            continue
        if any(re.search(r"(?<![a-z])" + re.escape(a), text) for a in concept.aliases):
            matched.append(concept)
    specific = [c for c in matched if c.key not in GENERIC]
    return (specific or matched)[:2]


def match_concepts(name: str, domain: str, description: str = "") -> list[Concept]:
    """Map a rubric criterion to concepts: by its name first, then by its description."""
    return (_match_text(name, domain) or _match_text(description, domain)
            or [next(c for c in CONCEPTS if c.key == "relevance")])


def _round_half(x: float) -> float:
    return round(x * 2) / 2


def evaluate(problem: str, domain: str, criteria: list[dict], summary: dict, code: str) -> dict:
    """criteria: [{id, name, description, max_marks}] -> {scores, strengths, improvements, summary}."""
    ctx = {"problem": problem, "domain": domain}
    empty = not code.strip()
    results, strengths, improvements = [], [], []
    for crit in criteria:
        concepts = match_concepts(crit["name"], domain, crit.get("description", ""))
        scores, found_all, missing_all, tips = [], [], [], []
        for concept in concepts:
            if concept.custom:
                s, found, missing = concept.custom(code, summary, ctx)
            else:
                found, missing = _signals(code, concept.signals)
                s = _strength(len(found), len(concept.signals))
            scores.append(s)
            found_all += found
            missing_all += missing
            if s < 0.65 and concept.tip:
                tips.append(concept.tip)
        ratio = 0.0 if empty else sum(scores) / len(scores)
        marks = _round_half(min(crit["max_marks"], max(0.0, ratio * crit["max_marks"])))
        if empty:
            just = "No readable code was found in the submission."
        else:
            parts = []
            if found_all:
                parts.append("Evidence: " + ", ".join(dict.fromkeys(found_all).keys()) + ".")
            if missing_all:
                parts.append("Not found: " + ", ".join(list(dict.fromkeys(missing_all).keys())[:3]) + ".")
            just = " ".join(parts) or "Limited evidence for this criterion."
        results.append({"criterion_id": crit["id"], "marks": marks, "justification": just})
        if ratio >= 0.75 and found_all:
            strengths.append(f"{crit['name']}: {', '.join(list(dict.fromkeys(found_all))[:3])}.")
        elif ratio < 0.6:
            improvements.append(f"{crit['name']}: {tips[0] if tips else 'strengthen this area with clearer evidence in code.'}")

    total = sum(r["marks"] for r in results)
    max_total = sum(c["max_marks"] for c in criteria) or 1
    pct = total / max_total * 100
    if not strengths:
        strengths = ["Submission received and parsed; see the criterion notes for what to build on."]
    if not improvements:
        improvements = ["Push further: add tests and document the reasoning behind key decisions."]
    band = "strong" if pct >= 80 else "solid" if pct >= 65 else "partial" if pct >= 45 else "limited"
    summ = (f"Heuristic evaluation: {band} coverage of the rubric ({total:g}/{max_total:g}). "
            f"Parsed {summary.get('file_count', 0)} file(s), {len(summary.get('functions', []))} functions, "
            f"{summary.get('error_handling', 0)} error-handling blocks.")
    return {"scores": results, "strengths": strengths[:4], "improvements": improvements[:4], "summary": summ}
