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
    RoomEquipmentState,
    StoredAsset,
    BlockUtilityOutage,
    CampusCamera,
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
    UNIFIED_CURRICULUM,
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
    Role.W1: "Signale et traite les pannes terrain, utilités blocs et caméras",
    Role.FLIB: "Gère le patrimoine, salles de lecture et équipements de la Bibliothèque",
    Role.FSPO: "Gère le complexe sportif, stade, terrains et équipements sportifs",
    Role.FRES: "Gère les espaces et équipements du Restaurant Universitaire",
    Role.SUP: "Super compte démo : accès complet à toutes les pages, actions et Demo Lab",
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
    RoomEquipmentState,
    StoredAsset,
    BlockUtilityOutage,
    CampusCamera,
    AfterHoursPass,
    GearCustody,
    BenchBooking,
    GuardSweepLog,
    LabBench,
    LostItem,
    ):
        db.execute(model.__table__.delete())
    db.flush()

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

        # Strict mutual exclusivity: A room has EITHER Whiteboard OR Chalkboard, NEVER both
        is_whiteboard = (
            typ in ("tp", "labo", "reunion", "visio")
            or bld in ("BLOC-ELN", "BLOC-GP")
            or code.startswith(("AUDIT-", "INFO-", "TP-", "GP-MIC-", "LAB-", "LABO-"))
        )
        has_whiteboard = bool(is_whiteboard)
        has_chalkboard = not has_whiteboard

        has_vp = (
            typ in ("amphi", "visio", "reunion")
            or bld in ("BLOC-ELN", "BLOC-GP")
            or code.startswith(("INFO-", "TP-MI-", "GP-MIC-", "LABO-L", "ARCH-S", "AG-B-1", "H1", "J1", "J2", "LAB-01", "LAB-02", "LAB-03", "LAB-04"))
        )

        # Installed software stacks on CS TP / Engineering / Research labs (NetLab touch)
        if code.startswith(("INFO-", "TP-MI-")):
            sw_tags = "GCC / C, Python AI, Linux Dual-Boot, PostgreSQL"
        elif code.startswith(("LABO-LRI", "LABO-LABGED", "LABO-LRS", "LABO-LISCO")):
            sw_tags = "Python AI / PyTorch, CUDA, Cisco Packet Tracer, Linux"
        elif code.startswith(("LABO-LASE", "LAB-01", "LAB-02", "LAB-03", "LAB-04")) or bld == "BLOC-ELN":
            sw_tags = "MATLAB / Simulink, VHDL / Vivado, Proteus, Arduino"
        elif code.startswith(("GP-MIC-", "ARCH-S", "LABO-GC", "LABO-MDS", "LABO-MDC")):
            sw_tags = "AutoCAD, MATLAB, RDM6 / Structural"
        elif typ in ("tp", "labo"):
            sw_tags = "Linux Workstation, MATLAB, Office Suite"
        else:
            sw_tags = ""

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
                equip_vp=has_vp,
                equip_whiteboard=has_whiteboard,
                equip_chalkboard=has_chalkboard,
                equip_tbi=bool(eq[1]),
                equip_clim=bool(eq[2]),
                equip_pmr=bool(eq[3]),
                equip_reseau=bool(eq[4]),
                equip_securite=True,
                software_tags=sw_tags,
                department=dept,
                manager=rng.choice(mgrs),
                status="maintenance" if code in maint_rooms else "disponible",
                surface_m2=int(cap_nom * (1.4 if typ == "amphi" else 1.25)),
                built_year=rng.choice([2001, 2005, 2008, 2012, 2016]),
            )
        )
    db.flush()

    # 3. Priority rules & Rich Institutional Accounts (7 core + Worker + Library/Sports/Resto + Majors)
    for utype, label, rank, auto in PRIORITY_DEFAULTS:
        db.add(PriorityRule(usage_type=utype, label=label, rank=rank, auto_confirm=auto))

    pw_hash = hash_password("sunset-demo")
    n3_recovery = [sha256_hex(f"SUNSET-R13-{i:04d}") for i in range(1, 9)]

    rich_profiles = [
        ("A1", "etudiant@univ-annaba.dz", "Y. Meziane (Étudiant L2)", "Informatique",
         "202436019842", "Étudiant L2 Licence Informatique · Section A · G02", "+213 551 24 88 10",
         "Pôle Sidi Amar · Bloc B / INFO", "Étudiant en 2e année Licence Informatique, délégué du Groupe 02.",
         ["Algorithmique & Structures 3", "Bases de Données", "Théorie des Graphes", "Systèmes d'Information", "Logique Mathématique"]),
        ("A2", "mansouri@univ-annaba.dz", "Dr. F. Mansouri (Enseignant)", "Informatique",
         "ENS-UBMA-0412", "Maître de Conférences A (MCA) · Génie Logiciel & BDD", "+213 38 45 21 10",
         "Bloc ELN · Bureau 14", "Enseignant-chercheur au département d'Informatique, responsable de module BDD et TP Systèmes.",
         ["TP Bases de Données", "Génie Logiciel Avancé", "Administration Bases de Données"]),
        ("A3", "benali@univ-annaba.dz", "Mme L. Benali (Personnel ATS)", "Faculté de Technologie",
         "ATS-UBMA-0188", "Ingénieur d'État · Gestionnaire Patrimoine & Salles", "+213 38 45 20 04",
         "Administration FT · Bureau R02", "Responsable de la planification des salles, validation des réservations et suivi maintenance FT.",
         ["Gestion Patrimoine", "Arbitrage Salles", "Suivi Maintenance"]),
        ("N1", "deptinfo@univ-annaba.dz", "Chef Département Info", "Informatique",
         "CHEF-INFO-009", "Chef de Département Informatique · Faculté de Technologie", "+213 38 45 22 00",
         "Département Informatique · Bureau 01", "Coordination pédagogique L1–M2 Informatique, validation des emplois du temps et examens.",
         ["Emplois du temps L1–M2", "Soutenances Master", "Allocation Labos INFO"]),
        ("N2", "doyen@univ-annaba.dz", "Doyen Faculté de Technologie", "Faculté de Technologie",
         "DOYEN-FT-002", "Doyen de la Faculté de Technologie · UBMA", "+213 38 45 19 00",
         "Décanat FT · Pôle Sidi Amar", "Arbitrage inter-départements (11 départements) et pilotage des infrastructures technologiques.",
         ["Arbitrage Inter-Départements", "Planification Amphithéâtres"]),
        ("N3", "rectorat@univ-annaba.dz", "Rectorat — Patrimoine Central", "Rectorat UBMA",
         "RECT-UBMA-001", "Vice-Recteur Chargé du Développement & Prospective", "+213 38 45 10 00",
         "Tour Rectorat · 5e Étage", "Gouvernance globale du patrimoine UBMA Sidi Amar, règles de priorité et audits annuels.",
         ["Registre Central UBMA", "Audit & Rapports Annuels", "Règles de Priorité"]),
        ("N4", "labo@univ-annaba.dz", "Dr. K. Amrani (Dir. Labo LRI)", "Informatique",
         "LAB-LRI-021", "Directeur du Laboratoire LRI (IA & Vision)", "+213 38 45 24 30",
         "Pavillon Labos Recherche · LABO-LRI", "Pilotage des bancs de calcul GPU, clusters IA et séminaires doctoraux.",
         ["GPU Cluster Node", "Séminaires LRI", "Vision Artificielle"]),
        ("W1", "worker@univ-annaba.dz", "K. Benaissa (Agent Maintenance)", "Service Technique Sidi Amar",
         "TEC-UBMA-0304", "Technicien Supérieur Électrotechnique & CVC", "+213 661 82 40 19",
         "Atelier Technique Central · Pôle Sidi Amar", "Intervention terrain : climatisation, plomberie/eau, électricité, vidéoprojecteurs et caméras.",
         ["Maintenance CVC & Eau", "Dépannage VP / Réseau", "Inspection Caméras"]),
        ("FLIB", "bib@univ-annaba.dz", "S. Boumediene (Dir. Bibliothèque)", "Bibliothèque Centrale Sidi Amar",
         "BIB-UBMA-0045", "Conservateur en Chef · Bibliothèque Centrale 19 Mai", "+213 38 45 31 12",
         "Bibliothèque 19 Mai · Bureau Direction", "Gestion des salles de lecture, archives, portiques RFID et équipements numériques.",
         ["Grandes Salles de Lecture", "Salle Visio BU", "Archives & Rayonnages"]),
        ("FSPO", "stade@univ-annaba.dz", "R. Ziani (Dir. Complexe Sportif)", "Activités Sportives Sidi Amar",
         "SPO-UBMA-0061", "Chef de Service Sport & Infrastructures", "+213 38 45 34 08",
         "Salle Omnisports Sidi Amar · Bureau 02", "Supervision du stade, piste d'athlétisme, terrains extérieurs, tribunes et tournois.",
         ["Salle Omnisports", "Stade & Piste", "Terrains Extérieurs"]),
        ("FRES", "resto@univ-annaba.dz", "N. Khelifi (Dir. Restaurant Univ.)", "Services Centraux",
         "RES-UBMA-0077", "Gestionnaire Restaurant Universitaire Sidi Amar", "+213 38 45 36 15",
         "Restaurant Universitaire · Administration", "Gestion des réfectoires (850 places), chambres froides, cuisines et sécurité incendie.",
         ["Salles de Restauration", "Chaîne Chaude & Froid", "Hygiène & Sécurité"]),
        ("SUP", "super@univ-annaba.dz", "Super Admin (Demo All-Access)", "UBMA Sidi Amar · Central",
         "DEMO-SUP-000", "Super Administrateur Démo · Accès Total", "+213 38 45 00 00",
         "Campus Sidi Amar · Poste Central", "Compte Super Démo possédant tous les accès : gestion, arbitrage, maintenance, sécurité, utilités, et Demo Lab.",
         ["Toutes les facultés", "Demo Lab", "Validation & Arbitrage", "Sécurité & Caméras", "Patrimoine Oublié"]),
    ]

    for role_code, login, name, dept, mat, title, phone, office, bio, mods in rich_profiles:
        is_n3 = role_code == "N3"
        db.add(
            DemoUser(
                role=role_code,
                name=name,
                login=login,
                department=dept,
                powers=ROLE_POWERS.get(Role(role_code), "Gestion spécifique d'espace ou intervention technique"),
                matricule=mat,
                title=title,
                phone=phone,
                office=office,
                bio=bio,
                specialty_modules=mods,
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

    # 5. Proportional University Emplois du Temps across ALL Famous Majors x Years (L1..M2) & ALL 19 Buildings
    avail_rooms = [r for r in rooms_data if r[0] not in maint_rooms]
    room_dept = {r[0]: r[6] for r in rooms_data}
    room_cap = {r[0]: r[7] for r in rooms_data}
    room_type = {r[0]: r[1] for r in rooms_data}
    room_bld = {r[0]: r[2] for r in rooms_data}
    occupied: dict[tuple[str, date], list[tuple[datetime, datetime]]] = {}
    cohort_busy: dict[tuple[str, date], list[tuple[datetime, datetime]]] = {}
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
        # Leave ELN-43 free on Sun 09:30-12:30 for live demo & AI slot tests
        if rcode == "ELN-43" and d.weekday() == 6 and h1 in (9, 11):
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
                motive=motive[:190],
                group_name=group[:115],
                teacher=teacher[:115],
                usage=usage,
                effectif=eff or min(room_cap[rcode], rng.randint(20, 42)),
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

    # Two full Algerian teaching weeks (Sun-Thu) starting from current week's Sunday
    cur_sun = TODAY - timedelta(days=(TODAY.weekday() + 1) % 7)
    teaching_week_0 = [cur_sun + timedelta(days=i) for i in range(5)]  # Sun..Thu
    teaching_week_1 = [cur_sun + timedelta(days=7 + i) for i in range(5)]  # Next Sun..Thu
    d0, d1, d2, d3, d4 = teaching_week_0

    # Key showcase items for Demo Roles (A1, A2, A3, N1, N4)
    add_booking("AMPHI-01", d0, 8, 0, 9, 30, "CM · Systèmes Temps Réels", "Informatique · L3", "Khadir Mohamed Tarek", "cours_regulier", "mansouri@univ-annaba.dz", eff=180, source="R2")
    add_booking("INFO-01", d0, 9, 30, 11, 0, "TP · Bases de Données", "Informatique · L2", "Dr. F. Mansouri", "cours_regulier", "mansouri@univ-annaba.dz", eff=28, source="R2")
    add_booking("ELN-43", d1, 8, 0, 9, 30, "TD · Capteurs & Instrumentation", "Électronique · M1 Instrumentation", "Dr. N. Zermi", "cours_regulier", "mansouri@univ-annaba.dz", eff=38, source="R2")
    add_booking("INFO-02", d1, 13, 0, 14, 30, "Groupe de révision Algorithmique", "Informatique · L2", "Y. Meziane", "usage_libre", "etudiant@univ-annaba.dz", eff=18, source="UI")
    add_booking("J24", d2, 14, 30, 16, 0, "Réunion club robotique OSCA", "Club Robotique", "Y. Meziane", "reunion", "etudiant@univ-annaba.dz", "confirmee", eff=22)
    add_booking("AG-B-13", d2, 11, 0, 12, 30, "TD · Charpente Métallique", "Génie Civil · L3", "Merzoud Mouloud", "cours_regulier", "deptinfo@univ-annaba.dz", eff=42, source="R2")
    add_booking("LABO-LRI", d3, 9, 30, 11, 0, "Séminaire IA & Vision Artificielle", "Labo LRI", "Dr. K. Amrani", "evenement", "labo@univ-annaba.dz", "confirmee", eff=20, source="R6")
    add_booking("VIS-MIA", d3, 13, 0, 14, 30, "Soutenance PFE Vision Artificielle", "Informatique · M2", "Hariri Walid", "evenement", "mansouri@univ-annaba.dz", "demandee", eff=20, source="R6")

    # Allocate realistic conflict-free weekly schedules for EVERY Major x Year x Section x Groups
    PREFERRED_SLOTS = [
        (9, 30, 11, 0),
        (11, 0, 12, 30),
        (13, 0, 14, 30),
        (14, 30, 16, 0),
        (8, 0, 9, 30),
        (16, 0, 17, 30),
    ]

    for p_idx, (_fac, dept, year, sec_lbl, count, groups, amphis, tds, tps, mods) in enumerate(UNIFIED_CURRICULUM):
        prog_label = f"{dept} · {year} · {sec_lbl}"
        valid_amphis = [a for a in amphis if a in room_cap and a not in maint_rooms] or ["AMPHI-01"]
        valid_tds = [t for t in tds if t in room_cap and t not in maint_rooms] or ["AG-B-01"]
        valid_tps = [tp for tp in tps if tp in room_cap and tp not in maint_rooms] or ["LAB-01"]

        weekly_items: list[tuple[str, str, list[str], int, str]] = []
        for m_i, (mod_name, mode, prof_name) in enumerate(mods):
            if mode == "online_remote":
                continue
            # Section-wide Lecture (CM)
            weekly_items.append((f"CM · {mod_name}", prof_name, valid_amphis, count, "ALL"))
            # Per-Group TDs (G01, G02, ...)
            for g_i, grp_code in enumerate(groups):
                td_pool = valid_tds[g_i % len(valid_tds):] + valid_tds[:g_i % len(valid_tds)]
                weekly_items.append((f"TD ({grp_code}) · {mod_name}", prof_name, td_pool, max(25, count // len(groups)), grp_code))
            # Per-Group TPs on first 2 core modules
            if m_i < 2:
                for g_i, grp_code in enumerate(groups):
                    tp_pool = valid_tps[g_i % len(valid_tps):] + valid_tps[:g_i % len(valid_tps)]
                    weekly_items.append((f"TP ({grp_code}) · {mod_name}", prof_name, tp_pool, 24, grp_code))

        for s_i, (title, prof, pool, eff, grp_code) in enumerate(weekly_items):
            placed = False
            for d_off in range(5):
                day0 = teaching_week_0[(p_idx + s_i + d_off) % 5]
                day1 = teaching_week_1[(p_idx + s_i + d_off) % 5]
                for h1, m1, h2, m2 in PREFERRED_SLOTS:
                    s0, e0 = _utc_dt(day0, h1, m1), _utc_dt(day0, h2, m2)
                    # Same group (or whole section) cannot be in two classes at once
                    busy_keys = [(prog_label, grp_code)] if grp_code != "ALL" else [(prog_label, "ALL"), *[(prog_label, g) for g in groups]]
                    if grp_code != "ALL":
                        busy_keys.append((prog_label, "ALL"))
                    if any(any(s0 < b and a < e0 for a, b in cohort_busy.get((bk[0], bk[1], day0), [])) for bk in busy_keys):
                        continue
                    for rc in pool:
                        if is_free(rc, day0, s0, e0):
                            cohort_busy.setdefault((prog_label, grp_code, day0), []).append((s0, e0))
                            add_booking(rc, day0, h1, m1, h2, m2, title, prog_label, prof, "cours_regulier", "deptinfo@univ-annaba.dz", "confirmee", eff=min(room_cap[rc], eff), source="R2")
                            add_booking(rc, day1, h1, m1, h2, m2, title, prog_label, prof, "cours_regulier", "deptinfo@univ-annaba.dz", "confirmee", eff=min(room_cap[rc], eff), source="R2")
                            placed = True
                            break
                    if placed:
                        break
                if placed:
                    break

    # Proportional Building Occupancy Balancer (~48% peak utilization across ALL 19 buildings)
    # Ensures no building looks empty during the pitch while leaving ~50% free rooms to book!
    by_bld: dict[str, list[str]] = {}
    for r in avail_rooms:
        by_bld.setdefault(r[2], []).append(r[0])

    for bld_code, b_rooms in by_bld.items():
        # For each of the 5 teaching days & 6 slots, fill up to ~48% of rooms in prime slots, ~28% in 08:00/16:00
        for d_idx in range(5):
            day0 = teaching_week_0[d_idx]
            day1 = teaching_week_1[d_idx]
            for sl_idx, (h1, m1, h2, m2) in enumerate(TIME_SLOTS_2026):
                target_ratio = 0.28 if sl_idx in (0, 5) else 0.50
                target_cnt = max(1, int(len(b_rooms) * target_ratio))
                s0, e0 = _utc_dt(day0, h1, m1), _utc_dt(day0, h2, m2)
                currently_busy = sum(1 for rc in b_rooms if not is_free(rc, day0, s0, e0))
                needed = max(0, target_cnt - currently_busy)
                if needed == 0:
                    continue
                candidates = [rc for rc in b_rooms if is_free(rc, day0, s0, e0)]
                rng.shuffle(candidates)
                for rc in candidates[:needed]:
                    title, usage, _ = rng.choice(REAL_MODULES)
                    teacher = rng.choice(VERIFIED_TEACHERS)
                    grp = f"{room_dept[rc]} · Groupe {(d_idx + sl_idx) % 4 + 1}"
                    add_booking(rc, day0, h1, m1, h2, m2, title, grp, teacher, "cours_regulier", "deptinfo@univ-annaba.dz", "confirmee", source="R2")
                    add_booking(rc, day1, h1, m1, h2, m2, title, grp, teacher, "cours_regulier", "deptinfo@univ-annaba.dz", "confirmee", source="R2")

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


    # 5g. Seed Live Admin / ATS Truth Override states on key rooms
    db.add_all([
        RoomEquipmentState(room_code="AMPHI-01", equipment="vp", state="operational", detail="Lamp renewed (tested 4k lumen)", verified_by="Mme L. Benali (ATS)"),
        RoomEquipmentState(room_code="AMPHI-02", equipment="tbi", state="degraded", detail="Stylus calibration drifting +2cm", verified_by="Mme L. Benali (ATS)"),
        RoomEquipmentState(room_code="ELN-43", equipment="clim", state="broken", detail="Compressor motor seized (Ticket #104)", verified_by="Mme L. Benali (ATS)"),
        RoomEquipmentState(room_code="AG-B-13", equipment="reseau", state="broken", detail="Wall RJ45 connector torn", verified_by="Mme L. Benali (ATS)"),
        RoomEquipmentState(room_code="INFO-01", equipment="vp", state="operational", detail="Full HD ceiling mount verified", verified_by="Mme L. Benali (ATS)"),
    ])
    db.flush()

    # 5h. Seed الممتلكات المنسية — Patrimoine oublié (Stored warehouse assets)
    db.add_all([
        StoredAsset(asset_code="STK-VP-01", name="Epson EB-2250U 5000-Lumen Projector", category="Projector", quantity=3, warehouse_location="Hangar Central Sidi Amar", condition="operational", donor_room="AMPHI-04", notes="Tested lamp, 420 hrs remaining. Ready to mount in under-equipped TD room.", estimated_value_dzd=320000),
        StoredAsset(asset_code="STK-VP-02", name="Optoma XGA Ceiling Projector", category="Projector", quantity=2, warehouse_location="Dépôt Sous-sol Bloc ELN", condition="repairable", donor_room="ELN-02", notes="Power supply fan requires descaling and re-soldering.", estimated_value_dzd=120000),
        StoredAsset(asset_code="STK-DESK-01", name="Heavy-Duty Double Oak Student Desks", category="Furniture", quantity=45, warehouse_location="Hangar Central Sidi Amar", condition="operational", donor_room="BLOC-A", notes="Surplus from 2024 hall renovations. High-quality solid wood.", estimated_value_dzd=450000),
        StoredAsset(asset_code="STK-MIC-01", name="Shure Wireless UHF Handheld Mic Kits", category="Audio", quantity=4, warehouse_location="Magasin Faculté Technologie", condition="operational", donor_room="AUDIT-GUELLATI", notes="Transmitters + dual receiver in metal flight-case.", estimated_value_dzd=180000),
        StoredAsset(asset_code="STK-PC-01", name="HP Z-Workstations Core i7 / 32GB RAM", category="Workstation", quantity=18, warehouse_location="Dépôt Sous-sol Bloc ELN", condition="operational", donor_room="INFO-03", notes="Fully formatted, clean Linux Ubuntu 24.04 LTS installed.", estimated_value_dzd=1620000),
        StoredAsset(asset_code="STK-CLIM-01", name="Carrier 24,000 BTU Inverter AC Unit", category="Equipment", quantity=1, warehouse_location="Hangar Central Sidi Amar", condition="repairable", donor_room="REU-CRSICT", notes="Refilled with R410A gas, awaiting capacitor check.", estimated_value_dzd=95000),
    ])
    db.flush()

    # 5i. Seed Block Utilities Outages (including failure type: No Water in a block)
    db.add_all([
        BlockUtilityOutage(building_code="BLOC-B", utility_type="water", severity="critical", reported_by="Mme L. Benali (ATS)", description="انقطاع شبكة المياه بالكامل عن دورات مياه الجناح B بسبب كسر في الأنبوب المغذي."),
        BlockUtilityOutage(building_code="BLOC-H", utility_type="heating", severity="moderate", reported_by="M. K. Mansouri", description="انخفاض ضغط التدفئة المركزية بالطابق الأول."),
    ])
    db.flush()

    # 5j. Seed Campus CCTV Cameras Directory (with live recordings)
    db.add_all([
        CampusCamera(camera_code="CAM-ELN-RDC-01", building_code="BLOC-ELN", floor=0, location_desc="Entrance & Main Lobby Hall", status="online", has_recording=True, resolution="1080p", ip_address="10.13.12.11"),
        CampusCamera(camera_code="CAM-AMPHI-EXT-02", building_code="AMPHI", floor=0, location_desc="Amphis Esplanade & Parvis", status="online", has_recording=True, resolution="4K", ip_address="10.13.10.22"),
        CampusCamera(camera_code="CAM-BLOC-A-RDC-01", building_code="BLOC-A", floor=0, location_desc="Main Technology Courtyard Gate", status="online", has_recording=True, resolution="1080p", ip_address="10.13.1.15"),
        CampusCamera(camera_code="CAM-BLOC-B-F1-03", building_code="BLOC-B", floor=1, location_desc="First Floor TD Corridor North", status="offline", has_recording=False, resolution="1080p", ip_address="10.13.2.18"),
        CampusCamera(camera_code="CAM-LAB-INFO-01", building_code="LAB", floor=0, location_desc="Computer Labs Server Room Door", status="online", has_recording=True, resolution="1080p", ip_address="10.13.18.5"),
        CampusCamera(camera_code="CAM-BU-PARVIS-01", building_code="BLOC-CENTRAL", floor=0, location_desc="Central Library 19 Mai Entrance", status="online", has_recording=True, resolution="4K", ip_address="10.13.30.10"),
    ])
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
