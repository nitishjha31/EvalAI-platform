from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    """Naive UTC timestamp (stored without tz info, always interpreted as UTC)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


# Submission lifecycle (visible to students and faculty)
STATUS_SUBMITTED = "submitted"
STATUS_EVALUATING = "evaluating"
STATUS_DRAFT = "ai_draft_ready"
STATUS_REVIEW = "under_review"
STATUS_RELEASED = "released"
STATUS_FAILED = "failed"


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(200), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(300))
    role: Mapped[str] = mapped_column(String(20), index=True)  # student | faculty | head
    title: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    domain: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    batch: Mapped[Optional[str]] = mapped_column(String(20), nullable=True, index=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Assignment(Base):
    __tablename__ = "assignments"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    domain: Mapped[str] = mapped_column(String(20), index=True)
    batch: Mapped[str] = mapped_column(String(20), index=True)
    problem_statement: Mapped[str] = mapped_column(Text)
    deadline: Mapped[datetime] = mapped_column(DateTime)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    created_by: Mapped[User] = relationship()
    criteria: Mapped[list["RubricCriterion"]] = relationship(
        back_populates="assignment", order_by="RubricCriterion.position", cascade="all, delete-orphan")
    submissions: Mapped[list["Submission"]] = relationship(back_populates="assignment")

    @property
    def max_total(self) -> float:
        return sum(c.max_marks for c in self.criteria)


class RubricCriterion(Base):
    __tablename__ = "rubric_criteria"
    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    max_marks: Mapped[float] = mapped_column(Float)
    position: Mapped[int] = mapped_column(Integer, default=0)

    assignment: Mapped[Assignment] = relationship(back_populates="criteria")


class Submission(Base):
    __tablename__ = "submissions"
    id: Mapped[int] = mapped_column(primary_key=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # file | paste | github
    filename: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    stored_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    pasted_code: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    language: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    github_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    files: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)  # [{path, language, content}]
    parse_summary: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    is_late: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(30), default=STATUS_SUBMITTED, index=True)
    superseded: Mapped[bool] = mapped_column(Boolean, default=False, index=True)
    error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    assignment: Mapped[Assignment] = relationship(back_populates="submissions")
    student: Mapped[User] = relationship()
    evaluation: Mapped[Optional["Evaluation"]] = relationship(
        back_populates="submission", uselist=False, cascade="all, delete-orphan")
    events: Mapped[list["SubmissionEvent"]] = relationship(
        back_populates="submission", order_by="SubmissionEvent.at", cascade="all, delete-orphan")


class SubmissionEvent(Base):
    """Status history: every change of state is recorded for the audit trail."""
    __tablename__ = "submission_events"
    id: Mapped[int] = mapped_column(primary_key=True)
    submission_id: Mapped[int] = mapped_column(ForeignKey("submissions.id"), index=True)
    status: Mapped[str] = mapped_column(String(30))
    note: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    submission: Mapped[Submission] = relationship(back_populates="events")


class Evaluation(Base):
    __tablename__ = "evaluations"
    id: Mapped[int] = mapped_column(primary_key=True)
    submission_id: Mapped[int] = mapped_column(ForeignKey("submissions.id"), unique=True)
    engine: Mapped[str] = mapped_column(String(20))  # gemini | heuristic
    model: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    engine_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    summary: Mapped[str] = mapped_column(Text, default="")
    strengths: Mapped[list] = mapped_column(JSON, default=list)
    improvements: Mapped[list] = mapped_column(JSON, default=list)
    ai_total: Mapped[float] = mapped_column(Float, default=0)
    final_total: Mapped[float] = mapped_column(Float, default=0)
    max_total: Mapped[float] = mapped_column(Float, default=0)
    faculty_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    released_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    submission: Mapped[Submission] = relationship(back_populates="evaluation")
    reviewed_by: Mapped[Optional[User]] = relationship()
    scores: Mapped[list["CriterionScore"]] = relationship(
        back_populates="evaluation", cascade="all, delete-orphan")


class CriterionScore(Base):
    __tablename__ = "criterion_scores"
    id: Mapped[int] = mapped_column(primary_key=True)
    evaluation_id: Mapped[int] = mapped_column(ForeignKey("evaluations.id"), index=True)
    criterion_id: Mapped[int] = mapped_column(ForeignKey("rubric_criteria.id"))
    ai_marks: Mapped[float] = mapped_column(Float)
    final_marks: Mapped[float] = mapped_column(Float)
    justification: Mapped[str] = mapped_column(Text, default="")
    faculty_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    evaluation: Mapped[Evaluation] = relationship(back_populates="scores")
    criterion: Mapped[RubricCriterion] = relationship()
