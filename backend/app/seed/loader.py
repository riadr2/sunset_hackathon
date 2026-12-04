"""Option B — Full Cleaned UBMA Sidi Amar Master Seeder:
- 3 Faculties, 11 Real Blocs/Wings, 215+ Verified Sidi Amar Rooms
- Real 2026-2027 Modules, Real Professors, Real 5 Timetable Slots
- 150 Conflict-Free Reservations, 10 Tickets, 7 Demo Roles, 3 Preventive Contracts
"""
from datetime import date, datetime, time, timedelta, timezone
import json
from pathlib import Path
import random
import secrets

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.core.auth import DEMO_ROLE_DEFAULTS, hash_password, sha256_hex
from app.core.security import Role
from app.models import (
    AuditEntry,
    AuthChallenge,
    BuildingUnit,
    DemoUser,
    ExamProposal,
    FacilityAsset,
    AfterHoursPass,
    GearCustody,
    BenchBooking,
    GuardSweepLog,
    LabBench,
    LostItem,
    MaintenanceTicket,
    Notification,
    PreventiveContract,
    PriorityRule,
    QrAuthSession,
    Reservation,
    Room,
    WebAuthnCredential,
)
from app.seed.ubma_master import (
    BLD_NAMES,
    REAL_MODULES,
    SIDI_AMAR_UNITS,
    TIME_SLOTS_2026,
    VERIFIED_TEACHERS,
    build_verified_rooms,
)

TODAY = datetime.now(timezone.utc).date()

PRIORITY_DEFAULTS = [
    ("cours_regulier", "Cours réguliers", 1, True),
    ("examen", "Examens & contrôles", 2, False),
    ("evenement", "Manifestations scientifiques", 3, False),
    ("reunion", "Réunions", 4, False),
    ("usage_libre", "Usage libre (étudiants / clubs)", 5, True),
]

ROLE_POWERS = {
    Role.A1: "Réserve une salle d'usage libre, déclare une panne",
    Role.A2: "Réserve une salle (cours, rattrapage, soutenance), déclare une panne",
    Role.A3: "Gère les fiches salles, valide les réservations, planifie et clôture la maintenance",
    Role.N1: "Gère le département, cours prioritaires, résout les conflits internes",
    Role.N2: "Arbitre les conflits inter-départements, gère la faculté",
    Role.N3: "Paramètre les règles de priorité, vue globale et registre central",
    Role.N4: "Consulte et réserve pour son laboratoire (accès partiel)",
}


def _utc_dt(d: date, hh: int, mm: int = 0) -> datetime:
    return datetime.combine(d, time(hh, mm), tzinfo=timezone.utc)


def seed_all(db: Session) -> dict:
    rng = random.Random(13)

    for model in (
        AuthChallenge,
        QrAuthSession,
        WebAuthnCredential,
        AuditEntry,
        Notification,
        PreventiveContract,
        MaintenanceTicket,
        Reservation,
        PriorityRule,
        Room,
        BuildingUnit,
        DemoUser,
    ExamProposal,
    FacilityAsset,
    AfterHoursPass,
    GearCustody,
    BenchBooking,
    GuardSweepLog,
    LabBench,
    LostItem,
    ):
        db.execute(model.__table__.delete())
    db.commit()

    if db.bind and db.bind.dialect.name == "postgresql":
        db.execute(text("ALTER SEQUENCE reservations_id_seq RESTART WITH 1;"))
        db.execute(text("ALTER SEQUENCE building_units_id_seq RESTART WITH 1;"))
        db.execute(text("ALTER SEQUENCE preventive_contracts_id_seq RESTART WITH 1;"))
        db.commit()

    # 1. Hierarchy units (UBMA -> 3 Sidi Amar Faculties -> 11 Real Blocs)
    for code, name, utype, pcode, floors, surf, yr, cond, val, aff in SIDI_AMAR_UNITS:
        db.add(
            BuildingUnit(
                code=code,
                name=name,
                unit_type=utype,
                parent_code=pcode,
                floors=floors,
                surface_m2=surf,
                built_year=yr,
                condition_state=cond,
                estimated_value_dzd=val,
                affectation=aff,
                plan_filename=f"plan_{code.lower()}.pdf" if utype == "batiment" else "",
                plan_url="",
            )
        )

    # 2. All Verified Sidi Amar Rooms (LAB-08 & AMPHI-03 seeded in maintenance)
    rooms_data = build_verified_rooms()
    maint_rooms = {"LAB-08", "AMPHI-03"}
    mgrs = ["Mme L. Benali (ATS)", "M. K. Mansouri", "CRSICT Sidi Amar", "Service Maintenance FT"]

    for code, typ, bld, bloc, fac, floor, dept, cap_nom, eq in rooms_data:
        cap_max = int(cap_nom * 1.15)
        db.add(
            Room(
                code=code,
                name=f"{code} · {dept}",
                space_type=typ,
                faculty=fac,
                bloc=bloc,
                building_code=bld,
                building_name=BLD_NAMES[bld],
                floor=floor,
                capacity_nom=cap_nom,
                capacity_max=cap_max,
                equip_vp=bool(eq[0]),
                equip_tbi=bool(eq[1]),
                equip_clim=bool(eq[2]),
                equip_pmr=bool(eq[3]),
                equip_reseau=bool(eq[4]),
                equip_securite=True,
                department=dept,
                manager=rng.choice(mgrs),
                status="maintenance" if code in maint_rooms else "disponible",
                surface_m2=int(cap_nom * (1.4 if typ == "amphi" else 1.25)),
                built_year=rng.choice([2001, 2005, 2008, 2012, 2016]),
            )
        )
    db.flush()

    # 3. Priority rules & 7 Demo users (Law 18-07 synthetic student demo; real N3 TOTP)
    for utype, label, rank, auto in PRIORITY_DEFAULTS:
        db.add(PriorityRule(usage_type=utype, label=label, rank=rank, auto_confirm=auto))

    pw_hash = hash_password("sunset-demo")
    n3_recovery = [sha256_hex(f"SUNSET-R13-{i:04d}") for i in range(1, 9)]
    for role, (login, name, dept) in DEMO_ROLE_DEFAULTS.items():
        is_n3 = role == Role.N3
        db.add(
            DemoUser(
                role=role.value,
                name=name,
                login=login,
                department=dept,
                powers=ROLE_POWERS[role],
                password_hash=pw_hash,
                totp_secret="SUNSETRUBMAADMIN" if is_n3 else "",
                totp_enabled=is_n3,
                recovery_codes_hashes=n3_recovery if is_n3 else [],
            )
        )
    db.flush()

    # 4. 10 Maintenance Tickets on real Sidi Amar rooms
    t_now = datetime.now(timezone.utc)
    tickets_seed = [
        ("TCK-101", "ELN-43", "vp", "Vidéoprojecteur ne s'allume plus (lampe HS).", "moyenne", "mansouri@univ-annaba.dz", "declared", 0, "", 0, 0),
        ("TCK-102", "AMPHI-03", "sieges", "Rénovation rangées 8-12 endommagées.", "haute", "benali@univ-annaba.dz", "planned", 15, "Entreprise BATI-EST", 385000, 0),
        ("TCK-103", "SPORT-SA-01", "parquet", "Revêtement sol zone centrale — sécurité.", "haute", "benali@univ-annaba.dz", "closed", 100, "Interne ATS", 0, 47500),
        ("TCK-104", "LAB-08", "clim", "Climatisation hors service — compresseur bloqué.", "haute", "etudiant@univ-annaba.dz", "in_progress", 65, "SARL CLIM-ANNABA", 86000, 0),
        ("TCK-105", "AMPHI-02", "tbi", "TBI : stylet et calibration défaillants.", "moyenne", "mansouri@univ-annaba.dz", "declared", 0, "", 0, 0),
        ("TCK-106", "REU-CRSICT", "clim", "Fuite condensats climatiseur.", "basse", "benali@univ-annaba.dz", "closed", 100, "Interne ATS", 0, 6800),
        ("TCK-107", "INFO-02", "reseau", "Prises Ethernet rangées 2-3 sans signal.", "moyenne", "labo@univ-annaba.dz", "planned", 10, "Interne ATS", 0, 0),
        ("TCK-108", "AG-B-13", "reseau", "Câble RJ45 mural arraché.", "basse", "mansouri@univ-annaba.dz", "in_progress", 40, "Interne ATS", 0, 0),
        ("TCK-109", "VIS-MIA", "tbi", "Caméra visio non reconnue par le poste.", "moyenne", "doyen@univ-annaba.dz", "declared", 0, "", 0, 0),
        ("TCK-110", "J24", "vp", "Image vidéoprojecteur jaunâtre (nettoyage).", "basse", "mansouri@univ-annaba.dz", "closed", 100, "Interne ATS", 0, 3200),
    ]
    for num, rcode, eq, desc, urg, decl, st, prog, prov, quote, cost in tickets_seed:
        created = t_now - timedelta(days=rng.randint(1, 10))
        tl = [
            {"step": "Déclaration", "at": created.isoformat(), "done": True, "actor": decl},
            {"step": "Planification", "at": (created + timedelta(hours=3)).isoformat() if st in ("planned", "in_progress", "closed") else None, "done": st in ("planned", "in_progress", "closed"), "actor": "benali@univ-annaba.dz" if st != "declared" else ""},
            {"step": "Intervention", "at": (created + timedelta(days=1)).isoformat() if st in ("in_progress", "closed") else None, "done": st in ("in_progress", "closed"), "actor": prov},
            {"step": "Réception", "at": (created + timedelta(days=2)).isoformat() if st == "closed" else None, "done": st == "closed", "actor": "benali@univ-annaba.dz" if st == "closed" else ""},
        ]
        db.add(
            MaintenanceTicket(
                number=num,
                room_code=rcode,
                equipment=eq,
                description=desc,
                urgency=urg,
                declarer=decl,
                status=st,
                progress=prog,
                provider=prov,
                quote_dzd=quote,
                final_cost_dzd=cost,
                r7_mgx_status="accord" if quote > 0 else "none",
                planned_start=(t_now if st in ("planned", "in_progress") else None),
                planned_end=(t_now + timedelta(days=2) if st in ("planned", "in_progress") else None),
                workflow_timeline=tl,
                created_at=created,
                closed_at=(created + timedelta(days=2) if st == "closed" else None),
            )
        )
    db.flush()

    # 5. 150 Conflict-free Reservations on real Sidi Amar rooms & 2026-2027 modules
    avail_rooms = [r for r in rooms_data if r[0] not in maint_rooms]
    room_dept = {r[0]: r[6] for r in rooms_data}
    room_cap = {r[0]: r[7] for r in rooms_data}
    occupied: dict[tuple[str, date], list[tuple[datetime, datetime]]] = {}
    res_count = 0

    def is_free(rcode: str, d: date, s: datetime, e: datetime) -> bool:
        return not any(s < b and a < e for a, b in occupied.get((rcode, d), []))

    def add_booking(
        rcode: str, d: date, h1: int, m1: int, h2: int, m2: int,
        motive: str, group: str, teacher: str, usage: str,
        demandeur: str, status: str = "confirmee", eff: int | None = None, source: str = "UI"
    ) -> bool:
        nonlocal res_count
        if rcode in maint_rooms and status in ("confirmee", "demandee"):
            return False
        s, e = _utc_dt(d, h1, m1), _utc_dt(d, h2, m2)
        if status in ("confirmee", "demandee"):
            if not is_free(rcode, d, s, e):
                return False
            occupied.setdefault((rcode, d), []).append((s, e))
        res_count += 1
        now_ts = datetime.now(timezone.utc)
        tl = [
            {"step": "Demande", "at": (now_ts - timedelta(days=1)).isoformat(), "done": True, "actor": demandeur},
            {"step": "Contrôle & Priorité", "at": (now_ts - timedelta(days=1)).isoformat(), "done": True, "actor": "Système UBMA"},
            {"step": "Décision", "at": now_ts.isoformat() if status != "demandee" else None, "done": status != "demandee", "actor": "benali@univ-annaba.dz" if status != "demandee" else ""},
        ]
        db.add(
            Reservation(
                room_code=rcode,
                starts_at=s,
                ends_at=e,
                motive=motive,
                group_name=group,
                teacher=teacher,
                usage=usage,
                effectif=eff or min(room_cap[rcode], rng.randint(15, 40)),
                required_equipment=[],
                demandeur=demandeur,
                department=room_dept[rcode],
                status=status,
                source=source,
                qr_token=f"UBMA-{secrets.token_hex(6).upper()}",
                workflow_timeline=tl,
            )
        )
        return True

    # Seed realistic Sun-Thu weekly schedule items for Student (A1), Teacher (A2), Staff (A3), Dept (N1), Lab (N4)
    week_days = [TODAY + timedelta(days=i) for i in range(7) if (TODAY + timedelta(days=i)).weekday() != 4]
    d0 = week_days[0]
    d1 = week_days[1] if len(week_days) > 1 else TODAY + timedelta(days=1)
    d2 = week_days[2] if len(week_days) > 2 else TODAY + timedelta(days=2)
    d3 = week_days[3] if len(week_days) > 3 else TODAY + timedelta(days=3)

    add_booking("AMPHI-01", d0, 8, 0, 9, 30, "Systèmes temps réels", "L3 Info", "Khadir Mohamed Tarek", "cours_regulier", "mansouri@univ-annaba.dz", eff=180, source="R2")
    add_booking("INFO-01", d0, 9, 30, 11, 0, "TP Bases de données", "L2 Info A", "Dr. F. Mansouri", "cours_regulier", "mansouri@univ-annaba.dz", eff=28, source="R2")
    add_booking("ELN-43", d1, 8, 0, 9, 30, "Capteurs et Instrumentation", "M1 INST", "Zermi Narima", "cours_regulier", "deptinfo@univ-annaba.dz", eff=38, source="R2")
    add_booking("INFO-02", d1, 13, 0, 14, 30, "Groupe de révision Algorithmes", "L2 Info", "Y. Meziane", "usage_libre", "etudiant@univ-annaba.dz", eff=18, source="UI")
    add_booking("J24", d2, 14, 30, 16, 0, "Réunion club robotique", "Club", "Y. Meziane", "reunion", "etudiant@univ-annaba.dz", "confirmee", eff=22)
    add_booking("AG-B-13", d2, 11, 0, 12, 30, "Charpente Métallique", "L3 GC", "Merzoud Mouloud", "cours_regulier", "mansouri@univ-annaba.dz", eff=42, source="R2")
    add_booking("LABO-LRI", d3, 9, 30, 11, 0, "Séminaire IA & Vision", "Labo LRI", "Hariri Walid", "evenement", "labo@univ-annaba.dz", "confirmee", eff=20, source="R6")
    add_booking("VIS-MIA", d3, 13, 0, 14, 30, "Soutenance PFE Vision Artificielle", "M2 IA", "Hariri Walid", "evenement", "mansouri@univ-annaba.dz", "demandee", eff=20, source="R6")

    compiled_path = Path(__file__).resolve().parent / "ubma_timetables_compiled.json"
    if compiled_path.exists():
        compiled = json.loads(compiled_path.read_text(encoding="utf-8"))
        # Project real UBMA weekly timetable onto upcoming 2 weeks (Sun-Thu + Sat)
        day_dates: dict[int, list[date]] = {}
        for off in range(14):
            dt_d = TODAY + timedelta(days=off)
            day_dates.setdefault(dt_d.weekday(), []).append(dt_d)
        for item in compiled.get("entries", []):
            rc = item["room_code"]
            if rc not in room_cap or rc in maint_rooms:
                continue
            try:
                h1, m1 = map(int, item["start"].split(":"))
                h2, m2 = map(int, item["end"].split(":"))
            except Exception:
                continue
            if (h2, m2) <= (h1, m1):
                continue
            for dt_d in day_dates.get(item["day"], []):
                add_booking(
                    rc, dt_d, h1, m1, h2, m2,
                    item["motive"][:180], item.get("program", "")[:110],
                    item.get("teacher", "") or "UBMA Faculty",
                    "cours_regulier", "deptinfo@univ-annaba.dz",
                    "confirmee", eff=min(room_cap[rc], 38), source="R2",
                )

    guard = 0
    while res_count < 150 and guard < 4000:
        guard += 1
        d = TODAY + timedelta(days=rng.randint(0, 13))
        if d.weekday() == 4:
            continue
        r = rng.choice(avail_rooms)
        h1, m1, h2, m2 = rng.choice(TIME_SLOTS_2026)
        title, usage, _ = rng.choice(REAL_MODULES)
        teacher = rng.choice(VERIFIED_TEACHERS)
        src = "R2" if usage == "cours_regulier" else "R6" if usage == "evenement" else "UI"
        dem = "deptinfo@univ-annaba.dz" if usage == "cours_regulier" else "mansouri@univ-annaba.dz"
        add_booking(r[0], d, h1, m1, h2, m2, title, "Groupe A", teacher, usage, dem, "confirmee", source=src)

    db.add_all(
        [
            LostItem(
                kind="found",
                room_code="ELN-43",
                category="electronics",
                item_name="Casio fx-991EX Scientific Calculator",
                description="Left on the second-row desk after morning tutorial.",
                occurred_at=_utc_dt(d1, 9, 35),
                reporter_login="mansouri@univ-annaba.dz",
                reporter_name="Dr. F. Mansouri (Enseignant)",
                matched_session="ELN-43 · 08:00–09:30",
                status="open",
            ),
            LostItem(
                kind="found",
                room_code="INFO-02",
                category="electronics",
                item_name="Blue SanDisk 32GB USB Flash Drive",
                description="Found plugged into workstation #12.",
                occurred_at=_utc_dt(d1, 14, 35),
                reporter_login="etudiant@univ-annaba.dz",
                reporter_name="Y. Meziane (Étudiant L2)",
                matched_session="INFO-02 · 13:00–14:30",
                status="open",
            ),
            LostItem(
                kind="lost",
                room_code="AMPHI-01",
                category="id_card",
                item_name="UBMA Student Card (L3 Info)",
                description="Dropped near the front exit after Systems lecture.",
                occurred_at=_utc_dt(d0, 9, 40),
                reporter_login="etudiant@univ-annaba.dz",
                reporter_name="Y. Meziane (Étudiant L2)",
                matched_session="AMPHI-01 · 08:00–09:30",
                status="open",
            ),
        ]
    )

    # Upcoming Exams & Defenses (Exam & Defense Planner)
    exam_day = TODAY + timedelta(days=1)
    for rcode, hh1, mm1, hh2, mm2, title, grp, profs, dem, st, eff in [
        ("AMPHI-01", 17, 30, 19, 0, "Examen Final : Systèmes Temps Réels", "L3 Informatique", "Khadir Mohamed Tarek · Badache Sihem", "deptinfo@univ-annaba.dz", "confirmee", 110),
        ("ELN-43", 17, 30, 19, 0, "Contrôle Continu : Capteurs & Instrumentation", "M1 Instrumentation", "Zermi Narima · Doghmane N.", "mansouri@univ-annaba.dz", "confirmee", 22),
        ("AUDIT-03", 17, 30, 19, 30, "Soutenance Master : Réseaux & Sécurité", "M2 Réseaux", "Ghoualmi Nacira · Tolba Cherif", "mansouri@univ-annaba.dz", "demandee", 45),
    ]:
        s_dt = _utc_dt(exam_day, hh1, mm1)
        e_dt = _utc_dt(exam_day, hh2, mm2)
        clash = db.execute(
            select(Reservation).where(
                Reservation.room_code == rcode,
                Reservation.status.in_(("confirmee", "demandee")),
                Reservation.starts_at < e_dt,
                Reservation.ends_at > s_dt,
            )
        ).scalars().first()
        if not clash:
            db.add(
                Reservation(
                    room_code=rcode,
                    starts_at=s_dt,
                    ends_at=e_dt,
                    motive=title,
                    group_name=grp,
                    teacher=profs,
                    usage="examen",
                    effectif=eff,
                    required_equipment=[],
                    demandeur=dem,
                    department="Faculté de Technologie",
                    status=st,
                    source="UI",
                    qr_token=f"UBMA-{secrets.token_hex(6).upper()}",
                    workflow_timeline=[
                        {"step": "Demande", "at": t_now.isoformat(), "done": True, "actor": dem},
                        {"step": "Contrôle & Priorité", "at": t_now.isoformat(), "done": True, "actor": "Système UBMA"},
                        {"step": "Décision", "at": t_now.isoformat() if st == "confirmee" else None, "done": st == "confirmee", "actor": "benali@univ-annaba.dz" if st == "confirmee" else ""},
                    ],
                )
            )
    db.flush()

    # 5b. Seed ALL 25 University-Wide Exam Cohorts across all 24 UBMA Sidi Amar Departments
    from app.api.routes_exams import solve_university_cohorts
    from app.seed.ubma_master import ALL_SIDI_AMAR_EXAM_COHORTS
    next_sun = TODAY + timedelta(days=((6 - TODAY.weekday()) % 7) + 21)

    cohorts_seed = []
    for fac, dept, lvl, sec, count, merged, mod_tuples in ALL_SIDI_AMAR_EXAM_COHORTS:
        c = ExamProposal(
            faculty=fac,
            department=dept,
            level=lvl,
            section_label=sec,
            student_count=count,
            two_sections_merged=merged,
            week1_start=next_sun.isoformat(),
            delegate_login="etudiant@univ-annaba.dz",
            delegate_note=f"Order agreed by {dept} {lvl} student delegates.",
            teacher_override_by="Dept. Committee",
            status="published",
            modules=[
                {"name": mname, "mode": mmode, "teacher": mprof, "order": idx + 1}
                for idx, (mname, mmode, mprof) in enumerate(mod_tuples)
            ],
        )
        db.add(c)
        cohorts_seed.append(c)

    db.flush()
    solved_seed = solve_university_cohorts(db, cohorts_seed, next_sun.isoformat())
    for c in cohorts_seed:
        c.generated_schedule = solved_seed[c.id]
        for slot in c.generated_schedule:
            if slot["mode"] == "online_remote":
                continue
            s_dt = datetime.fromisoformat(slot["starts_at"])
            e_dt = datetime.fromisoformat(slot["ends_at"])
            for rcode in slot["rooms"]:
                db.add(
                    Reservation(
                        room_code=rcode,
                        starts_at=s_dt,
                        ends_at=e_dt,
                        motive=slot["module"],
                        group_name=f"{c.department} · {c.level} ({c.section_label})",
                        teacher=slot["teacher"],
                        usage="examen",
                        effectif=max(1, c.student_count // len(slot["rooms"])),
                        required_equipment=[],
                        demandeur="deptinfo@univ-annaba.dz",
                        department=c.department,
                        status="confirmee",
                        source="R2",
                        qr_token=f"UBMA-{secrets.token_hex(6).upper()}",
                        workflow_timeline=[{"step": "Planification", "at": t_now.isoformat(), "done": True, "actor": "Rectorat / Dept"}],
                    )
                )
    db.flush()

    # 5c. Seed Keys & Gear Custody Desk
    db.add_all(
        [
            GearCustody(
                room_code="ELN-43",
                item_type="room_key",
                item_label="Room Key — ELN-43",
                holder_name="Zermi Narima",
                holder_login="mansouri@univ-annaba.dz",
                issued_by="Mme L. Benali (Personnel ATS)",
                checked_out_at=t_now - timedelta(minutes=45),
                due_back_at=t_now + timedelta(minutes=75),
                status="checked_out",
                notes="",
            ),
            GearCustody(
                room_code="AMPHI-01",
                item_type="mic_kit",
                item_label="Wireless Microphone Kit — AMPHI-01",
                holder_name="Khadir Mohamed Tarek",
                holder_login="deptinfo@univ-annaba.dz",
                issued_by="Mme L. Benali (Personnel ATS)",
                checked_out_at=t_now - timedelta(hours=1),
                due_back_at=t_now + timedelta(hours=1),
                status="checked_out",
                notes="",
            ),
            GearCustody(
                room_code="INFO-02",
                item_type="projector",
                item_label="Portable Epson Data-Show #2",
                holder_name="Dr. F. Mansouri (Enseignant)",
                holder_login="mansouri@univ-annaba.dz",
                issued_by="Mme L. Benali (Personnel ATS)",
                checked_out_at=t_now - timedelta(hours=4),
                due_back_at=t_now - timedelta(minutes=50),
                status="checked_out",
                notes="",
            ),
            GearCustody(
                room_code="H12",
                item_type="room_key",
                item_label="Room Key — H12",
                holder_name="Merzoud Mouloud",
                holder_login="mansouri@univ-annaba.dz",
                issued_by="Mme L. Benali (Personnel ATS)",
                checked_out_at=t_now - timedelta(hours=6),
                due_back_at=t_now - timedelta(hours=4),
                returned_at=t_now - timedelta(hours=4, minutes=5),
                status="returned",
                notes="",
            ),
        ]
    )
    db.flush()

    # 5d. Seed Guard Sweep & After-Hours Clearances
    today_str = TODAY.isoformat()
    db.add_all(
        [
            AfterHoursPass(
                room_code="LABO-LRI",
                holder_name="Khadir Mohamed Tarek & PhD Team",
                reason="AI cluster training run & thesis prep",
                pass_date=today_str,
                valid_until="21:00",
                status="active",
                issued_by="Mme L. Benali (Personnel ATS)",
            ),
            AfterHoursPass(
                room_code="AMPHI-01",
                holder_name="OSCA Student Club",
                reason="Stage & projector check for tomorrow's workshop",
                pass_date=today_str,
                valid_until="19:30",
                status="active",
                issued_by="Chef Département Info",
            ),
            GuardSweepLog(
                sweep_date=today_str,
                mode="morning",
                room_code="AMPHI-01",
                building_code="AMPHI",
                swept_by="Mme L. Benali (Personnel ATS)",
                swept_at=t_now - timedelta(hours=4),
            ),
            GuardSweepLog(
                sweep_date=today_str,
                mode="morning",
                room_code="ELN-43",
                building_code="BLOC-ELN",
                swept_by="Mme L. Benali (Personnel ATS)",
                swept_at=t_now - timedelta(hours=4),
            ),
        ]
    )
    db.flush()

    # 5e. Seed Research & Lab Benches across all 8 verified UBMA Sidi Amar Labs
    existing_room_codes = set(db.scalars(select(Room.code)))
    def _pick_lab_room(preferred: str, fallback: str = "LAB-01") -> str:
        if preferred in existing_room_codes:
            return preferred
        if fallback in existing_room_codes:
            return fallback
        return next((c for c in sorted(existing_room_codes) if "LAB" in c), sorted(existing_room_codes)[0])

    benches_seed = [
        LabBench(lab_code="LRI", lab_name="Laboratoire de recherche en informatique", room_code=_pick_lab_room("LABO-LRI", "INFO-01"), bench_name="GPU Cluster Node #1", equipment_spec="Dual A100 · CUDA 12 · Linux", requires_safety_cert=False, cooldown_min=15, status="ready", last_calibrated_at=t_now - timedelta(days=4)),
        LabBench(lab_code="LRI", lab_name="Laboratoire de recherche en informatique", room_code=_pick_lab_room("LABO-LRI", "INFO-01"), bench_name="GPU Cluster Node #2", equipment_spec="RTX 4090 Dual · Vision Stack", requires_safety_cert=False, cooldown_min=15, status="ready", last_calibrated_at=t_now - timedelta(days=4)),
        LabBench(lab_code="LABGED", lab_name="Laboratoire traitement du document", room_code=_pick_lab_room("LABO-LABGED", "INFO-02"), bench_name="OCR & Scanner Workstation", equipment_spec="High-DPI Archival Scanner + GPU", requires_safety_cert=False, cooldown_min=15, status="ready", last_calibrated_at=t_now - timedelta(days=7)),
        LabBench(lab_code="LASE", lab_name="Laboratoire des systèmes embarqués", room_code=_pick_lab_room("LABO-LASE", "ELN-01"), bench_name="FPGA & RTOS Testbed #1", equipment_spec="Xilinx Zynq + Logic Analyzer", requires_safety_cert=True, cooldown_min=30, status="ready", last_calibrated_at=t_now - timedelta(days=2)),
        LabBench(lab_code="LISCO", lab_name="Laboratoire ingénierie systèmes complexes", room_code=_pick_lab_room("LABO-LISCO", "INFO-03"), bench_name="Control Simulation Rig", equipment_spec="dSPACE Real-Time Target", requires_safety_cert=False, cooldown_min=30, status="ready", last_calibrated_at=t_now - timedelta(days=10)),
        LabBench(lab_code="LRS", lab_name="Laboratoire réseaux et systèmes", room_code=_pick_lab_room("LABO-LRS", "INFO-02"), bench_name="SDN & 5G Rack Bench", equipment_spec="Cisco Core + USRP SDR Node", requires_safety_cert=False, cooldown_min=30, status="ready", last_calibrated_at=t_now - timedelta(days=5)),
        LabBench(lab_code="LR3MI", lab_name="Laboratoire Mécanique des Matériaux", room_code=_pick_lab_room("LAB-04", "G-04"), bench_name="Universal Tensile Tester 100kN", equipment_spec="Hydraulic Load Cell + Strain Gauge", requires_safety_cert=True, cooldown_min=60, status="ready", last_calibrated_at=t_now - timedelta(days=30)),
        LabBench(lab_code="EcoSTAq", lab_name="Laboratoire Écologie Terrestre & Aquatique", room_code=_pick_lab_room("LABO-HISTO", "LAB-02"), bench_name="UV-Vis Spectrophotometer", equipment_spec="190–1100 nm Water Sample Analyzer", requires_safety_cert=True, cooldown_min=45, status="ready", last_calibrated_at=t_now - timedelta(days=3)),
        LabBench(lab_code="LASA", lab_name="Laboratoire Automatique et Signaux Annaba", room_code=_pick_lab_room("LABO-API", "LAB-03"), bench_name="High-Freq Signal Bench #1", equipment_spec="Agilent 500MHz Scope + Function Gen", requires_safety_cert=True, cooldown_min=30, status="ready", last_calibrated_at=t_now - timedelta(days=6)),
    ]
    db.add_all(benches_seed)
    db.flush()

    db.add(
        BenchBooking(
            bench_id=benches_seed[0].id,
            researcher_login="labo@univ-annaba.dz",
            researcher_name="Dr. K. Amrani (Dir. Labo IA)",
            purpose="Training document segmentation model",
            starts_at=t_now - timedelta(minutes=30),
            ends_at=t_now + timedelta(minutes=90),
            safety_attested=True,
            status="active",
        )
    )
    db.flush()

    # 5f. Seed Specialized Facility Patrimony (Restaurant, Library, Sports)
    db.add_all(
        [
            # Restaurant Universitaire Sidi Amar
            FacilityAsset(facility_kind="restaurant", zone_name="Main Student Dining Hall", asset_name="6-Seat Stainless Dining Tables & Benches", category="Furniture", quantity=110, condition="good", estimated_value_dzd=4950000),
            FacilityAsset(facility_kind="restaurant", zone_name="Hot Kitchen & Prep Line", asset_name="Industrial 6-Burner Gas Cooking Ranges", category="Equipment", quantity=6, condition="good", estimated_value_dzd=3600000),
            FacilityAsset(facility_kind="restaurant", zone_name="Hot Kitchen & Prep Line", asset_name="Double-Deck Steam Convection Ovens", category="Equipment", quantity=4, condition="fair", estimated_value_dzd=4200000),
            FacilityAsset(facility_kind="restaurant", zone_name="Cold Storage & Dry Pantry", asset_name="Walk-In Cold Chambers (-18°C / +4°C)", category="Infrastructure", quantity=3, condition="good", estimated_value_dzd=7800000),
            FacilityAsset(facility_kind="restaurant", zone_name="Dishwashing & Hygiene Block", asset_name="Tunnel Conveyor Dishwashing Line", category="Equipment", quantity=2, condition="faulty", estimated_value_dzd=2900000, notes="Heating element under inspection"),
            FacilityAsset(facility_kind="restaurant", zone_name="Main Student Dining Hall", asset_name="Gas Solenoid Cutoffs & CO₂ Suppression", category="Safety", quantity=8, condition="good", estimated_value_dzd=1150000),

            # Central Library (19 Mai)
            FacilityAsset(facility_kind="library", zone_name="Grand Reading Hall", asset_name="Solid Oak 6-Person Study Tables", category="Furniture", quantity=55, condition="good", estimated_value_dzd=3850000),
            FacilityAsset(facility_kind="library", zone_name="Book Stacks & Archives Vault", asset_name="Double-Sided Steel Archival Shelving Bays", category="Furniture", quantity=180, condition="good", estimated_value_dzd=8100000),
            FacilityAsset(facility_kind="library", zone_name="Grand Reading Hall", asset_name="RFID Anti-Theft Exit Security Gates", category="Safety", quantity=2, condition="good", estimated_value_dzd=1950000),
            FacilityAsset(facility_kind="library", zone_name="Book Stacks & Archives Vault", asset_name="Industrial Archive Dehumidifiers", category="Infrastructure", quantity=4, condition="fair", estimated_value_dzd=1400000),
            FacilityAsset(facility_kind="library", zone_name="Digital Catalog & Visio Room", asset_name="OPAC Catalog Terminals & A3 Book Scanners", category="Equipment", quantity=18, condition="good", estimated_value_dzd=3200000),
            FacilityAsset(facility_kind="library", zone_name="Postgraduate & Thesis Hall", asset_name="Acoustic Ceiling Baffles & LED Panels", category="Infrastructure", quantity=48, condition="good", estimated_value_dzd=1650000),

            # Sports Complex & Ball Courts
            FacilityAsset(facility_kind="sports", zone_name="Omnisports Main Arena", asset_name="Shock-Absorbent Hardwood Parquet Floor (1,850 m²)", category="Infrastructure", quantity=1, condition="fair", estimated_value_dzd=14500000, notes="Resealing scheduled for south baseline"),
            FacilityAsset(facility_kind="sports", zone_name="Omnisports Main Arena", asset_name="Hydraulic Tempered-Glass Basketball Hoops", category="Equipment", quantity=2, condition="good", estimated_value_dzd=2400000),
            FacilityAsset(facility_kind="sports", zone_name="Omnisports Main Arena", asset_name="Electronic LED Scoreboard & 24s Shot Clocks", category="Equipment", quantity=1, condition="good", estimated_value_dzd=1850000),
            FacilityAsset(facility_kind="sports", zone_name="Outdoor Turf Pitch", asset_name="20m LED Stadium Floodlight Masts", category="Infrastructure", quantity=6, condition="good", estimated_value_dzd=5400000),
            FacilityAsset(facility_kind="sports", zone_name="Omnisports Main Arena", asset_name="Telescopic Spectator Bleachers (800 seats)", category="Furniture", quantity=4, condition="good", estimated_value_dzd=6200000),
            FacilityAsset(facility_kind="sports", zone_name="Athletes' Lockers & Showers", asset_name="Solar Hot-Water Boilers & Locker Banks", category="Infrastructure", quantity=3, condition="faulty", estimated_value_dzd=2100000, notes="Circulation pump valve pending replacement"),
        ]
    )
    db.flush()

    # 6. Preventive Contracts
    db.add_all(
        [
            PreventiveContract(
                provider="SARL CLIM-ANNABA",
                subject="Entretien climatiseurs Blocs ELN, H & J",
                frequency_days=90,
                covered_rooms=["ELN-43", "H12", "J24", "LAB-08"],
                last_check_at=t_now - timedelta(days=85),
                next_due_at=t_now + timedelta(days=5),
            ),
            PreventiveContract(
                provider="OPTI-PROJECTION DZ",
                subject="Contrôle vidéoprojecteurs & TBI Amphithéâtres",
                frequency_days=120,
                covered_rooms=["AMPHI-01", "AMPHI-02", "AUDIT-03", "VIS-MIA"],
                last_check_at=t_now - timedelta(days=40),
                next_due_at=t_now + timedelta(days=80),
            ),
            PreventiveContract(
                provider="SECURI-CAMPUS",
                subject="Vérification extincteurs & accès PMR Sidi Amar",
                frequency_days=180,
                covered_rooms=["AMPHI-01", "INFO-01", "AG-B-13", "SPORT-SA-01"],
                last_check_at=t_now - timedelta(days=185),
                next_due_at=t_now - timedelta(days=5),
            ),
        ]
    )

    db.add(
        AuditEntry(
            actor="rectorat@univ-annaba.dz",
            actor_role="N3",
            action="seed.init",
            entity="system",
            entity_id="UBMA",
            detail=f"Référentiel Sidi Amar initialisé : {len(rooms_data)} salles vérifiées, 150 réservations, 10 tickets",
        )
    )
    db.commit()

    return {
        "units": db.scalar(select(func.count()).select_from(BuildingUnit)),
        "rooms": db.scalar(select(func.count()).select_from(Room)),
        "reservations": db.scalar(select(func.count()).select_from(Reservation)),
        "tickets": db.scalar(select(func.count()).select_from(MaintenanceTicket)),
        "users": db.scalar(select(func.count()).select_from(DemoUser)),
    }
