"""Command center analytics for faculty (their own assignments) and academic/domain heads (organization-wide)."""
from collections import defaultdict
from statistics import mean
from typing import Optional

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..config import DOMAINS
from ..database import get_db
from ..deps import require_roles
from ..models import Assignment, CriterionScore, Evaluation, Submission, User, utcnow
from ..serializers import iso

router = APIRouter(prefix="/api/analytics", tags=["analytics"])

PENDING = ("ai_draft_ready", "under_review")
IN_PROGRESS = ("submitted", "evaluating")


def _r(x: Optional[float], nd: int = 1) -> Optional[float]:
    return None if x is None else round(x, nd)


@router.get("/overview")
def overview(domain: Optional[str] = None, batch: Optional[str] = None, db: Session = Depends(get_db),
             user: User = Depends(require_roles("faculty", "head"))):
    q = select(Assignment).options(
        selectinload(Assignment.criteria),
        selectinload(Assignment.submissions).selectinload(Submission.student),
        selectinload(Assignment.submissions).selectinload(Submission.evaluation)
        .selectinload(Evaluation.scores).selectinload(CriterionScore.criterion),
    )
    if user.role == "faculty":
        q = q.where(Assignment.created_by_id == user.id)
    if domain:
        q = q.where(Assignment.domain == domain)
    if batch:
        q = q.where(Assignment.batch == batch)
    assignments = db.scalars(q).all()
    now = utcnow()

    batches = sorted({a.batch for a in assignments})
    students_per_batch = {
        b: db.scalar(select(func.count(User.id)).where(User.role == "student", User.batch == b)) or 0 for b in batches}

    subs: list[Submission] = [s for a in assignments for s in a.submissions if not s.superseded]

    def pct(s: Submission) -> Optional[float]:
        e = s.evaluation
        if not e or not e.max_total:
            return None
        return e.final_total / e.max_total * 100

    scored = [(s, pct(s)) for s in subs if pct(s) is not None]

    # ---- KPIs
    expected = missing = 0
    for a in assignments:
        if a.deadline < now:
            n_students = students_per_batch.get(a.batch, 0)
            n_subs = sum(1 for s in a.submissions if not s.superseded)
            expected += n_students
            missing += max(0, n_students - n_subs)
    late = sum(1 for s in subs if s.is_late)
    kpis = {
        "students": sum(students_per_batch.values()),
        "assignments": len(assignments),
        "open_assignments": sum(1 for a in assignments if a.deadline >= now),
        "submissions": len(subs),
        "pending_review": sum(1 for s in subs if s.status in PENDING),
        "in_progress": sum(1 for s in subs if s.status in IN_PROGRESS),
        "released": sum(1 for s in subs if s.status == "released"),
        "late": late,
        "late_rate": _r(late / len(subs) * 100 if subs else 0),
        "missing": missing,
        "missing_rate": _r(missing / expected * 100 if expected else 0),
        "avg_score": _r(mean(p for _, p in scored) if scored else None),
    }

    # ---- Domain comparison
    domain_rows = []
    for code in DOMAINS:
        d_subs = [s for s in subs if s.assignment.domain == code]
        if not d_subs and not any(a.domain == code for a in assignments):
            continue
        d_scores = [p for s, p in scored if s.assignment.domain == code]
        domain_rows.append({
            "domain": code, "name": DOMAINS[code], "submissions": len(d_subs),
            "avg_score": _r(mean(d_scores) if d_scores else None),
            "late_rate": _r(sum(1 for s in d_subs if s.is_late) / len(d_subs) * 100 if d_subs else 0),
            "pending_review": sum(1 for s in d_subs if s.status in PENDING),
        })

    # ---- Score distribution
    buckets = [0] * 10
    for _, p in scored:
        buckets[min(9, int(p // 10))] += 1
    distribution = [{"range": f"{i * 10}–{i * 10 + 9 if i < 9 else 100}", "count": c} for i, c in enumerate(buckets)]

    # ---- Trend by assignment (grouped by title, ordered by deadline)
    groups: dict[str, list] = defaultdict(list)
    for a in assignments:
        groups[a.title].append(a)
    trend = []
    for title, items in groups.items():
        vals = [p for s, p in scored if s.assignment.title == title]
        if vals:
            trend.append({"assignment": title, "domain": items[0].domain,
                          "deadline": iso(min(a.deadline for a in items)), "avg_score": _r(mean(vals)),
                          "submissions": len(vals)})
    trend.sort(key=lambda t: t["deadline"])

    # ---- Rubric criteria weakness heatmap: per domain, criterion x batch
    cell_vals: dict[str, dict[str, dict[str, list[float]]]] = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    crit_order: dict[str, list[str]] = defaultdict(list)
    for s, _ in scored:
        dom, b = s.assignment.domain, s.assignment.batch
        for sc in s.evaluation.scores:
            name = sc.criterion.name
            if name not in crit_order[dom]:
                crit_order[dom].append(name)
            cell_vals[dom][name][b].append(sc.final_marks / sc.criterion.max_marks * 100)
    heatmap = {}
    weakest = []
    for dom, names in crit_order.items():
        dom_batches = sorted({s.assignment.batch for s, _ in scored if s.assignment.domain == dom})
        rows = []
        for name in names:
            cells = [_r(mean(cell_vals[dom][name][b])) if cell_vals[dom][name][b] else None for b in dom_batches]
            all_vals = [v for b in dom_batches for v in cell_vals[dom][name][b]]
            avg = _r(mean(all_vals)) if all_vals else None
            rows.append({"criterion": name, "cells": cells, "avg": avg})
            if avg is not None:
                weakest.append({"domain": dom, "criterion": name, "avg": avg})
        heatmap[dom] = {"batches": dom_batches, "rows": rows}
    weakest.sort(key=lambda w: w["avg"])

    # ---- Early intervention: at-risk batches
    at_risk = []
    for b in batches:
        b_assign = [a for a in assignments if a.batch == b]
        b_subs = [s for s in subs if s.assignment.batch == b]
        b_scores = [p for s, p in scored if s.assignment.batch == b]
        n_students = students_per_batch.get(b, 0)
        past = [a for a in b_assign if a.deadline < now]
        exp_b = n_students * len(past)
        miss_b = sum(max(0, n_students - sum(1 for s in a.submissions if not s.superseded)) for a in past)
        avg_b = mean(b_scores) if b_scores else None
        late_rate = sum(1 for s in b_subs if s.is_late) / len(b_subs) * 100 if b_subs else 0
        missing_rate = miss_b / exp_b * 100 if exp_b else 0
        dom = b_assign[0].domain if b_assign else ""
        weak = None
        if dom in heatmap and b in heatmap[dom]["batches"]:
            idx = heatmap[dom]["batches"].index(b)
            cands = [(r["cells"][idx], r["criterion"]) for r in heatmap[dom]["rows"] if r["cells"][idx] is not None]
            if cands:
                v, n = min(cands)
                weak = {"criterion": n, "avg": v}
        reasons = []
        if avg_b is not None and avg_b < 60:
            reasons.append(f"Average score {avg_b:.0f}% (below 60%)")
        if late_rate > 25:
            reasons.append(f"{late_rate:.0f}% of submissions late")
        if missing_rate > 20:
            reasons.append(f"{missing_rate:.0f}% of expected submissions missing")
        if weak and weak["avg"] < 50:
            reasons.append(f"Weak on '{weak['criterion']}' ({weak['avg']:.0f}%)")
        level = "high" if (len(reasons) >= 2 or (avg_b is not None and avg_b < 50)) else "medium" if reasons else "low"
        at_risk.append({
            "batch": b, "domain": dom, "students": n_students, "submissions": len(b_subs),
            "avg_score": _r(avg_b), "late_rate": _r(late_rate), "missing_rate": _r(missing_rate),
            "weakest": weak, "risk": level, "reasons": reasons,
        })
    order = {"high": 0, "medium": 1, "low": 2}
    at_risk.sort(key=lambda r: (order[r["risk"]], r["avg_score"] if r["avg_score"] is not None else 999))

    def brief(s: Submission) -> dict:
        p = pct(s)
        return {"id": s.id, "student": s.student.name, "batch": s.assignment.batch, "assignment": s.assignment.title,
                "domain": s.assignment.domain, "status": s.status, "is_late": s.is_late,
                "submitted_at": iso(s.submitted_at), "score_pct": _r(p)}

    pending = sorted([s for s in subs if s.status in PENDING], key=lambda s: s.submitted_at)[:8]
    late_list = sorted([s for s in subs if s.is_late], key=lambda s: s.submitted_at, reverse=True)[:8]

    return {
        "scope": "organization" if user.role == "head" else "my_assignments",
        "filters": {"domain": domain, "batch": batch},
        "kpis": kpis, "domains": domain_rows, "distribution": distribution, "trend": trend,
        "heatmap": heatmap, "weakest_criteria": weakest[:6], "at_risk": at_risk,
        "pending": [brief(s) for s in pending], "late": [brief(s) for s in late_list],
    }
