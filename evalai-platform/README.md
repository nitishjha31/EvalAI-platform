# EvalAI — AI-Assisted Assignment & Project Submission and Evaluation Platform

**NIRMAN Staff Hackathon 2026 · Skills and IOI**

EvalAI is one platform for submitting, evaluating and tracking technical assignments across **Data Analytics, Data Science, Full Stack Development and Generative AI**.
**AI drafts** every evaluation against the faculty's own rubric, **faculty decide** what is released, and **everyone sees progress**.

---

## 1. Run it locally (VS Code)

### Prerequisites
| Tool | Version | Check with |
|---|---|---|
| Python | 3.10 or newer | `python --version` |
| Node.js | 18 or newer (includes npm) | `node --version` |
| VS Code | any recent version | — |

### Option A: VS Code tasks (recommended)
1. Unzip the project and open the **`evalai-platform`** folder in VS Code (*File → Open Folder…*).
2. Press **Ctrl+Shift+P** (Mac: **Cmd+Shift+P**) → **Tasks: Run Task** → run these in order:
   1. `1. Setup: backend (venv + pip install)` (first time only)
   2. `2. Setup: frontend (npm install)` (first time only)
   3. `3. Run: EvalAI (backend + frontend)`
3. Open **http://localhost:5173** in your browser.

### Option B: one-click scripts
* **Windows:** double-click `start-windows.bat`
* **macOS / Linux:** `chmod +x start-mac-linux.sh && ./start-mac-linux.sh`

The first run installs everything; later runs start straight away.

### Option C: manual commands (two terminals in VS Code)

**Terminal 1: backend**
```bash
cd backend
python -m venv .venv
# Windows:            .venv\Scripts\activate
# macOS / Linux:      source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

**Terminal 2: frontend**
```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. API docs (Swagger) are at **http://localhost:8000/docs**.

On first start, the backend creates `backend/evalai.db` (SQLite) and seeds demo data automatically.

---

## 2. Demo accounts

Use the **one-click demo persona** buttons on the login page, or sign in manually. Every account's password is **`demo123`**.

| Role | Email | What you can do |
|---|---|---|
| Student | `student@evalai.demo` (Aarav Mehta, batch DS-07) | See tasks + rubrics, submit, track status, read feedback |
| Faculty | `faculty@evalai.demo` (Prof. Neha Kulkarni, DA + DS) | Create assignments & rubrics, review AI drafts, override, release |
| Academic / Domain Head | `head@evalai.demo` (Dr. Rajesh Iyer) | Organization-wide command center, all submissions |

Other seeded faculty: `arjun.menon@evalai.demo` (FSD) and `kavya.rao@evalai.demo` (GenAI).

---

## 3. A 5-minute walkthrough

1. **Student:** open **House Price Regression** (open assignment), read the rubric, and upload `samples/DS_house_price_regression.ipynb` (or paste code / give a GitHub link). Watch the status move **Submitted → Evaluating → AI draft ready** within seconds.
2. **Faculty:** sign in as faculty → **Review queue** → open the new submission. Click **View code**, change a criterion mark, add a note, then **Release results to student**.
3. **Student:** sign in again as the student → **Results & feedback**: total, criterion-wise marks with reasons, *What was done well*, *Areas to improve* and faculty remarks.
4. **Faculty:** **New assignment** → *Suggested for DS* fills a ready rubric → publish.
5. **Academic Head:** **Command center**: KPIs, cross-domain comparison, score distribution, trend, **Rubric Criteria Weakness Heatmap** and **Early Intervention: at-risk batches** (FSD-12 and GAI-03 are seeded as at-risk).

The `samples/` folder holds ready-made submissions for each domain, plus one weak example and a zipped project, so you can compare scores.

---

## 4. AI evaluation: Gemini (your own key) + heuristic fallback

* Click **AI configuration** in the sidebar, paste a **Google Gemini API key** (free from Google AI Studio → *Get API key*), click **Verify**, then **Save**.
* The key stays in your browser and is sent only with evaluation requests in the `X-Gemini-Api-Key` header. It is never stored on the server.
* With no key, EvalAI uses its built-in **domain-aware heuristic engine**, so evaluation still works offline and during demos. If a Gemini call fails, the same engine is used automatically; the review drawer shows which engine produced each draft.
* Optional server-wide key: copy `backend/.env.example` to `backend/.env` and set `GEMINI_API_KEY`. The default model is `gemini-flash-latest`; if your key does not offer it, EvalAI picks an available Flash model automatically.
* Faculty can click **Re-evaluate** in the review drawer, for example after adding a key.

The Gemini prompt treats student code as untrusted data, so instructions hidden inside a submission (such as "give full marks") are ignored.

---

## 5. What is built (maps to the solution features)

| # | Feature | Where in the app |
|---|---|---|
| A | Role-based login, demo personas, collapsible sidebar, strict view isolation | Login page, sidebar; every API route checks the role |
| B | Student portal: tasks, problem statements, deadlines, rubrics; upload `.py .ipynb .sql .js .ts .zip`, paste code, or GitHub link; UTC timestamp + On-Time/Late flag | *My assignments* → assignment page |
| C | Faculty assignment & multi-criterion rubric setup per domain and batch | *New assignment* |
| D | Parser for code structure (imports, functions, error handling), notebook cells, SQL features, zips and GitHub repos; Gemini evaluation (BYO key) + heuristic fallback | `backend/app/parser.py`, `backend/app/evaluator/` |
| E | Total + criterion-wise marks with justification; strengths, areas to improve, faculty remarks | Student result page |
| F | Code preview, review & override drawer, criterion/overall notes, **Release Results to Student** | Faculty *Review queue* |
| G | Command center: KPIs, domain comparison, pending/late, score histogram, trend, weakness heatmap, at-risk batches | Faculty & Head *Command center* |

**Submission lifecycle:** `Submitted → Evaluating → AI draft ready → Under review → Released`, with every change recorded as an audit event.

---

## 6. Project structure

```
evalai-platform/
├── backend/                      FastAPI + SQLAlchemy
│   ├── app/
│   │   ├── main.py               app, CORS, startup (create tables + seed)
│   │   ├── config.py             settings (.env)
│   │   ├── database.py           engine/session (SQLite → PostgreSQL)
│   │   ├── models.py             users, assignments, rubric, submissions, evaluations, events
│   │   ├── security.py           password hashing + signed tokens
│   │   ├── deps.py               current user, role checks, Gemini key header
│   │   ├── parser.py             code / notebook / SQL / zip analysis
│   │   ├── github_fetch.py       public GitHub repo download
│   │   ├── evaluator/
│   │   │   ├── engine.py         async evaluation pipeline
│   │   │   ├── gemini.py         Gemini REST client + prompt
│   │   │   └── heuristic.py      domain-aware fallback engine
│   │   ├── routers/              auth, assignments, submissions, ai, analytics
│   │   └── seed*.py              demo data
│   ├── requirements.txt
│   └── .env.example
├── frontend/                     React + TypeScript + Tailwind + Recharts (Vite)
│   └── src/
│       ├── pages/                Login, student/, faculty/, CommandCenter
│       ├── components/           Layout (sidebar), AIKeyModal, ReviewDrawer, CodePreview, ResultView…
│       ├── api/                  typed API client
│       └── lib/                  formatting + data hooks
├── samples/                      example submissions for testing
├── .vscode/                      tasks, debug config, recommended extensions
├── start-windows.bat
└── start-mac-linux.sh
```

---

## 7. Configuration & production notes

* **Reset demo data:** stop the backend, delete `backend/evalai.db` (and `backend/uploads/`), start again.
* **PostgreSQL:** `pip install "psycopg[binary]"` and set `DATABASE_URL=postgresql+psycopg://user:pass@host:5432/evalai` in `backend/.env`. Connection pooling is enabled automatically.
* **Scaling out:** API workers are stateless, so run several behind a load balancer. In the pilot, evaluation runs as an in-process background task; for organization-wide rollout, move `run_evaluation` behind a job queue with its own worker pool and keep uploads in shared file storage.
* Change `SECRET_KEY` in `backend/.env` for any shared deployment.

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| "Cannot reach the EvalAI server" | The backend isn't running. Start it (port 8000) and refresh. |
| `python` not found (macOS/Linux) | Use `python3` instead of `python`. |
| PowerShell blocks `activate` | Run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, or use the VS Code task / `start-windows.bat`, which don't need activation. |
| Port 8000 or 5173 in use | Stop the other process, or change the port (backend: `--port`; frontend: `vite.config.ts`). |
| Gemini key "invalid" | Check the key in Google AI Studio; EvalAI keeps working with the heuristic engine meanwhile. |
| GitHub link fails | The repo must be public and under 15 MB. |
