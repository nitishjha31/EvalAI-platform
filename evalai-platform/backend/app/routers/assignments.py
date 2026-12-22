from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import DOMAINS
from ..database import get_db
from ..deps import get_current_user, require_roles
from ..models import Assignment, RubricCriterion, Submission, User, utcnow
from ..serializers import assignment_out, iso

router = APIRouter(prefix="/api", tags=["assignments"])


def visible_assignments_query(user: User, domain: Optional[str] = None):
    q = select(Assignment)
    if user.role == "student":
        q = q.where(Assignment.batch == user.batch)
    elif user.role == "faculty":
        q = q.where(Assignment.created_by_id == user.id)
    if domain:
        q = q.where(Assignment.domain == domain)
    return q.order_by(Assignment.deadline.desc())


def can_view(user: User, a: Assignment) -> bool:
    if user.role == "student":
        return a.batch == user.batch
    if user.role == "faculty":
        return a.created_by_id == user.id
    return True


@router.get("/meta")
def meta(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    batches = db.scalars(select(User.batch).where(User.role == "student", User.batch.is_not(None)).distinct()).all()
    by_domain: dict[str, list[str]] = {d: [] for d in DOMAINS}
    for b in sorted(batches):
        prefix = b.split("-")[0]
        dom = {"GAI": "GenAI"}.get(prefix, prefix)
        by_domain.setdefault(dom, []).append(b)
    return {"domains": [{"code": k, "name": v} for k, v in DOMAINS.items()], "batches": by_domain}


@router.get("/assignments")
def list_assignments(domain: Optional[str] = None, db: Session = Depends(get_db),
                     user: User = Depends(get_current_user)):
    items = db.scalars(visible_assignments_query(user, domain)).all()
    out = []
    for a in items:
        row = assignment_out(a, include_problem=False)
        subs = [s for s in a.submissions if not s.superseded]
        if user.role == "student":
            mine = next((s for s in subs if s.student_id == user.id), None)
            row["my_submission"] = None if not mine else {
                "id": mine.id, "status": mine.status, "submitted_at": iso(mine.submitted_at), "is_late": mine.is_late,
                "final_total": mine.evaluation.final_total if (mine.evaluation and mine.status == "released") else None,
            }
        else:
            total_students = db.scalar(select(func.count(User.id)).where(User.role == "student",
                                                                        User.batch == a.batch)) or 0
            row["stats"] = {
                "students": total_students,
                "submitted": len(subs),
                "late": sum(1 for s in subs if s.is_late),
                "pending_review": sum(1 for s in subs if s.status in ("ai_draft_ready", "under_review")),
                "released": sum(1 for s in subs if s.status == "released"),
            }
        out.append(row)
    return out


@router.get("/assignments/{assignment_id}")
def get_assignment(assignment_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    a = db.get(Assignment, assignment_id)
    if not a or not can_view(user, a):
        raise HTTPException(404, "Assignment not found")
    out = assignment_out(a)
    if user.role == "student":
        mine = db.scalar(select(Submission).where(Submission.assignment_id == a.id, Submission.student_id == user.id,
                                                  Submission.superseded.is_(False)))
        out["my_submission"] = None if not mine else {
            "id": mine.id, "status": mine.status, "submitted_at": iso(mine.submitted_at), "is_late": mine.is_late,
            "kind": mine.kind, "filename": mine.filename, "github_url": mine.github_url,
            "events": [{"status": e.status, "note": e.note, "at": iso(e.at)} for e in mine.events],
        }
    return out


class CriterionIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)
    max_marks: float = Field(gt=0, le=1000)


class AssignmentIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    domain: str
    batch: str = Field(min_length=1, max_length=20)
    problem_statement: str = Field(min_length=10)
    deadline: datetime
    criteria: list[CriterionIn] = Field(min_length=1, max_length=20)


@router.post("/assignments", status_code=201)
def create_assignment(body: AssignmentIn, db: Session = Depends(get_db), user: User = Depends(require_roles("faculty"))):
    if body.domain not in DOMAINS:
        raise HTTPException(422, "Unknown domain")
    deadline = body.deadline
    if deadline.tzinfo is not None:
        deadline = deadline.astimezone(timezone.utc).replace(tzinfo=None)
    if deadline <= utcnow():
        raise HTTPException(422, "Deadline must be in the future")
    a = Assignment(title=body.title.strip(), domain=body.domain, batch=body.batch.strip(),
                   problem_statement=body.problem_statement.strip(), deadline=deadline, created_by_id=user.id)
    for i, c in enumerate(body.criteria):
        a.criteria.append(RubricCriterion(name=c.name.strip(), description=c.description.strip(),
                                          max_marks=c.max_marks, position=i))
    db.add(a)
    db.commit()
    db.refresh(a)
    return assignment_out(a)
