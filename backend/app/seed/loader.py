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
