"""Seed realistic demo data on first start: users for every role, 8 batches across 4 domains,
assignments with rubrics, and submissions at every stage of the lifecycle."""
import random
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .evaluator.heuristic import match_concepts
from .models import (Assignment, CriterionScore, Evaluation, RubricCriterion, Submission, SubmissionEvent, User,
                     utcnow)
from .parser import analyse
from .security import hash_password
from .seed_data import BATCHES, DEMO_PASSWORD, FACULTY, FIRST, LAST, OFFSETS, STUDENTS_PER_BATCH, TEMPLATES
from .seed_snippets import SNIPPETS


def _justification(name: str, pct: float) -> str:
    if pct >= 80:
        return f"Clear evidence for {name.lower()}; meets the rubric expectations with only minor gaps."
    if pct >= 55:
        return f"{name} is partially addressed: the core elements are present but some expected steps are missing."
    return f"Limited evidence of {name.lower()}; key elements expected by the rubric are missing."


def _tip(name: str, domain: str) -> str:
    concepts = match_concepts(name, domain)
    tip = next((c.tip for c in concepts if c.tip), "")
    return f"{name}: {tip}" if tip else f"{name}: strengthen this area with clearer evidence."


def seed(db: Session) -> None:
    if db.scalar(select(User.id).limit(1)):
        return
    rng = random.Random(2026)
    now = utcnow().replace(minute=0, second=0, microsecond=0)
    shared_hash = hash_password(DEMO_PASSWORD)

    head = User(name="Dr. Rajesh Iyer", email="head@evalai.demo", password_hash=shared_hash, role="head",
                title="Academic Head, Skills and IOI", is_demo=True)
    db.add(head)
    faculty: dict[str, User] = {}
    for dom, (email, name, title) in FACULTY.items():
        if email not in {f.email for f in faculty.values()}:
            u = User(name=name, email=email, password_hash=shared_hash, role="faculty", title=title,
                     domain=dom, is_demo=email == "faculty@evalai.demo")
            db.add(u)
            faculty[dom] = u
        else:
            faculty[dom] = next(f for f in faculty.values() if f.email == email)

    students: dict[str, list[User]] = {}
    used = set()
    for batch, (dom, *_rest) in BATCHES.items():
        students[batch] = []
        for i in range(STUDENTS_PER_BATCH):
            if batch == "DS-07" and i == 0:
                u = User(name="Aarav Mehta", email="student@evalai.demo", password_hash=shared_hash, role="student",
                         batch=batch, domain=dom, title=f"Student, {batch}", is_demo=True)
            else:
                while True:
                    name = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
                    if name not in used:
                        used.add(name)
                        break
                email = name.lower().replace(" ", ".") + "@evalai.demo"
                u = User(name=name, email=email, password_hash=shared_hash, role="student", batch=batch,
                         domain=dom, title=f"Student, {batch}")
            db.add(u)
            students[batch].append(u)
    db.flush()

    parsed_cache = {}
    for dom_code, (good, weak) in SNIPPETS.items():
        parsed_cache[(dom_code, True)] = analyse([good])
        parsed_cache[(dom_code, False)] = analyse([weak])

    for batch, (dom, mean_pct, sd, late_p, submit_p) in BATCHES.items():
        for t_index, (title, day_offset, problem, crits) in enumerate(TEMPLATES[dom]):
            jitter = rng.randint(0, 2) if day_offset < 0 else 0
            a = Assignment(title=title, domain=dom, batch=batch, problem_statement=problem,
                           deadline=now + timedelta(days=day_offset - jitter, hours=18 - now.hour),
                           created_by_id=faculty[dom].id, created_at=now + timedelta(days=day_offset - 14))
            for pos, (n, d, m) in enumerate(crits):
                a.criteria.append(RubricCriterion(name=n, description=d, max_marks=m, position=pos))
            db.add(a)
            db.flush()
            upcoming = a.deadline > now
            improvement = 3 if t_index == 1 else 0

            for s_index, student in enumerate(students[batch]):
                demo = student.email == "student@evalai.demo"
                if demo and upcoming:
                    continue  # leave the open assignment for the live demo
                if upcoming and rng.random() > 0.3:
                    continue
                if not upcoming and not demo and rng.random() > submit_p:
                    continue
                ability = mean_pct + improvement + rng.gauss(0, sd)
                late = (not upcoming) and (not demo) and rng.random() < late_p
                if upcoming:
                    submitted_at = now - timedelta(hours=rng.uniform(3, 60))
                elif late:
                    submitted_at = a.deadline + timedelta(hours=rng.uniform(1, 40))
                else:
                    submitted_at = a.deadline - timedelta(hours=rng.uniform(2, 120))
                (path, code) = SNIPPETS[dom][0 if ability >= 65 else 1]
                preview, summary, _ = parsed_cache[(dom, ability >= 65)]

                # lifecycle stage
                if upcoming:
                    status = "ai_draft_ready"
                elif t_index == 0:
                    status = "released" if rng.random() < 0.94 else "under_review"
                else:
                    r = rng.random()
                    status = "released" if r < 0.45 else "ai_draft_ready" if r < 0.75 else "under_review"
                if demo:
                    status = "released" if t_index == 0 else "ai_draft_ready"

                sub = Submission(assignment_id=a.id, student_id=student.id, kind="file", filename=path,
                                 files=preview, parse_summary=summary, submitted_at=submitted_at, is_late=late,
                                 status=status)
                db.add(sub)
                db.flush()

                scores = []
                for c in a.criteria:
                    pct = ability + OFFSETS.get(c.name, 0) + rng.gauss(0, 8)
                    pct = max(5, min(100, pct))
                    marks = round(pct / 100 * c.max_marks * 2) / 2
                    scores.append([c, marks, marks, _justification(c.name, pct), None])
                if demo and t_index == 0:
                    fixed = [9, 6, 8, 9, 8]
                    for row, m in zip(scores, fixed):
                        row[1] = row[2] = m
                    scores[0][3] = "Distributions and class imbalance explored with clear plots."
                    scores[1][3] = "Scaler fitted before the train/test split, so test data influences training."
                    scores[2][3] = "5-fold CV used; folds are not stratified."
                    scores[3][3] = "ROC-AUC reported and interpreted correctly."
                    scores[4][3] = "Readable cells; some functions lack docstrings."
                    scores[1][2] = 7
                    scores[1][4] = "Leakage is limited to scaling; partial credit for identifying it in the notes."

                reviewed = status in ("under_review", "released")
                if reviewed and not demo and rng.random() < 0.25:
                    row = rng.choice(scores)
                    delta = rng.choice([-1, 1])
                    row[2] = max(0, min(row[0].max_marks, row[1] + delta))
                    row[4] = "Adjusted after reviewing the code." if delta > 0 else "Requirement only partly met."

                ordered = sorted(scores, key=lambda r: r[1] / r[0].max_marks)
                strengths = [f"{r[0].name}: {r[3]}" for r in reversed(ordered[-2:]) if r[1] / r[0].max_marks >= 0.7]
                improvements = [_tip(r[0].name, dom) for r in ordered[:2] if r[1] / r[0].max_marks < 0.75]
                if demo and t_index == 0:
                    strengths = ["Thorough EDA with clear visualisations.", "Clear metric reporting and interpretation."]
                    improvements = ["Fit preprocessing inside a Pipeline after the split.",
                                    "Use stratified folds for the imbalanced target."]
                ai_total = sum(r[1] for r in scores)
                final_total = sum(r[2] for r in scores)
                ev = Evaluation(submission_id=sub.id, engine="heuristic", engine_note="Seeded demo record.",
                                summary=f"Draft score {ai_total:g}/{a.max_total:g} against the rubric.",
                                strengths=strengths or ["Submission covers the core task."],
                                improvements=improvements or ["Add tests and document key decisions."],
                                ai_total=ai_total, final_total=final_total, max_total=a.max_total,
                                created_at=submitted_at + timedelta(seconds=40))
                if reviewed:
                    ev.reviewed_by_id = faculty[dom].id
                    ev.reviewed_at = submitted_at + timedelta(hours=rng.uniform(20, 50))
                    if demo:
                        ev.faculty_remarks = "Good work. Revisit the leakage issue before the next project."
                    elif rng.random() < 0.4:
                        ev.faculty_remarks = rng.choice([
                            "Solid submission. Focus on the improvement points in your next assignment.",
                            "Good progress. Please book a mentoring slot to go over the weaker criteria.",
                            "Well structured work; keep documenting your reasoning like this."])
                if status == "released":
                    ev.released_at = (ev.reviewed_at or submitted_at) + timedelta(hours=rng.uniform(1, 20))
                db.add(ev)
                db.flush()
                for c, ai_m, final_m, just, note in scores:
                    db.add(CriterionScore(evaluation_id=ev.id, criterion_id=c.id, ai_marks=ai_m, final_marks=final_m,
                                          justification=just, faculty_note=note))

                timing = "late" if late else "on time"
                events = [("submitted", f"Received {timing} via file", submitted_at),
                          ("evaluating", "Parsing and scoring against the rubric", submitted_at + timedelta(seconds=5)),
                          ("ai_draft_ready", f"AI draft ready: {ai_total:g}/{a.max_total:g}", ev.created_at)]
                if reviewed:
                    events.append(("under_review", f"Reviewed by {faculty[dom].name}", ev.reviewed_at))
                if status == "released":
                    events.append(("released", f"Released to student: {final_total:g}/{a.max_total:g}", ev.released_at))
                for st, note, at in events:
                    db.add(SubmissionEvent(submission_id=sub.id, status=st, note=note, at=at))
    db.commit()
