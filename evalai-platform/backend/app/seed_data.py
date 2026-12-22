"""Demo dataset definition: batches, students, assignments and rubrics."""

DEMO_PASSWORD = "demo123"

FIRST = ["Aditi", "Rohan", "Sneha", "Vikram", "Priya", "Karan", "Ananya", "Rahul", "Ishita", "Siddharth", "Meera",
         "Arjun", "Pooja", "Nikhil", "Tanvi", "Yash", "Riya", "Kabir", "Divya", "Harsh", "Neha", "Aman", "Shreya",
         "Varun", "Kavya", "Manav", "Sakshi", "Dev", "Isha", "Omkar", "Nisha", "Parth", "Simran", "Tushar", "Zoya",
         "Akash", "Bhavna", "Chirag", "Esha", "Farhan"]
LAST = ["Sharma", "Patel", "Iyer", "Reddy", "Nair", "Gupta", "Joshi", "Kulkarni", "Desai", "Menon", "Rao", "Singh",
        "Verma", "Kapoor", "Bose", "Pillai", "Shetty", "Mishra", "Chauhan", "Malhotra"]

# batch: (domain, mean %, sd, late probability, submit probability)
BATCHES = {
    "DA-03": ("DA", 74, 10, 0.08, 0.93), "DA-04": ("DA", 63, 12, 0.18, 0.86),
    "DS-06": ("DS", 72, 10, 0.09, 0.92), "DS-07": ("DS", 67, 12, 0.13, 0.88),
    "FSD-11": ("FSD", 76, 9, 0.07, 0.95), "FSD-12": ("FSD", 54, 13, 0.34, 0.72),
    "GAI-02": ("GenAI", 70, 11, 0.12, 0.90), "GAI-03": ("GenAI", 52, 12, 0.24, 0.76),
}
STUDENTS_PER_BATCH = 9

OFFSETS = {
    "Indexing & performance": -18, "Window functions": -9, "CTE usage": -4, "Readability & comments": 4,
    "Data leakage prevention": -16, "Model validation (cross-validation)": -7, "EDA & data understanding": 5,
    "Code quality & documentation": 2, "JWT & security": -12, "Testing": -15, "Error handling": -6,
    "REST API design": 5, "Prompt-injection defense": -20, "Prompt guardrails": -9, "RAG chunking strategy": -5,
    "Dashboard design & visuals": 3, "Data persistence": -2,
}


def C(name: str, desc: str, marks: float = 10) -> tuple[str, str, float]:
    return (name, desc, marks)


TEMPLATES = {
    "DA": [
        ("Sales Analytics with Advanced SQL", -18,
         "Using the orders, customers and regions tables, write SQL to report monthly revenue by region, rank regions "
         "within each month, compute month-over-month growth, and identify the top 10 customers by lifetime value. "
         "Queries must be efficient on a 5M-row orders table.",
         [C("Query correctness", "Every business question is answered with correct results."),
          C("CTE usage", "Complex logic is broken into readable common table expressions (WITH ... AS)."),
          C("Window functions", "Rankings, running totals and period comparisons use window functions."),
          C("Indexing & performance", "Suitable indexes are proposed; queries avoid unnecessary full scans."),
          C("Readability & comments", "Consistent formatting, meaningful aliases and explanatory comments.")]),
        ("Customer Cohort Retention Analysis", -5,
         "Build a monthly cohort retention table from the subscriptions data: assign each customer to their signup "
         "cohort, compute retention for months 1-6, and summarise churn KPIs by acquisition channel.",
         [C("Query correctness", "Cohort assignment and retention percentages are correct."),
          C("Window functions", "Uses window functions (e.g. MIN() OVER, LAG) to derive cohorts and periods."),
          C("Aggregation & KPIs", "KPIs are aggregated with GROUP BY and clearly named."),
          C("Indexing & performance", "Indexes and filters keep the queries efficient."),
          C("Readability & comments", "Queries are formatted, aliased and commented.")]),
        ("Retail KPI Dashboard", 6,
         "Prepare the data with SQL and build a dashboard of five retail KPIs (revenue, AOV, conversion, repeat rate, "
         "margin) with filters for region and month. Add three written insights for the business team.",
         [C("Data preparation (SQL)", "Clean, joined and aggregated source tables for the dashboard."),
          C("KPI definitions", "Each KPI is defined precisely and computed correctly."),
          C("Dashboard design & visuals", "Appropriate chart types, labels, filters and layout.", 15),
          C("Insights & storytelling", "Clear, data-backed insights and recommendations.", 15)]),
    ],
    "DS": [
        ("Customer Churn Prediction", -12,
         "Predict which telecom customers will churn next month. Perform EDA, build a leakage-safe preprocessing and "
         "modelling pipeline, validate with cross-validation, and report ROC-AUC with an interpretation of results.",
         [C("EDA & data understanding", "Explores distributions, missing values, class balance and key relationships."),
          C("Data leakage prevention", "Splits data before fitting any preprocessing; uses pipelines correctly."),
          C("Model validation (cross-validation)", "Uses (stratified) K-fold cross-validation for model selection."),
          C("Metrics & ROC-AUC", "Reports ROC-AUC and suitable metrics for an imbalanced target, with interpretation."),
          C("Code quality & documentation", "Readable, well-structured notebook with markdown explanations.")]),
        ("Loan Default Risk Model", -4,
         "Build a model that estimates the probability of loan default. Engineer features from the applicant and "
         "bureau tables, prevent leakage, validate with cross-validation and explain the main risk drivers.",
         [C("Data cleaning & feature engineering", "Handles missing values, encodes categoricals and creates useful features."),
          C("Data leakage prevention", "No information from the test set or the future leaks into training."),
          C("Model validation (cross-validation)", "Robust cross-validation strategy and fair model comparison."),
          C("Metrics & ROC-AUC", "ROC-AUC plus precision/recall at a chosen threshold."),
          C("Documentation & insights", "Explains the approach and the main drivers of default risk.")]),
        ("House Price Regression", 5,
         "Predict house sale prices from the housing dataset. Explore the data, engineer features, train and tune at "
         "least two regression models, and compare them with appropriate regression metrics.",
         [C("EDA & data understanding", "Explores target distribution, outliers and feature relationships."),
          C("Feature engineering", "Encodes, imputes and transforms features inside a pipeline."),
          C("Model training & tuning", "Trains at least two models and tunes hyperparameters with cross-validation."),
          C("Regression metrics", "Reports RMSE/MAE/R² and interprets errors."),
          C("Documentation & insights", "Markdown narrative explaining decisions and conclusions.")]),
    ],
    "FSD": [
        ("Task Manager REST API", -15,
         "Build a REST API for a task manager with user registration and login, JWT-protected CRUD endpoints for "
         "tasks, input validation and consistent error responses.",
         [C("REST API design", "Resource-oriented routes, correct HTTP methods and status codes."),
          C("JWT & security", "Password hashing, signed JWTs, protected routes, secrets from environment."),
          C("Error handling", "Consistent error responses; failures are caught and reported clearly."),
          C("Input validation", "Request bodies are validated with a schema."),
          C("Project structure", "Routes, models, services and config are separated.")]),
        ("E-commerce Cart Service", -6,
         "Implement a cart and checkout service: add/remove items, apply coupons, compute totals and persist orders. "
         "Include automated tests for the pricing logic.",
         [C("REST API design", "Clear endpoints for cart and checkout operations."),
          C("Data persistence", "Orders and carts are stored through an ORM with a defined schema."),
          C("Error handling", "Invalid operations return meaningful errors."),
          C("JWT & security", "Only authenticated users can modify their own cart."),
          C("Testing", "Automated tests cover pricing and coupon rules.")]),
        ("Notes App with Authentication", 7,
         "Build a full-stack notes app: React frontend, REST backend, sign-up/login with JWT, and CRUD for notes "
         "with search.",
         [C("Frontend UI", "Usable React interface with forms, loading and error states."),
          C("REST API design", "Well-designed endpoints for notes and auth."),
          C("JWT & security", "Secure auth flow and protected routes."),
          C("Error handling", "Errors are handled on both client and server."),
          C("Project structure", "Clean separation of frontend, backend and configuration.")]),
    ],
    "GenAI": [
        ("Policy Q&A Assistant with RAG", -14,
         "Build an assistant that answers employee questions from the HR policy PDFs using retrieval-augmented "
         "generation. Chunk and embed the documents, retrieve relevant passages, and guard against hallucination and "
         "prompt injection.",
         [C("RAG chunking strategy", "Sensible chunk size and overlap; documents embedded into a vector store."),
          C("Retrieval quality", "Relevant top-k retrieval; answers grounded in retrieved passages."),
          C("Prompt guardrails", "System prompt restricts answers to the context; refuses when unsure."),
          C("Prompt-injection defense", "Untrusted input is delimited and override attempts are detected."),
          C("Code quality & documentation", "Readable code and a README explaining design choices.")]),
        ("Support Ticket Summariser", -5,
         "Use an LLM to summarise customer support tickets into a fixed JSON schema (issue, sentiment, priority, "
         "next action), validating the output and handling API failures.",
         [C("Prompt design", "Clear instructions, schema and few-shot examples."),
          C("Prompt guardrails", "Output is validated against the schema; unsafe content handled."),
          C("Prompt-injection defense", "Ticket text cannot override the instructions."),
          C("LLM integration & error handling", "Timeouts, retries and graceful failures around model calls."),
          C("Documentation", "README with setup, prompt rationale and limitations.")]),
        ("Customer Support Chatbot", 8,
         "Build a support chatbot grounded in the product FAQ using RAG, with guardrails, injection defense and a "
         "simple chat UI.",
         [C("RAG chunking strategy", "Chunking and retrieval tuned for FAQ content."),
          C("Prompt guardrails", "Grounded answers, refusals and safe output."),
          C("Prompt-injection defense", "Defends against jailbreak and override attempts."),
          C("LLM integration & error handling", "Robust model calls with error handling."),
          C("Documentation", "Clear README and design notes.")]),
    ],
}

FACULTY = {
    "DA": ("faculty@evalai.demo", "Prof. Neha Kulkarni", "Faculty, Data Analytics & Data Science"),
    "DS": ("faculty@evalai.demo", "Prof. Neha Kulkarni", "Faculty, Data Analytics & Data Science"),
    "FSD": ("arjun.menon@evalai.demo", "Prof. Arjun Menon", "Faculty, Full Stack Development"),
    "GenAI": ("kavya.rao@evalai.demo", "Dr. Kavya Rao", "Faculty, Generative AI"),
}
