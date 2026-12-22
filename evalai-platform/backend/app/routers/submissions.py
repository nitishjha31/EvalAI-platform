import re
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import ALLOWED_EXTENSIONS, MAX_UPLOAD_BYTES, UPLOAD_DIR
from ..database import get_db
from ..deps import gemini_key_header, get_current_user, require_roles
from ..evaluator.engine import run_evaluation
from ..github_fetch import parse_repo_url
from ..models import (STATUS_DRAFT, STATUS_EVALUATING, STATUS_RELEASED, STATUS_REVIEW, STATUS_SUBMITTED, Assignment,
                      Submission, SubmissionEvent, User, utcnow)
from ..serializers import submission_detail, submission_summary

router = APIRouter(prefix="/api", tags=["submissions"])


def _visible(user: User, s: Submission) -> bool:
    if user.role == "student":
        return s.student_id == user.id
    if user.role == "faculty":
        return s.assignment.created_by_id == user.id
    return True


def _get(db: Session, user: User, submission_id: int) -> Submission:
    s = db.get(Submission, submission_id)
    if not s or not _visible(user, s):
        raise HTTPException(404, "Submission not found")
    return s


def _event(db: Session, s: Submission, status: str, note: Optional[str] = None) -> None:
    s.status = status
    db.add(SubmissionEvent(submission_id=s.id, status=status, note=note, at=utcnow()))


@router.post("/assignments/{assignment_id}/submissions", status_code=201)
def submit(
    assignment_id: int,
    background: BackgroundTasks,
    kind: str = Form(...),
    code: Optional[str] = Form(default=None),
    language: Optional[str] = Form(default=None),
    github_url: Optional[str] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles("student")),
    gemini_key: Optional[str] = Depends(gemini_key_header),
):
    a = db.get(Assignment, assignment_id)
    if not a or a.batch != user.batch:
        raise HTTPException(404, "Assignment not found")
    previous = db.scalar(select(Submission).where(Submission.assignment_id == a.id, Submission.student_id == user.id,
                                                  Submission.superseded.is_(False)))
    if previous and previous.status == STATUS_RELEASED:
        raise HTTPException(409, "Results for this assignment are already released; resubmission is closed.")

    now = utcnow()
    sub = Submission(assignment_id=a.id, student_id=user.id, kind=kind, submitted_at=now, is_late=now > a.deadline,
                     status=STATUS_SUBMITTED)

    if kind == "paste":
        if not code or len(code.strip()) < 5:
            raise HTTPException(422, "Paste your code before submitting.")
        if len(code) > 500_000:
            raise HTTPException(422, "Pasted code is too long (max 500,000 characters). Upload a .zip instead.")
        sub.pasted_code = code
        sub.language = language if language in ("python", "sql", "javascript", "typescript") else None
    elif kind == "github":
        if not github_url or not parse_repo_url(github_url):
            raise HTTPException(422, "Enter a public GitHub repository URL, e.g. https://github.com/user/repo")
        sub.github_url = github_url.strip()
    elif kind == "file":
        if not file or not file.filename:
            raise HTTPException(422, "Choose a file to upload.")
        name = Path(file.filename).name
        ext = Path(name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(422, f"Unsupported file type {ext or '(none)'}. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}")
        data = file.file.read()
        if len(data) > MAX_UPLOAD_BYTES:
            raise HTTPException(413, "File is larger than 10 MB.")
        if not data:
            raise HTTPException(422, "The uploaded file is empty.")
        sub.filename = name
        safe = re.sub(r"[^\w.-]", "_", name)
        db.add(sub)
        db.flush()
        path = UPLOAD_DIR / f"{sub.id}_{safe}"
        path.write_bytes(data)
        sub.stored_path = str(path)
    else:
        raise HTTPException(422, "kind must be one of: file, paste, github")

    if previous:
        previous.superseded = True
    db.add(sub)
    db.flush()
    timing = "late" if sub.is_late else "on time"
    db.add(SubmissionEvent(submission_id=sub.id, status=STATUS_SUBMITTED, at=now,
                           note=f"Received {timing} via {kind}" + (" (resubmission)" if previous else "")))
    db.commit()
    background.add_task(run_evaluation, sub.id, gemini_key)
    return submission_summary(sub, user)


@router.get("/submissions")
def list_submissions(assignment_id: Optional[int] = None, status: Optional[str] = None, domain: Optional[str] = None,
                     batch: Optional[str] = None, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    q = select(Submission).join(Assignment).where(Submission.superseded.is_(False))
    if user.role == "student":
        q = q.where(Submission.student_id == user.id)
    elif user.role == "faculty":
        q = q.where(Assignment.created_by_id == user.id)
    if assignment_id:
        q = q.where(Submission.assignment_id == assignment_id)
    if status:
        q = q.where(Submission.status.in_(status.split(",")))
    if domain:
        q = q.where(Assignment.domain == domain)
    if batch:
        q = q.where(Assignment.batch == batch)
    items = db.scalars(q.order_by(Submission.submitted_at.desc()).limit(1000)).all()
    return [submission_summary(s, user) for s in items]


@router.get("/submissions/{submission_id}")
def get_submission(submission_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return submission_detail(_get(db, user, submission_id), user)


class ScoreIn(BaseModel):
    criterion_id: int
    final_marks: float = Field(ge=0)
    faculty_note: Optional[str] = Field(default=None, max_length=2000)


class ReviewIn(BaseModel):
    scores: list[ScoreIn]
    faculty_remarks: Optional[str] = Field(default=None, max_length=4000)
    strengths: Optional[list[str]] = None
    improvements: Optional[list[str]] = None


@router.put("/submissions/{submission_id}/review")
def save_review(submission_id: int, body: ReviewIn, db: Session = Depends(get_db),
                user: User = Depends(require_roles("faculty"))):
    s = _get(db, user, submission_id)
    ev = s.evaluation
    if not ev or s.status in (STATUS_SUBMITTED, STATUS_EVALUATING):
        raise HTTPException(409, "The AI draft is not ready yet.")
    by_id = {sc.criterion_id: sc for sc in ev.scores}
    max_by_id = {c.id: c.max_marks for c in s.assignment.criteria}
    changed = 0
    for item in body.scores:
        sc = by_id.get(item.criterion_id)
        if not sc:
            raise HTTPException(422, f"Unknown criterion {item.criterion_id}")
        if item.final_marks > max_by_id[item.criterion_id]:
            raise HTTPException(422, f"Marks for '{sc.criterion.name}' cannot exceed {max_by_id[item.criterion_id]:g}")
        if sc.final_marks != item.final_marks:
            changed += 1
        sc.final_marks = item.final_marks
        sc.faculty_note = (item.faculty_note or "").strip() or None
    ev.final_total = sum(sc.final_marks for sc in ev.scores)
    ev.faculty_remarks = (body.faculty_remarks or "").strip() or None
    if body.strengths is not None:
        ev.strengths = [x.strip() for x in body.strengths if x.strip()][:8]
    if body.improvements is not None:
        ev.improvements = [x.strip() for x in body.improvements if x.strip()][:8]
    ev.reviewed_by_id = user.id
    ev.reviewed_at = utcnow()
    note = f"Reviewed by {user.name}" + (f"; {changed} mark(s) changed" if changed else "")
    if s.status == STATUS_RELEASED:
        db.add(SubmissionEvent(submission_id=s.id, status=STATUS_RELEASED, note=note + " after release", at=utcnow()))
    else:
        _event(db, s, STATUS_REVIEW, note)
    db.commit()
    return submission_detail(s, user)


@router.post("/submissions/{submission_id}/release")
def release(submission_id: int, db: Session = Depends(get_db), user: User = Depends(require_roles("faculty"))):
    s = _get(db, user, submission_id)
    if not s.evaluation or s.status not in (STATUS_DRAFT, STATUS_REVIEW):
        raise HTTPException(409, "Only reviewed AI drafts can be released.")
    ev = s.evaluation
    ev.released_at = utcnow()
    if not ev.reviewed_by_id:
        ev.reviewed_by_id = user.id
        ev.reviewed_at = utcnow()
    _event(db, s, STATUS_RELEASED, f"Released to student by {user.name}: {ev.final_total:g}/{ev.max_total:g}")
    db.commit()
    return submission_detail(s, user)


@router.post("/submissions/{submission_id}/reevaluate")
def reevaluate(submission_id: int, background: BackgroundTasks, db: Session = Depends(get_db),
               user: User = Depends(require_roles("faculty")), gemini_key: Optional[str] = Depends(gemini_key_header)):
    s = _get(db, user, submission_id)
    if s.status == STATUS_RELEASED:
        raise HTTPException(409, "Released results cannot be re-evaluated.")
    if s.status in (STATUS_SUBMITTED, STATUS_EVALUATING):
        raise HTTPException(409, "An evaluation is already running.")
    _event(db, s, STATUS_SUBMITTED, f"Re-evaluation requested by {user.name}")
    s.error = None
    db.commit()
    background.add_task(run_evaluation, s.id, gemini_key)
    return submission_summary(s, user)
