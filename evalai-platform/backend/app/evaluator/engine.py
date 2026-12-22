"""Evaluation pipeline, run off the request path (FastAPI background task in the pilot;
a job queue + worker pool in production).

  submitted -> evaluating -> (parse -> score each criterion) -> ai_draft_ready
"""
import logging
import traceback
from pathlib import Path
from typing import Optional

from ..config import GEMINI_API_KEY
from ..database import SessionLocal
from ..github_fetch import download_repo_zip
from ..models import (STATUS_DRAFT, STATUS_EVALUATING, STATUS_FAILED, CriterionScore, Evaluation, Submission,
                      SubmissionEvent, utcnow)
from ..parser import analyse, decode, ext_for, files_from_zip, guess_language
from . import gemini, heuristic

log = logging.getLogger("evalai.engine")


def extract_files(sub: Submission) -> list[tuple[str, str]]:
    if sub.kind == "paste":
        lang = sub.language or guess_language(sub.pasted_code or "")
        return [(f"submission{ext_for(lang)}", sub.pasted_code or "")]
    if sub.kind == "github":
        return files_from_zip(download_repo_zip(sub.github_url or ""))
    stored = Path(sub.stored_path) if sub.stored_path else None
    if (stored is None or not stored.is_file()) and sub.files:
        # e.g. seeded demo records or a cleared uploads folder: re-use the files captured at first evaluation
        return [(f["path"] if f.get("language") != "notebook" else f["path"] + ".py", f["content"]) for f in sub.files]
    if stored is None or not stored.is_file():
        raise FileNotFoundError("the uploaded file is no longer available")
    data = stored.read_bytes()
    if (sub.filename or "").lower().endswith(".zip"):
        return files_from_zip(data)
    return [(sub.filename or "submission.txt", decode(data))]


def set_status(db, sub: Submission, status: str, note: Optional[str] = None) -> None:
    sub.status = status
    db.add(SubmissionEvent(submission_id=sub.id, status=status, note=note, at=utcnow()))
    db.commit()


def run_evaluation(submission_id: int, api_key: Optional[str] = None) -> None:
    db = SessionLocal()
    try:
        sub = db.get(Submission, submission_id)
        if not sub:
            return
        set_status(db, sub, STATUS_EVALUATING, "Parsing and scoring against the rubric")
        assignment = sub.assignment
        criteria = [{"id": c.id, "name": c.name, "description": c.description, "max_marks": c.max_marks}
                    for c in assignment.criteria]

        try:
            raw_files = extract_files(sub)
        except Exception as exc:  # noqa: BLE001 - surface any ingestion problem to faculty
            raw_files = []
            sub.error = f"Could not read submission: {exc}"
        preview, summary, code = analyse(raw_files)
        sub.files = preview
        sub.parse_summary = summary
        db.commit()

        key = api_key or GEMINI_API_KEY or None
        engine_used, model_used, note = "heuristic", None, None
        result = None
        if key and code.strip():
            try:
                result, model_used = gemini.evaluate(key, assignment.problem_statement, assignment.domain,
                                                     criteria, summary, code)
                engine_used = "gemini"
            except Exception as exc:  # noqa: BLE001 - fall back to the heuristic engine
                note = f"Gemini unavailable ({exc}); heuristic engine used instead."
                log.warning("Gemini evaluation failed for submission %s: %s", submission_id, exc)
        elif not key:
            note = "No Gemini key configured; domain-aware heuristic engine used."
        if result is None:
            result = heuristic.evaluate(assignment.problem_statement, assignment.domain, criteria, summary, code)

        # Replace any previous draft (re-evaluation resets marks to the new AI draft)
        if sub.evaluation:
            sub.evaluation = None  # delete-orphan cascade removes the old draft and its scores
            db.flush()
        max_total = sum(c["max_marks"] for c in criteria)
        ai_total = sum(s["marks"] for s in result["scores"])
        ev = Evaluation(submission_id=sub.id, engine=engine_used, model=model_used, engine_note=note,
                        summary=result["summary"], strengths=result["strengths"],
                        improvements=result["improvements"], ai_total=ai_total, final_total=ai_total,
                        max_total=max_total, created_at=utcnow())
        db.add(ev)
        db.flush()
        for s in result["scores"]:
            db.add(CriterionScore(evaluation_id=ev.id, criterion_id=s["criterion_id"], ai_marks=s["marks"],
                                  final_marks=s["marks"], justification=s["justification"]))
        db.commit()
        label = f"Gemini ({model_used})" if engine_used == "gemini" else "heuristic engine"
        set_status(db, sub, STATUS_DRAFT, f"AI draft ready: {ai_total:g}/{max_total:g} via {label}")
    except Exception as exc:  # noqa: BLE001
        log.error("Evaluation crashed for submission %s: %s", submission_id, traceback.format_exc())
        db.rollback()
        sub = db.get(Submission, submission_id)
        if sub:
            sub.error = f"Evaluation failed: {exc}"
            set_status(db, sub, STATUS_FAILED, str(exc)[:400])
    finally:
        db.close()
