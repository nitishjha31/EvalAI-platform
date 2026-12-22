"""EvalAI API — run with:  uvicorn app.main:app --reload  (from the backend folder)."""
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from .config import CORS_ORIGINS, GEMINI_API_KEY
from .database import Base, SessionLocal, engine
from .routers import ai, analytics, assignments, auth, submissions
from .seed import seed

logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(name)s  %(message)s")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed(db)
    logging.getLogger("evalai").info(
        "EvalAI ready. AI engine: %s", "Gemini (server key)" if GEMINI_API_KEY else "user keys / heuristic fallback")
    yield


app = FastAPI(title="EvalAI API", version="1.0.0", lifespan=lifespan,
              description="AI-Assisted Assignment & Project Submission and Evaluation Platform")

app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

for r in (auth.router, assignments.router, submissions.router, ai.router, analytics.router):
    app.include_router(r)


@app.get("/api/health")
def health():
    return {"status": "ok"}


# In production the built React app (frontend/dist) is served by this same server.
# Locally the folder normally does not exist and Vite serves the frontend instead.
DIST = (Path(__file__).resolve().parents[2] / "frontend" / "dist").resolve()

if (DIST / "index.html").exists():
    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "Not found")
        file = (DIST / path).resolve()
        if file.is_relative_to(DIST) and file.is_file():
            return FileResponse(file)
        return FileResponse(DIST / "index.html")
