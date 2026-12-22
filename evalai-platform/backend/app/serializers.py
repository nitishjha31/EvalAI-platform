"""Turn ORM objects into JSON-ready dicts. Timestamps are always sent as UTC ISO strings ending in Z."""
from datetime import datetime
from typing import Optional

from .config import DOMAINS
from .models import Assignment, Evaluation, Submission, User


def iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    return dt.replace(microsecond=0).isoformat() + "Z"


def user_out(u: User) -> dict:
    return {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "title": u.title,
            "domain": u.domain, "batch": u.batch}


def criterion_out(c) -> dict:
    return {"id": c.id, "name": c.name, "description": c.description, "max_marks": c.max_marks,
            "position": c.position}


def assignment_out(a: Assignment, include_problem: bool = True) -> dict:
    out = {
        "id": a.id, "title": a.title, "domain": a.domain, "domain_name": DOMAINS.get(a.domain, a.domain),
        "batch": a.batch, "deadline": iso(a.deadline), "created_at": iso(a.created_at),
        "created_by": a.created_by.name if a.created_by else None,
        "max_total": a.max_total, "criteria": [criterion_out(c) for c in a.criteria],
    }
    if include_problem:
        out["problem_statement"] = a.problem_statement
    return out


def evaluation_out(e: Evaluation) -> dict:
    by_id = {s.criterion_id: s for s in e.scores}
    crit = e.submission.assignment.criteria
    scores = []
    for c in crit:
        s = by_id.get(c.id)
        if not s:
            continue
        scores.append({
            "criterion_id": c.id, "name": c.name, "description": c.description, "max_marks": c.max_marks,
            "ai_marks": s.ai_marks, "final_marks": s.final_marks, "justification": s.justification,
            "faculty_note": s.faculty_note,
        })
    return {
        "id": e.id, "engine": e.engine, "model": e.model, "engine_note": e.engine_note, "summary": e.summary,
        "strengths": e.strengths or [], "improvements": e.improvements or [],
        "ai_total": e.ai_total, "final_total": e.final_total, "max_total": e.max_total,
        "faculty_remarks": e.faculty_remarks,
        "reviewed_by": e.reviewed_by.name if e.reviewed_by else None,
        "reviewed_at": iso(e.reviewed_at), "released_at": iso(e.released_at), "created_at": iso(e.created_at),
        "scores": scores,
    }


def submission_summary(s: Submission, viewer: User) -> dict:
    a = s.assignment
    e = s.evaluation
    show_scores = e is not None and (viewer.role != "student" or s.status == "released")
    return {
        "id": s.id, "assignment_id": a.id, "assignment_title": a.title, "domain": a.domain, "batch": a.batch,
        "student": {"id": s.student.id, "name": s.student.name, "batch": s.student.batch},
        "kind": s.kind, "filename": s.filename, "github_url": s.github_url, "language": s.language,
        "submitted_at": iso(s.submitted_at), "deadline": iso(a.deadline), "is_late": s.is_late,
        "status": s.status,
        "ai_total": e.ai_total if (show_scores and viewer.role != "student") else None,
        "final_total": e.final_total if show_scores else None,
        "max_total": a.max_total,
        "engine": e.engine if (show_scores and viewer.role != "student") else None,
    }


def submission_detail(s: Submission, viewer: User) -> dict:
    out = submission_summary(s, viewer)
    out["assignment"] = assignment_out(s.assignment)
    out["files"] = s.files or []
    out["parse_summary"] = s.parse_summary
    out["error"] = s.error
    out["events"] = [{"status": ev.status, "note": ev.note, "at": iso(ev.at)} for ev in s.events]
    e = s.evaluation
    if e and (viewer.role != "student" or s.status == "released"):
        ev = evaluation_out(e)
        if viewer.role == "student":
            # Students see the final, faculty-approved marks only
            for sc in ev["scores"]:
                sc.pop("ai_marks", None)
            ev.pop("ai_total", None)
        out["evaluation"] = ev
    else:
        out["evaluation"] = None
    return out
