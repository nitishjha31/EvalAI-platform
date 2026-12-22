"""Code & notebook parser.

Turns any submission (single file, pasted code, .zip archive or GitHub repository) into
  * a list of readable files for the faculty code preview, and
  * a structural summary (imports, functions, error handling, notebook cells, SQL features ...)
that both evaluation engines use.
"""
import ast
import io
import json
import re
import zipfile
from pathlib import PurePosixPath

TEXT_EXTENSIONS = {
    ".py": "python", ".ipynb": "notebook", ".sql": "sql", ".js": "javascript", ".jsx": "javascript",
    ".ts": "typescript", ".tsx": "typescript", ".html": "html", ".css": "css", ".md": "markdown",
    ".json": "json", ".txt": "text", ".yml": "yaml", ".yaml": "yaml", ".toml": "toml", ".env.example": "text",
}
SKIP_DIRS = {"node_modules", ".git", "__pycache__", ".venv", "venv", "env", "dist", "build", ".next",
             ".ipynb_checkpoints", "__MACOSX", ".idea", ".vscode"}
SKIP_FILES = {"package-lock.json", "yarn.lock", "pnpm-lock.yaml"}
MAX_FILE_CHARS = 120_000
MAX_TOTAL_CHARS = 600_000
MAX_FILES = 60


def language_for(path: str) -> str:
    p = path.lower()
    for ext, lang in TEXT_EXTENSIONS.items():
        if p.endswith(ext):
            return lang
    return "text"


def guess_language(code: str) -> str:
    c = code.lower()
    if re.search(r"\bselect\b[\s\S]+\bfrom\b", c) and not re.search(r"^\s*(def |import |from \w+ import)", c, re.M):
        return "sql"
    if re.search(r"^\s*(def |import |from \w+ import|class \w+[:(])", code, re.M):
        return "python"
    if re.search(r"\b(const|let|function|=>|require\(|export )", code):
        return "javascript"
    return "text"


def ext_for(language: str) -> str:
    return {"python": ".py", "sql": ".sql", "javascript": ".js", "typescript": ".ts"}.get(language, ".txt")


def decode(data: bytes) -> str:
    for enc in ("utf-8", "utf-8-sig", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


# --------------------------------------------------------------------------- extraction

def files_from_zip(data: bytes) -> list[tuple[str, str]]:
    """Return (path, text) for readable source files inside a zip archive."""
    out: list[tuple[str, str]] = []
    total = 0
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        names = [n for n in zf.namelist() if not n.endswith("/")]
        # GitHub archives wrap everything in one top-level folder; strip it for readability
        prefix = ""
        tops = {n.split("/", 1)[0] for n in names if "/" in n}
        if len(tops) == 1 and all("/" in n for n in names):
            prefix = tops.pop() + "/"
        for name in sorted(names):
            rel = name[len(prefix):] if prefix and name.startswith(prefix) else name
            parts = PurePosixPath(rel).parts
            if any(p in SKIP_DIRS for p in parts) or PurePosixPath(rel).name in SKIP_FILES:
                continue
            if language_for(rel) == "text" and not rel.lower().endswith((".txt", "readme")):
                continue
            info = zf.getinfo(name)
            if info.file_size > 2_000_000:
                continue
            text = decode(zf.read(name))
            total += len(text)
            if total > MAX_TOTAL_CHARS or len(out) >= MAX_FILES:
                break
            out.append((rel, text))
    return out


def notebook_to_text(raw: str) -> tuple[str, dict]:
    """Readable form of a .ipynb plus cell statistics."""
    nb = json.loads(raw)
    cells = nb.get("cells", [])
    chunks, code_cells, md_cells, headings, outputs = [], [], [], [], 0
    for i, cell in enumerate(cells, 1):
        src = cell.get("source", "")
        src = "".join(src) if isinstance(src, list) else str(src)
        ctype = cell.get("cell_type")
        if ctype == "markdown":
            md_cells.append(src)
            headings += [h.strip("# ").strip() for h in src.splitlines() if h.lstrip().startswith("#")]
            chunks.append(f"# %% [markdown] cell {i}\n" + "\n".join("# " + ln for ln in src.splitlines()))
        elif ctype == "code":
            code_cells.append(src)
            if cell.get("outputs"):
                outputs += 1
            chunks.append(f"# %% cell {i}\n{src}")
    stats = {
        "code_cells": len(code_cells), "markdown_cells": len(md_cells), "cells_with_output": outputs,
        "headings": headings[:20], "code": "\n\n".join(code_cells),
        "markdown_words": sum(len(m.split()) for m in md_cells),
    }
    return "\n\n".join(chunks), stats


# --------------------------------------------------------------------------- analysis

def _analyse_python(code: str, summary: dict) -> None:
    try:
        tree = ast.parse(code)
    except SyntaxError as exc:
        summary["syntax_errors"].append(f"line {exc.lineno}: {exc.msg}")
        summary["functions"] += re.findall(r"^\s*def\s+(\w+)", code, re.M)
        summary["imports"] += [a or b for a, b in re.findall(
            r"^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))", code, re.M)]
        summary["error_handling"] += len(re.findall(r"^\s*try\s*:", code, re.M))
        return
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            summary["imports"] += [a.name for a in node.names]
        elif isinstance(node, ast.ImportFrom) and node.module:
            summary["imports"].append(node.module)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            summary["functions"].append(node.name)
            if ast.get_docstring(node):
                summary["docstrings"] += 1
        elif isinstance(node, ast.ClassDef):
            summary["classes"].append(node.name)
            if ast.get_docstring(node):
                summary["docstrings"] += 1
        elif isinstance(node, ast.Try):
            summary["error_handling"] += 1
        elif isinstance(node, ast.Raise):
            summary["raises"] += 1
    if ast.get_docstring(tree):
        summary["docstrings"] += 1


def _analyse_js(code: str, summary: dict) -> None:
    summary["imports"] += re.findall(r"""import\s+[\s\S]*?from\s+['"]([^'"]+)['"]""", code)
    summary["imports"] += re.findall(r"""require\(\s*['"]([^'"]+)['"]\s*\)""", code)
    summary["functions"] += re.findall(r"function\s+(\w+)\s*\(", code)
    summary["functions"] += re.findall(r"(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>", code)
    summary["classes"] += re.findall(r"class\s+(\w+)", code)
    summary["error_handling"] += len(re.findall(r"\btry\s*\{", code)) + len(re.findall(r"\.catch\(", code))
    summary["raises"] += len(re.findall(r"\bthrow\s+", code))
    summary["routes"] += [f"{m.upper()} {p}" for m, p in re.findall(
        r"""(?:app|router)\.(get|post|put|patch|delete)\(\s*['"`]([^'"`]+)""", code)]


def _analyse_sql(code: str, summary: dict) -> None:
    c = code.lower()
    sql = summary["sql"]
    sql["queries"] += len(re.findall(r"\bselect\b", c))
    sql["ctes"] += len(re.findall(r"\b(?:with|,)\s*(?:recursive\s+)?\w+\s+as\s*\(", c))
    sql["window_functions"] += len(re.findall(r"\bover\s*\(", c))
    sql["partition_by"] += len(re.findall(r"partition\s+by", c))
    sql["joins"] += len(re.findall(r"\bjoin\b", c))
    sql["indexes"] += len(re.findall(r"create\s+(?:unique\s+)?index", c))
    sql["group_by"] += len(re.findall(r"group\s+by", c))
    sql["subqueries"] += len(re.findall(r"\(\s*select\b", c))


def _python_routes(code: str, summary: dict) -> None:
    summary["routes"] += [f"{m.upper()} {p}" for m, p in re.findall(
        r"""@(?:app|router|\w+)\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)""", code)]
    summary["routes"] += [f"ROUTE {p}" for p in re.findall(r"""@\w+\.route\(\s*['"]([^'"]+)""", code)]


def _comment_lines(code: str, language: str) -> int:
    if language in ("python", "notebook"):
        return len(re.findall(r"^\s*#", code, re.M))
    if language == "sql":
        return len(re.findall(r"^\s*--", code, re.M)) + code.count("/*")
    if language in ("javascript", "typescript"):
        return len(re.findall(r"^\s*//", code, re.M)) + code.count("/*")
    return 0


def analyse(files: list[tuple[str, str]]) -> tuple[list[dict], dict, str]:
    """Return (preview_files, summary, combined_code)."""
    summary = {
        "languages": [], "file_count": 0, "total_lines": 0, "comment_lines": 0, "imports": [], "functions": [],
        "classes": [], "docstrings": 0, "error_handling": 0, "raises": 0, "routes": [], "syntax_errors": [],
        "notebook": None, "has_readme": False,
        "sql": {"queries": 0, "ctes": 0, "window_functions": 0, "partition_by": 0, "joins": 0, "indexes": 0,
                "group_by": 0, "subqueries": 0},
    }
    preview, code_parts = [], []
    for path, text in files:
        lang = language_for(path)
        content = text
        if PurePosixPath(path).name.lower().startswith("readme"):
            summary["has_readme"] = True
        if lang == "notebook":
            try:
                content, stats = notebook_to_text(text)
            except (json.JSONDecodeError, AttributeError, TypeError):
                summary["syntax_errors"].append(f"{path}: not a valid Jupyter notebook")
                stats = None
            if stats:
                nb = summary["notebook"] or {"code_cells": 0, "markdown_cells": 0, "cells_with_output": 0,
                                             "headings": [], "markdown_words": 0}
                for k in ("code_cells", "markdown_cells", "cells_with_output", "markdown_words"):
                    nb[k] += stats[k]
                nb["headings"] = (nb["headings"] + stats["headings"])[:20]
                summary["notebook"] = nb
                _analyse_python(stats["code"], summary)
                _python_routes(stats["code"], summary)
                summary["comment_lines"] += _comment_lines(stats["code"], "python")
                code_parts.append(f"### FILE: {path} (notebook)\n{content}")
        else:
            if lang == "python":
                _analyse_python(text, summary)
                _python_routes(text, summary)
            elif lang in ("javascript", "typescript"):
                _analyse_js(text, summary)
            if lang == "sql" or (lang == "python" and re.search(r"\bselect\b[\s\S]+?\bfrom\b", text, re.I)):
                _analyse_sql(text, summary)
            summary["comment_lines"] += _comment_lines(text, lang)
            code_parts.append(f"### FILE: {path}\n{text}")
        if lang not in summary["languages"]:
            summary["languages"].append(lang)
        summary["total_lines"] += content.count("\n") + 1
        preview.append({"path": path, "language": lang, "content": content[:MAX_FILE_CHARS]})
    summary["file_count"] = len(preview)
    summary["imports"] = sorted(set(summary["imports"]))[:60]
    summary["functions"] = summary["functions"][:80]
    summary["classes"] = summary["classes"][:40]
    summary["routes"] = summary["routes"][:40]
    lines = max(summary["total_lines"], 1)
    summary["comment_ratio"] = round(summary["comment_lines"] / lines, 3)
    return preview, summary, "\n\n".join(code_parts)
