"""Global University-Wide UBMA Exam Timetable Solver (All 24 Departments Simultaneously)."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta, timezone
import math
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import Actor, require_actor
from app.core.security import Role
from app.db.session import get_db
from app.models import ExamProposal, Reservation, Room
from app.services import booking as B
from app.services.ai_campus import interpret_exam_notes_via_llm
from app.services.booking import BookingError, add_audit

router = APIRouter(prefix="/exams", tags=["exams-planner"])

EXAM_TIMES = [(8, 30, 10, 0), (10, 15, 11, 45), (13, 0, 14, 30), (14, 45, 16, 15)]


class ExamModuleItem(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    mode: Literal["in_person", "online_remote", "online_on_campus"] = "in_person"
    teacher: str = ""
    order: int = 1


class ExamProposalIn(BaseModel):
    faculty: str
    department: str
    level: str = "L3"
    section_label: str = "Section A"
    student_count: int = Field(default=90, ge=5, le=500)
    two_sections_merged: bool = False
    week1_start: str
    modules: list[ExamModuleItem]
    delegate_note: str = ""
    teacher_note: str = ""


class SolveAllIn(BaseModel):
    week1_start: str
    proposal_ids: list[int] | None = None
    delegate_notes: str = ""
    teacher_notes: str = ""
    custom_cohorts: list[dict[str, Any]] | None = None


def _serialize_proposal(p: ExamProposal) -> dict[str, Any]:
    return {
        "id": p.id,
        "faculty": p.faculty,
        "department": p.department,
        "level": p.level,
        "section_label": p.section_label,
        "student_count": p.student_count,
        "two_sections_merged": p.two_sections_merged,
        "week1_start": p.week1_start,
        "modules": p.modules or [],
        "generated_schedule": p.generated_schedule or [],
        "delegate_login": p.delegate_login,
        "delegate_note": p.delegate_note,
        "teacher_override_by": p.teacher_override_by,
        "teacher_note": p.teacher_note,
        "status": p.status,
        "updated_at": p.updated_at.isoformat() if p.updated_at else None,
    }


def _slot_is_free_for_amphi(
    db: Session, room_code: str, s: datetime, e: datetime, ignore_groups: set[str] | None = None
) -> bool:
    rows = list(
        db.execute(
            select(Reservation).where(
                Reservation.room_code == room_code,
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.starts_at < e,
                Reservation.ends_at > s,
            )
        ).scalars()
    )
    for r in rows:
        if ignore_groups and r.usage == "examen" and r.group_name in ignore_groups:
            continue
        return False
    return True


def _building_has_noise(db: Session, building_code: str, s: datetime, e: datetime) -> bool:
    noisy = list(
        db.execute(
            select(Reservation, Room)
            .join(Room, Room.code == Reservation.room_code)
            .where(
                Room.building_code == building_code,
                Reservation.usage.in_(("evenement", "sport")),
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.starts_at < e,
                Reservation.ends_at > s,
            )
        ).all()
    )
    return len(noisy) > 0


def _pick_amphis_for_slot(
    db: Session,
    amphis: list[Room],
    required_seats: int,
    allow_pair: bool,
    s: datetime,
    e: datetime,
    reserved_amphis: set[tuple[str, str]],
    ignore_groups: set[str] | None = None,
) -> tuple[list[Room], bool] | None:
    slot_key = s.isoformat()
    free_amphis = [
        r
        for r in amphis
        if (r.code, slot_key) not in reserved_amphis and _slot_is_free_for_amphi(db, r.code, s, e, ignore_groups)
    ]
    if not free_amphis:
        return None

    quiet_amphis = [r for r in free_amphis if not _building_has_noise(db, r.building_code, s, e)]
    pool = quiet_amphis if quiet_amphis else free_amphis
    is_quiet = len(quiet_amphis) > 0

    singles = sorted([r for r in pool if r.capacity_nom >= required_seats], key=lambda x: x.capacity_nom)
    if singles:
        return [singles[0]], is_quiet

    if allow_pair or required_seats > max(r.capacity_nom for r in pool):
        by_cap = sorted(pool, key=lambda x: x.capacity_nom, reverse=True)
        for i in range(len(by_cap)):
            for j in range(i + 1, len(by_cap)):
                if by_cap[i].capacity_nom + by_cap[j].capacity_nom >= required_seats:
                    return [by_cap[i], by_cap[j]], is_quiet
        if len(by_cap) >= 2:
            return [by_cap[0], by_cap[1]], is_quiet

    return None



DAY_NAME_TO_DOW = {
    "sunday": 6, "dimanche": 6, "الأحد": 6,
    "monday": 0, "lundi": 0, "الإثنين": 0,
    "tuesday": 1, "mardi": 1, "الثلاثاء": 1,
    "wednesday": 2, "mercredi": 2, "الأربعاء": 2,
    "thursday": 3, "jeudi": 3, "الخميس": 3,
}


def _apply_notes_to_cohorts(
    cohorts: list[ExamProposal],
    delegate_notes: str,
    teacher_notes: str,
    week1_start_str: str,
) -> tuple[list[dict[str, Any]], set[tuple[str, str]], list[str]]:
    """Parses plain-text Delegate & Teacher notes into concrete solver constraints."""
    import re
    w1 = date.fromisoformat(week1_start_str)
    all_days = [w1 + timedelta(days=d) for d in range(-7, 14)]
    blocked_teacher_slots: set[tuple[str, str]] = set()
    applied_rules: list[str] = []

    d_low = delegate_notes.lower()
    t_low = teacher_notes.lower()
    combined = f"{d_low}\n{t_low}"

    # 1. Teacher unavailability constraints: "<Name> unavailable <day> [morning|afternoon]"
    all_teachers = {
        (m.get("teacher") or "").strip()
        for c in cohorts
        for m in (c.modules or [])
        if (m.get("teacher") or "").strip()
    }
    for line in re.split(r"[\n.;]+", teacher_notes):
        l_low = line.lower().strip()
        if not l_low:
            continue
        if any(kw in l_low for kw in ("unavailable", "indisponible", "not available", "busy", "cannot", "غير متاح")):
            matched_teacher = next((t for t in all_teachers if t.lower() in l_low or t.split()[0].lower() in l_low), None)
            if not matched_teacher:
                continue
            target_dows = [dow for word, dow in DAY_NAME_TO_DOW.items() if word in l_low]
            if not target_dows:
                target_dows = [6, 0, 1, 2, 3]
            is_morning = "morning" in l_low or "matin" in l_low or "صباح" in l_low
            is_afternoon = "afternoon" in l_low or "après" in l_low or "مساء" in l_low
            slots_to_block = (
                EXAM_TIMES[:2] if is_morning and not is_afternoon
                else EXAM_TIMES[2:] if is_afternoon and not is_morning
                else EXAM_TIMES
            )
            for d in all_days:
                if d.weekday() in target_dows:
                    for h1, m1, _, _ in slots_to_block:
                        s_iso = datetime.combine(d, time(h1, m1), tzinfo=timezone.utc).isoformat()
                        blocked_teacher_slots.add((matched_teacher, s_iso))
            applied_rules.append(f"Blocked {matched_teacher} per teacher note")

    # 2. Build mutable cohort specs & apply Delegate order/mode/merge notes
    specs: list[dict[str, Any]] = []
    for c in cohorts:
        mods = [dict(m) for m in (c.modules or [])]
        merged = c.two_sections_merged

        # Check merge hints
        dept_key = c.department.lower()
        if f"merge" in combined and (dept_key in combined or c.level.lower() in combined):
            merged = True
            applied_rules.append(f"Merged sections for {c.department} {c.level}")

        # Check online / pre-exam hints per module
        for m in mods:
            mname_low = m["name"].lower()
            short_tokens = [tok for tok in re.split(r"\W+", mname_low) if len(tok) >= 5]
            mentioned = mname_low in combined or (len(short_tokens) >= 1 and all(tok in combined for tok in short_tokens[:2]))
            if mentioned:
                if "online_on_campus" in combined or ("on-campus" in combined and "week 0" in combined) or ("in-person" in combined and "week before" in combined):
                    m["mode"] = "online_on_campus"
                    applied_rules.append(f"{m['name']} -> Pre-Exam Week (On-Campus Amphi)")
                elif "online" in combined or "remote" in combined or "عن بعد" in combined:
                    m["mode"] = "online_remote"
                    applied_rules.append(f"{m['name']} -> Pre-Exam Week (Online)")

        # Check explicit "<Module A> before <Module B>" ordering in delegate notes
        for line in re.split(r"[\n.;]+", delegate_notes):
            ll = line.lower()
            if "before" in ll or "avant" in ll or "قبل" in ll:
                sep = "before" if "before" in ll else "avant" if "avant" in ll else "قبل"
                parts = ll.split(sep, 1)
                if len(parts) == 2:
                    left, right = parts
                    idx_a = next((i for i, m in enumerate(mods) if any(tok in left for tok in re.split(r"\W+", m["name"].lower()) if len(tok) >= 5)), None)
                    idx_b = next((i for i, m in enumerate(mods) if any(tok in right for tok in re.split(r"\W+", m["name"].lower()) if len(tok) >= 5)), None)
                    if idx_a is not None and idx_b is not None and idx_a > idx_b:
                        mods[idx_a], mods[idx_b] = mods[idx_b], mods[idx_a]
                        for i, m in enumerate(mods):
                            m["order"] = i + 1
                        applied_rules.append(f"Reordered: {mods[idx_b]['name']} before {mods[idx_a]['name']}")

        specs.append({
            "obj": c,
            "mods": mods,
            "merged": merged,
        })

    # Also consult active LLM (Default Qwen or Hooked GLM-5.3-Flash) for rich multi-rule natural notes
    llm_parsed = interpret_exam_notes_via_llm(cohorts, delegate_notes, teacher_notes, week1_start_str)
    if llm_parsed:
        for b_date_s in llm_parsed.get("blocked_dates") or []:
            try:
                bd = date.fromisoformat(b_date_s)
                for h1, m1, _, _ in EXAM_TIMES:
                    iso_s = datetime.combine(bd, time(h1, m1), tzinfo=timezone.utc).isoformat()
                    for tname in all_teachers:
                        blocked_teacher_slots.add((tname, iso_s))
                applied_rules.append(f"Holiday / blocked date: {b_date_s}")
            except Exception:
                pass
        for tb in llm_parsed.get("teacher_blocks") or []:
            tname = tb.get("teacher", "")
            d_str = tb.get("date", "")
            per = tb.get("period", "all")
            slots = EXAM_TIMES[:2] if per == "morning" else EXAM_TIMES[2:] if per == "afternoon" else EXAM_TIMES
            if tname and d_str:
                try:
                    bd = date.fromisoformat(d_str)
                    for h1, m1, _, _ in slots:
                        blocked_teacher_slots.add((tname, datetime.combine(bd, time(h1, m1), tzinfo=timezone.utc).isoformat()))
                except Exception:
                    pass
        for mm in llm_parsed.get("module_modes") or []:
            mname = (mm.get("module") or "").lower()
            mode = mm.get("mode")
            if mode in ("in_person", "online_remote", "online_on_campus"):
                for sp in specs:
                    for m in sp["mods"]:
                        if m["name"].lower() == mname:
                            m["mode"] = mode
        for ro in llm_parsed.get("reorders") or []:
            f_m = (ro.get("first_module") or "").lower()
            s_m = (ro.get("second_module") or "").lower()
            for sp in specs:
                i1 = next((i for i, m in enumerate(sp["mods"]) if f_m and f_m in m["name"].lower()), None)
                i2 = next((i for i, m in enumerate(sp["mods"]) if s_m and s_m in m["name"].lower()), None)
                if i1 is not None and i2 is not None and i1 > i2:
                    sp["mods"][i1], sp["mods"][i2] = sp["mods"][i2], sp["mods"][i1]
                    for idx, m in enumerate(sp["mods"]):
                        m["order"] = idx + 1
        for rs in llm_parsed.get("rules_summary") or []:
            applied_rules.append(rs)

    return specs, blocked_teacher_slots, applied_rules


def solve_university_cohorts(
    db: Session,
    cohorts: list[ExamProposal],
    week1_start_str: str,
    delegate_notes: str = "",
    teacher_notes: str = "",
) -> dict[int, list[dict[str, Any]]]:
    try:
        w1 = date.fromisoformat(week1_start_str)
    except ValueError:
        raise HTTPException(422, "Invalid week1_start date")

    amphis = list(
        db.execute(
            select(Room)
            .where(Room.space_type == "amphi", Room.status == "disponible")
            .order_by(Room.capacity_nom)
        ).scalars()
    )
    if not amphis:
        raise HTTPException(409, "No available amphitheaters found")

    week0_days = [
        w1 - timedelta(days=7) + timedelta(days=d)
        for d in range(7)
        if (w1 - timedelta(days=7) + timedelta(days=d)).weekday() not in (4, 5)
    ]
    week1_days = [w1 + timedelta(days=d) for d in range(7) if (w1 + timedelta(days=d)).weekday() not in (4, 5)]
    week2_days = [w1 + timedelta(days=7 + d) for d in range(7) if (w1 + timedelta(days=7 + d)).weekday() not in (4, 5)]

    specs, blocked_teachers, _ = _apply_notes_to_cohorts(cohorts, delegate_notes, teacher_notes, week1_start_str)
    spec_by_id = {s["obj"].id: s for s in specs}

    reserved_amphis: set[tuple[str, str]] = set()
    reserved_teachers: set[tuple[str, str]] = set(blocked_teachers)
    results: dict[int, list[dict[str, Any]]] = {}

    ignore_groups = {f"{c.department} · {c.level} ({c.section_label})" for c in cohorts}
    ordered_cohorts = sorted(cohorts, key=lambda c: c.student_count, reverse=True)

    for c_idx, cohort in enumerate(ordered_cohorts):
        spec = spec_by_id[cohort.id]
        required_seats = cohort.student_count * 2
        sorted_mods = sorted(spec["mods"], key=lambda m: m.get("order", 1))
        merged_flag = spec["merged"]
        cohort_schedule: list[dict[str, Any]] = []

        pre_idx = 0
        for mod in sorted_mods:
            mode = mod.get("mode", "in_person")
            if mode == "in_person":
                continue
            day = week0_days[(pre_idx + c_idx) % len(week0_days)]
            pre_idx += 1
            h1, m1, h2, m2 = EXAM_TIMES[c_idx % len(EXAM_TIMES)]
            s = datetime.combine(day, time(h1, m1), tzinfo=timezone.utc)
            e = datetime.combine(day, time(h2, m2), tzinfo=timezone.utc)
            teacher_name = (mod.get("teacher") or "").strip()

            if mode == "online_remote":
                cohort_schedule.append(
                    {
                        "module": mod["name"],
                        "mode": "online_remote",
                        "week": 0,
                        "date": day.isoformat(),
                        "starts_at": s.isoformat(),
                        "ends_at": e.isoformat(),
                        "rooms": ["ONLINE"],
                        "paired": False,
                        "quiet_verified": True,
                        "anti_cheat_50": False,
                        "teacher": teacher_name,
                        "student_count": cohort.student_count,
                    }
                )
            else:
                picked = _pick_amphis_for_slot(
                    db, amphis, required_seats, merged_flag, s, e, reserved_amphis, ignore_groups
                )
                if not picked:
                    raise HTTPException(409, f"No free amphi in Pre-Exam Week for {cohort.department} {cohort.level}: {mod['name']}")
                chosen, is_quiet = picked
                for rm in chosen:
                    reserved_amphis.add((rm.code, s.isoformat()))
                if teacher_name:
                    reserved_teachers.add((teacher_name, s.isoformat()))
                cohort_schedule.append(
                    {
                        "module": mod["name"],
                        "mode": "online_on_campus",
                        "week": 0,
                        "date": day.isoformat(),
                        "starts_at": s.isoformat(),
                        "ends_at": e.isoformat(),
                        "rooms": [r.code for r in chosen],
                        "paired": len(chosen) > 1,
                        "quiet_verified": is_quiet,
                        "anti_cheat_50": True,
                        "teacher": teacher_name,
                        "student_count": cohort.student_count,
                    }
                )

        in_person_mods = [m for m in sorted_mods if m.get("mode", "in_person") == "in_person"]
        w1_count = math.ceil(len(in_person_mods) / 2)
        w1_mods = in_person_mods[:w1_count]
        w2_mods = in_person_mods[w1_count:]

        last_exam_day: date | None = None

        def place_in_pool(mod: dict, days_pool: list[date], week_num: int) -> bool:
            nonlocal last_exam_day
            teacher_name = (mod.get("teacher") or "").strip()
            for day in days_pool:
                if last_exam_day is not None and (day - last_exam_day).days < 2:
                    continue
                for slot_offset in range(len(EXAM_TIMES)):
                    h1, m1, h2, m2 = EXAM_TIMES[(slot_offset + c_idx) % len(EXAM_TIMES)]
                    s = datetime.combine(day, time(h1, m1), tzinfo=timezone.utc)
                    e = datetime.combine(day, time(h2, m2), tzinfo=timezone.utc)
                    slot_iso = s.isoformat()

                    if teacher_name and (teacher_name, slot_iso) in reserved_teachers:
                        continue

                    picked = _pick_amphis_for_slot(
                        db, amphis, required_seats, merged_flag, s, e, reserved_amphis, ignore_groups
                    )
                    if picked:
                        chosen, is_quiet = picked
                        for rm in chosen:
                            reserved_amphis.add((rm.code, slot_iso))
                        if teacher_name:
                            reserved_teachers.add((teacher_name, slot_iso))
                        cohort_schedule.append(
                            {
                                "module": mod["name"],
                                "mode": "in_person",
                                "week": week_num,
                                "date": day.isoformat(),
                                "starts_at": slot_iso,
                                "ends_at": e.isoformat(),
                                "rooms": [r.code for r in chosen],
                                "paired": len(chosen) > 1,
                                "quiet_verified": is_quiet,
                                "anti_cheat_50": True,
                                "teacher": teacher_name,
                                "student_count": cohort.student_count,
                            }
                        )
                        last_exam_day = day
                        return True
            return False

        for m in w1_mods:
            if not place_in_pool(m, week1_days, 1):
                if not place_in_pool(m, week2_days, 2):
                    raise HTTPException(409, f"Could not place '{m['name']}' for {cohort.department} {cohort.level}")

        for m in w2_mods:
            if not place_in_pool(m, week2_days, 2):
                raise HTTPException(409, f"Could not place '{m['name']}' in Week 2 for {cohort.department} {cohort.level}")

        results[cohort.id] = cohort_schedule

    return results


@router.get("/proposals")
def list_proposals(department: str = "", level: str = "", db: Session = Depends(get_db)):
    stmt = select(ExamProposal).order_by(ExamProposal.faculty, ExamProposal.department, ExamProposal.level)
    if department:
        stmt = stmt.where(ExamProposal.department == department)
    if level:
        stmt = stmt.where(ExamProposal.level == level)
    return [_serialize_proposal(p) for p in db.execute(stmt).scalars()]


@router.post("/proposals", status_code=201)
def save_proposal(
    payload: ExamProposalIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    existing = db.execute(
        select(ExamProposal).where(
            ExamProposal.department == payload.department,
            ExamProposal.level == payload.level,
            ExamProposal.section_label == payload.section_label,
        )
    ).scalar_one_or_none()

    mods_json = [m.model_dump() for m in payload.modules]
    is_teacher_or_mgr = actor.role in (Role.A2, Role.A3, Role.N1, Role.N2, Role.N3)

    if existing:
        existing.faculty = payload.faculty
        existing.student_count = payload.student_count
        existing.two_sections_merged = payload.two_sections_merged
        existing.week1_start = payload.week1_start
        existing.modules = mods_json
        if actor.role == Role.A1:
            existing.delegate_login = actor.login
            existing.delegate_note = payload.delegate_note
            if existing.status != "published":
                existing.status = "delegate_draft"
        elif is_teacher_or_mgr:
            existing.teacher_override_by = actor.name
            existing.teacher_note = payload.teacher_note
            if existing.status != "published":
                existing.status = "teacher_reviewed"
        p = existing
    else:
        p = ExamProposal(
            faculty=payload.faculty,
            department=payload.department,
            level=payload.level,
            section_label=payload.section_label,
            student_count=payload.student_count,
            two_sections_merged=payload.two_sections_merged,
            week1_start=payload.week1_start,
            modules=mods_json,
            delegate_login=actor.login if actor.role == Role.A1 else "",
            delegate_note=payload.delegate_note,
            teacher_override_by=actor.name if is_teacher_or_mgr else "",
            teacher_note=payload.teacher_note,
            status="teacher_reviewed" if is_teacher_or_mgr else "delegate_draft",
        )
        db.add(p)

    add_audit(db, actor.login, actor.role.value, "exam.proposal_saved", "exam_proposal", f"{payload.department}/{payload.level}", f"status={p.status}")
    db.commit()
    db.refresh(p)
    return _serialize_proposal(p)


@router.post("/solve-all")
def solve_all_university_exams(payload: SolveAllIn, db: Session = Depends(get_db)):
    stmt = select(ExamProposal).order_by(ExamProposal.id)
    if payload.proposal_ids:
        stmt = stmt.where(ExamProposal.id.in_(payload.proposal_ids))
    cohorts = list(db.execute(stmt).scalars())
    if not cohorts:
        raise HTTPException(404, "No university cohorts configured")

    _, _, applied_rules = _apply_notes_to_cohorts(cohorts, payload.delegate_notes, payload.teacher_notes, payload.week1_start)
    solved_map = solve_university_cohorts(db, cohorts, payload.week1_start, payload.delegate_notes, payload.teacher_notes)
    amphi_codes = [
        r.code for r in db.execute(select(Room).where(Room.space_type == "amphi", Room.status == "disponible").order_by(Room.code)).scalars()
    ]
    out = []
    total_exams = 0
    for c in cohorts:
        sched = solved_map[c.id]
        total_exams += len(sched)
        out.append(
            {
                "proposal_id": c.id,
                "faculty": c.faculty,
                "department": c.department,
                "level": c.level,
                "section_label": c.section_label,
                "student_count": c.student_count,
                "schedule": sched,
            }
        )
    return {"cohorts_solved": len(out), "total_exams": total_exams, "cohorts": out, "applied_rules": list(dict.fromkeys(applied_rules)), "amphis": amphi_codes}


@router.post("/publish-all")
def publish_all_university_exams(
    payload: SolveAllIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    if actor.role not in (Role.A2, Role.A3, Role.N1, Role.N2, Role.N3):
        raise HTTPException(403, "Only teachers or administration can publish the university exam timetable")

    stmt = select(ExamProposal).order_by(ExamProposal.id)
    if payload.proposal_ids:
        stmt = stmt.where(ExamProposal.id.in_(payload.proposal_ids))
    cohorts = list(db.execute(stmt).scalars())
    if not cohorts:
        raise HTTPException(404, "No university cohorts configured")

    for c in cohorts:
        grp = f"{c.department} · {c.level} ({c.section_label})"
        old_rows = list(
            db.execute(
                select(Reservation).where(
                    Reservation.usage == "examen",
                    Reservation.group_name == grp,
                )
            ).scalars()
        )
        for old in old_rows:
            db.delete(old)
    db.flush()

    if payload.custom_cohorts:
        solved_map = {int(item["proposal_id"]): item["schedule"] for item in payload.custom_cohorts}
    else:
        solved_map = solve_university_cohorts(db, cohorts, payload.week1_start, payload.delegate_notes, payload.teacher_notes)
    created_ids: list[int] = []

    for c in cohorts:
        sched = solved_map.get(c.id, c.generated_schedule or [])
        c.week1_start = payload.week1_start
        c.generated_schedule = sched
        c.status = "published"
        grp = f"{c.department} · {c.level} ({c.section_label})"

        for slot in sched:
            if slot["mode"] == "online_remote":
                continue
            rooms = slot["rooms"]
            s = datetime.fromisoformat(slot["starts_at"])
            e = datetime.fromisoformat(slot["ends_at"])
            per_room_eff = max(1, c.student_count // len(rooms))
            for idx, rcode in enumerate(rooms):
                pair_tag = f" ({idx + 1}/{len(rooms)})" if len(rooms) > 1 else ""
                try:
                    res = B.create_reservation(
                        db,
                        actor=actor,
                        room_code=rcode,
                        start=s,
                        end=e,
                        usage="examen",
                        effectif=per_room_eff,
                        motive=f"{slot['module']}{pair_tag}",
                        group_name=grp,
                        teacher=slot["teacher"] or actor.name,
                        source="UI",
                    )
                    created_ids.append(res.id)
                except BookingError as exc:
                    raise HTTPException(exc.code, exc.message)

    add_audit(
        db, actor.login, actor.role.value, "exam.published_all", "exam_proposal", "university",
        f"{len(cohorts)} cohorts, {len(created_ids)} amphi slots locked",
    )
    db.commit()
    return {
        "cohorts_published": len(cohorts),
        "created_reservations": len(created_ids),
        "proposals": [_serialize_proposal(c) for c in cohorts],
    }
