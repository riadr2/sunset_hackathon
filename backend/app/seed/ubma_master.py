"""Verified UBMA Sidi Amar Master Dataset (All 154 Official Timetables).
Strict Hierarchy: Campus -> Faculty -> Department -> Bloc/Wing -> Floor -> Room
"""

FACULTIES_AND_DEPTS = {
    "Faculté de Technologie": [
        "Informatique",
        "Électronique",
        "Électrotechnique",
        "Électromécanique",
        "Hydraulique",
        "Génie Civil",
        "Génie Mécanique",
        "Génie des Procédés",
        "Métallurgie et Génie des Matériaux",
        "EC Sciences et Technologie",
        "EC Sciences de l'Ingénieur",
    ],
    "Faculté des Sciences": [
        "Mathématiques",
        "Physique",
        "Chimie",
        "Biologie",
        "Biochimie",
        "Sciences de la Mer",
        "TC Sciences de la Matière",
        "TC SNV (1re année)",
        "TC SNV (2e année)",
    ],
    "Faculté des Sciences de la Terre": [
        "Géologie",
        "Mines",
        "Aménagement du Territoire",
        "Architecture",
    ],
    "Services Centraux": [
        "CRSICT",
        "Maison de l'IA (MIA)",
        "L'Incubateur UBMA",
        "Bibliothèque Centrale Sidi Amar",
        "Activités Sportives Sidi Amar",
    ],
}

DEPT_TO_FACULTY = {
    dept: fac
    for fac, depts in FACULTIES_AND_DEPTS.items()
    for dept in depts
}

SIDI_AMAR_UNITS = [
    ("UNIV-UBMA", "Université Badji Mokhtar – Annaba (Pôle Sidi Amar)", "universite", None, 1, 180000, 1975, "Bon état", 950000000, "B.P. 12, Sidi Amar, Annaba"),
    ("FAC-TECH", "Faculté de Technologie (factec.univ-annaba.dz)", "faculte", "UNIV-UBMA", 1, 42000, 1998, "Bon état", 420000000, "11 Départements"),
    ("FAC-SCI", "Faculté des Sciences (facsc.univ-annaba.dz)", "faculte", "UNIV-UBMA", 1, 38000, 1996, "Bon état", 390000000, "9 Départements"),
    ("FAC-TERRE", "Faculté des Sciences de la Terre (facsct.univ-annaba.dz)", "faculte", "UNIV-UBMA", 1, 24000, 2002, "Bon état", 260000000, "4 Départements (incl. Architecture)"),
    ("CENTRAL", "Services Centraux & Espaces Communs Sidi Amar", "faculte", "UNIV-UBMA", 1, 16000, 2010, "Très bon état", 180000000, "CRSICT, MIA, Incubateur, BU, Sport"),
    ("AMPHI", "Amphithéâtres & Auditoriums (01–23, Audit 03/04, Guellati)", "batiment", "FAC-TECH", 2, 8400, 2004, "Bon état", 210000000, "Cours magistraux & Conférences"),
    ("BLOC-A", "Bloc A — Salles AG-A (Génie Civil, Hydraulique, Mécanique)", "batiment", "FAC-TECH", 3, 5200, 2001, "Bon état", 130000000, "Génie Civil / Hydraulique / Procédés"),
    ("BLOC-B", "Bloc B — Salles AG-B (ST, Génie Civil, Électronique)", "batiment", "FAC-TECH", 3, 6100, 2003, "Bon état", 145000000, "EC ST / Génie Civil / Électronique"),
    ("BLOC-C", "Bloc C — Salles C01–C25 (ST & Électromécanique)", "batiment", "FAC-TECH", 2, 4600, 2005, "Bon état", 115000000, "EC ST / Électromécanique"),
    ("BLOC-D", "Bloc D — Salles D01–D31 (ST, Mines & Maths)", "batiment", "FAC-TECH", 2, 4400, 2005, "Bon état", 110000000, "EC ST / Mines / Mathématiques"),
    ("BLOC-ELN", "Bloc ELN — Électronique (ELN-01, ELN-02, ELN-43)", "batiment", "FAC-TECH", 3, 3900, 2007, "Bon état", 105000000, "Électronique & Électrotechnique"),
    ("BLOC-H", "Bloc H — Salles H00–H18 (Électronique, Procédés, ELM)", "batiment", "FAC-TECH", 2, 3600, 2006, "Bon état", 98000000, "Électronique / Procédés / ELM"),
    ("BLOC-J", "Bloc J — Salles J1–J25 (Électronique, GC, Hyd, ELM)", "batiment", "FAC-TECH", 3, 4100, 2008, "Bon état", 112000000, "Électronique / Génie Civil / Hyd"),
    ("BLOC-G", "Bloc G — Mécanique & Physique (G-01–G-33)", "batiment", "FAC-TECH", 2, 3800, 2004, "Bon état", 102000000, "Génie Mécanique / Physique"),
    ("BLOC-GP", "Pavillon Génie des Procédés (GP-01–GP-05 & Micros)", "batiment", "FAC-TECH", 2, 3200, 2009, "Bon état", 95000000, "Génie des Procédés"),
    ("BLOC-I", "Bloc I — Sciences de la Matière & Physique (I-01–I-16)", "batiment", "FAC-SCI", 2, 2900, 2000, "Bon état", 85000000, "TC SM / Physique / Chimie"),
    ("BLOC-K", "Bloc K — Biologie (K01–K25)", "batiment", "FAC-SCI", 2, 3100, 2000, "Bon état", 88000000, "Biologie"),
    ("BLOC-MI", "Bloc MI — Mathématiques & Info (MI1–MI14 & Maths 1–15)", "batiment", "FAC-SCI", 2, 2800, 2002, "Bon état", 82000000, "Mathématiques / TC SNV"),
    ("BLOC-S", "Bloc S — Sciences (S-01–S-59)", "batiment", "FAC-SCI", 3, 4200, 2003, "Bon état", 110000000, "Biochimie / TC SNV / Chimie"),
    ("BLOC-SNV", "Bloc SNV — Sciences de la Nature et de la Vie (SNV01–SNV10)", "batiment", "FAC-SCI", 2, 2600, 2004, "Bon état", 80000000, "TC SNV / Biochimie"),
    ("BLOC-ARCH", "Pavillon Architecture — Ateliers & Salles (A101–A224, S104–S106)", "batiment", "FAC-TERRE", 2, 4800, 2008, "Bon état", 135000000, "Architecture"),
    ("BLOC-CEFOS", "CEFOS — Géologie & Mines (C1.5–C2.5, D1.1–D2.7)", "batiment", "FAC-TERRE", 2, 4400, 2005, "Bon état", 125000000, "Géologie & Mines"),
    ("LAB", "Laboratoires Pédagogiques & Salles Info (INFO-01..03, LAB-01..18)", "batiment", "FAC-TECH", 2, 6500, 2010, "Très bon état", 185000000, "TP Informatique, Électronique, Chimie, GC"),
    ("BLOC-CENTRAL", "Pôle Central Sidi Amar (CRSICT, MIA, Incubateur, BU, Sport)", "batiment", "CENTRAL", 2, 7200, 2012, "Très bon état", 190000000, "Services Communs"),
]

BLD_NAMES = {u[0]: u[1] for u in SIDI_AMAR_UNITS if u[2] == "batiment"}

TIME_SLOTS_2026 = [
    (8, 0, 9, 30),
    (9, 30, 11, 0),
    (11, 0, 12, 30),
    (13, 0, 14, 30),
    (14, 30, 16, 0),
    (16, 0, 17, 30),
]

REAL_MODULES = [
    ("ROBOTIQUE", "cours_regulier", "Électronique"),
    ("Systèmes temps réels", "cours_regulier", "Informatique"),
    ("Sécurité Informatique", "cours_regulier", "Informatique"),
    ("Traitement Avancé du Signal", "cours_regulier", "Électronique"),
    ("Thermodynamique Appliquée", "cours_regulier", "Génie des Procédés"),
    ("Mécanique des Sols", "cours_regulier", "Génie Civil"),
    ("Hydrologie II", "cours_regulier", "Hydraulique"),
    ("Physique Statistique", "cours_regulier", "Physique"),
    ("Bio-informatique", "cours_regulier", "Biologie"),
    ("Analyse 1 & Algèbre 1", "cours_regulier", "Mathématiques"),
]

VERIFIED_TEACHERS = [
    "Badache Sihem", "Merzoud Mouloud", "Legseir Belkacem", "Benslim Nouredinne",
    "Zermi Narima", "Amarchi Hocine", "Keffaf Tarek", "Khadir Mohamed Tarek",
    "Hariri Walid", "Tolba Cherif", "Bahi Halima", "Azizi Nabiha",
    "Fezari M.", "Doghmane N.", "Gouasmi S.", "Sahraoui K.",
]


def build_verified_rooms() -> list[tuple[str, str, str, str, str, int, str, int, tuple[int, int, int, int, int]]]:
    """Returns (code, space_type, building_code, bloc, faculty, floor, dept, synthetic_cap, eq)."""
    rooms: list[tuple[str, str, str, str, str, int, str, int, tuple[int, int, int, int, int]]] = []
    seen: set[str] = set()

    def add(code: str, stype: str, bld: str, bloc: str, floor: int, dept: str, cap: int, eq=(1, 0, 1, 0, 1)):
        if code in seen:
            return
        seen.add(code)
        fac = DEPT_TO_FACULTY.get(dept, "Faculté de Technologie")
        rooms.append((code, stype, bld, bloc, fac, floor, dept, cap, eq))

    # 1. Amphithéâtres & Auditoriums
    for i in range(1, 24):
        code = f"AMPHI-{i:02d}"
        dept = (
            "Informatique" if i in (1, 5, 10)
            else "Électronique" if i in (2, 6, 7)
            else "Mathématiques" if i in (9, 17, 20)
            else "Biologie" if i in (18, 19, 21, 23)
            else "Génie Mécanique" if i == 3
            else "Architecture" if i == 4
            else "EC Sciences et Technologie"
        )
        cap = 240 if i in (1, 10, 20) else 180 if i in (2, 3, 9) else 140
        eq = (1, 1 if i <= 5 else 0, 1, 1 if i <= 10 else 0, 1)
        add(code, "amphi", "AMPHI", "Amphithéâtres", 0 if i <= 12 else 1, dept, cap, eq)

    add("AUDIT-03", "amphi", "AMPHI", "Auditoriums", 0, "Électronique", 200, (1, 1, 1, 1, 1))
    add("AUDIT-04", "amphi", "AMPHI", "Auditoriums", 0, "EC Sciences et Technologie", 180, (1, 1, 1, 1, 1))
    add("AUDIT-GUELLATI", "amphi", "AMPHI", "Auditorium Guellati", 0, "Physique", 220, (1, 1, 1, 1, 1))
    add("DST42", "amphi", "AMPHI", "Salle DST 42", 0, "EC Sciences et Technologie", 120, (1, 0, 1, 1, 1))
    add("CONF-2", "amphi", "BLOC-CEFOS", "Salle Conférences 2 (CEFOS)", 0, "Mines", 150, (1, 1, 1, 1, 1))

    # 2. Bloc ELN
    add("ELN-43", "td", "BLOC-ELN", "Bloc ELN (Électronique)", 2, "Électronique", 45, (1, 0, 1, 0, 1))
    add("ELN-01", "td", "BLOC-ELN", "Bloc ELN (Électronique)", 0, "Électronique", 42, (1, 0, 1, 1, 1))
    add("ELN-02", "td", "BLOC-ELN", "Bloc ELN (Électronique)", 0, "Électronique", 42, (1, 0, 1, 1, 1))

    # 3. Bloc H (H0..H18 — includes H4, H5, H6, H9 for GP & Maint; H12 has no TBI)
    for code, dept, fl, tbi in [
        ("H00", "Électronique", 0, 0), ("H01", "Électronique", 0, 0),
        ("H04", "Génie des Procédés", 0, 0), ("H05", "Génie des Procédés", 0, 0),
        ("H06", "Génie des Procédés", 0, 0), ("H09", "Électromécanique", 0, 0),
        ("H10", "Électromécanique", 1, 0), ("H11", "Génie Civil", 1, 0),
        ("H12", "Génie Mécanique", 1, 0), ("H13", "Électronique", 1, 1),
        ("H15", "Électronique", 1, 0), ("H16", "Génie Civil", 1, 0),
        ("H17", "Électronique", 1, 0), ("H18", "Électronique", 1, 0),
    ]:
        add(code, "td", "BLOC-H", "Bloc H", fl, dept, 44, (1, tbi, 1, 1 if fl == 0 else 0, 1))

    # 4. Bloc J (J1..J25 — covers GC J1/J2/J22, Hyd J9/J10, ELM J11/J12, ELN J4/J5/J15/J16/J24/J25)
    for code, dept, fl in [
        ("J01", "Génie Civil", 0), ("J02", "Génie Civil", 0), ("J04", "Électronique", 0),
        ("J05", "Électronique", 0), ("J09", "Hydraulique", 0), ("J10", "Hydraulique", 1),
        ("J11", "Électromécanique", 1), ("J12", "Électromécanique", 1),
        ("J15", "Électronique", 1), ("J16", "Électronique", 1), ("J17", "Électronique", 1),
        ("J19", "Génie des Procédés", 2), ("J20", "Électrotechnique", 2), ("J22", "Génie Civil", 2),
        ("J24", "Électronique", 2), ("J25", "Électronique", 2),
    ]:
        add(code, "td", "BLOC-J", "Bloc J", fl, dept, 42, (1, 0, 1, 1 if fl == 0 else 0, 1))

    # 5. Pavillon Génie des Procédés (GP-01..05 + Micros)
    for num in range(1, 6):
        add(f"GP-0{num}", "td", "BLOC-GP", "Pavillon Génie des Procédés", 0 if num <= 3 else 1, "Génie des Procédés", 40, (1, 0, 1, 1, 1))
    add("GP-MIC-1", "tp", "BLOC-GP", "Salles Micros (FT)", 0, "Génie Civil", 26, (1, 1, 1, 1, 1))
    add("GP-MIC-2", "tp", "BLOC-GP", "Salles Micros (FT)", 0, "Génie Civil", 26, (1, 1, 1, 1, 1))
    add("HYD-MACH", "tp", "BLOC-GP", "Salle Machines Hydraulique", 0, "Hydraulique", 24, (1, 0, 1, 1, 1))

    # 6. Bloc A (AG-A)
    for num, dept in [
        (6, "Hydraulique"), (7, "Hydraulique"), (8, "Génie Mécanique"), (9, "Génie Mécanique"),
        (12, "Électronique"), (13, "Génie Mécanique"), (14, "Génie Mécanique"), (15, "Hydraulique"),
        (16, "Génie Mécanique"), (17, "Génie Civil"), (18, "Génie Civil"), (19, "Génie Civil"),
        (20, "Électromécanique"), (21, "Électromécanique"),
        (22, "Génie des Procédés"), (23, "Génie des Procédés"),
    ]:
        add(f"AG-A-{num:02d}", "td", "BLOC-A", "Bloc A (AG-A)", 0 if num < 10 else 1 if num < 18 else 2, dept, 45, (1, 0, 1, 1 if num < 10 else 0, 1))

    # 7. Bloc B (AG-B)
    for num in range(1, 28):
        dept = "Génie Civil" if num in (10, 11, 12, 13, 14, 15, 16) else "Électronique" if num >= 19 else "EC Sciences et Technologie"
        add(f"AG-B-{num:02d}", "td", "BLOC-B", "Bloc B (AG-B)", 0 if num <= 9 else 1 if num <= 18 else 2, dept, 46, (1, 1 if num in (12, 13) else 0, 1, 1 if num <= 9 else 0, 1))

    # 8. Bloc C (C01..C25)
    for num in [1, 2, 3, 4, 5, 6, 7, 8, 14, 15, 16, 18, 22, 23, 24, 25]:
        dept = "Aménagement du Territoire" if num == 14 else "EC Sciences et Technologie" if num <= 8 else "Électromécanique"
        add(f"C{num:02d}", "td", "BLOC-C", "Bloc C (ST / ELM)", 0 if num <= 8 else 1, dept, 40, (1, 0, 1, 1 if num <= 8 else 0, 1))

    # 9. Bloc D (D01..D31)
    for num, dept in [
        (1, "EC Sciences et Technologie"), (2, "EC Sciences et Technologie"),
        (3, "EC Sciences et Technologie"), (4, "EC Sciences et Technologie"),
        (5, "EC Sciences et Technologie"), (6, "EC Sciences et Technologie"),
        (7, "EC Sciences et Technologie"), (8, "EC Sciences et Technologie"),
        (16, "Mines"), (31, "Mathématiques"),
    ]:
        add(f"D{num:02d}", "td", "BLOC-D", "Bloc D (ST)", 0 if num <= 8 else 1, dept, 40, (1, 0, 1, 1 if num <= 8 else 0, 1))

    # 10. Bloc G (Mécanique & Physique)
    for code, dept in [
        ("G-01", "Physique"), ("G-02", "Physique"), ("G-03", "Physique"),
        ("G-04", "Génie Mécanique"), ("G-05", "Génie Mécanique"), ("G-13", "Génie Mécanique"),
        ("G-15", "Génie Mécanique"), ("G-16", "Génie Mécanique"), ("G-17", "Génie Mécanique"),
        ("G-19", "Génie Mécanique"), ("G-22", "Génie Mécanique"), ("G-23", "Génie Mécanique"),
        ("G-24", "Génie Mécanique"), ("G-28", "Génie Mécanique"), ("G-33", "Génie Mécanique"),
    ]:
        add(code, "td", "BLOC-G", "Bloc G (Mécanique)", 0 if code <= "G-10" else 1, dept, 42, (1, 0, 1, 1 if code <= "G-10" else 0, 1))

    # 11. Bloc I (Sciences de la Matière / Chimie / Physique)
    for num, dept in [
        (1, "Biologie"), (2, "TC Sciences de la Matière"), (3, "TC Sciences de la Matière"),
        (4, "TC Sciences de la Matière"), (5, "TC Sciences de la Matière"), (6, "Biologie"),
        (7, "Chimie"), (8, "Chimie"), (9, "Chimie"),
        (11, "Physique"), (12, "Physique"), (13, "Physique"),
        (14, "Sciences de la Mer"), (15, "TC Sciences de la Matière"), (16, "TC Sciences de la Matière"),
    ]:
        stype = "tp" if num == 16 else "td"
        add(f"I-{num:02d}", stype, "BLOC-I", "Bloc I (Sciences)", 0 if num <= 6 else 1, dept, 42, (1, 0, 1, 1 if num <= 6 else 0, 1))

    # 12. Bloc K (Biologie)
    for num in range(1, 26):
        add(f"K{num:02d}", "td", "BLOC-K", "Bloc K (Biologie)", 0 if num < 10 else 1, "Biologie", 40, (1, 0, 1, 1 if num < 10 else 0, 1))

    # 13. Bloc MI & Maths Rooms
    for num in range(1, 15):
        dept = "Mathématiques" if num in (1, 2, 3, 7) else "Sciences de la Mer" if num == 14 else "TC SNV (2e année)"
        add(f"MI{num}", "td", "BLOC-MI", "Bloc MI (Maths / SNV)", 0 if num <= 6 else 1, dept, 42, (1, 0, 1, 1 if num <= 6 else 0, 1))
    for num in range(1, 16):
        add(f"MATH-{num:02d}", "td", "BLOC-MI", "Salles Maths", 0 if num <= 6 else 1, "Mathématiques", 40, (1, 0, 1, 1 if num <= 6 else 0, 1))
    for num in range(1, 4):
        add(f"TP-MI-{num}", "tp", "BLOC-MI", "Salles TP Maths", 0, "Mathématiques", 28, (1, 1, 1, 1, 1))

    # 14. Bloc S (Sciences)
    for num in [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 16, 18, 19, 20, 21, 22, 23, 26, 27, 28, 29, 30, 31, 32, 33, 36, 40, 41, 42, 44, 45, 46, 47, 51, 55, 56, 57, 59]:
        dept = "Chimie" if num in (3, 4, 5, 10, 11) else "Biochimie" if num in (23, 29, 30, 51, 59) else "TC SNV (1re année)"
        add(f"S-{num:02d}", "td", "BLOC-S", "Bloc S (Sciences)", 0 if num <= 15 else 1 if num <= 35 else 2, dept, 40, (1, 0, 1, 1 if num <= 15 else 0, 1))

    # 15. Bloc SNV
    for num in range(1, 11):
        add(f"SNV{num:02d}", "td", "BLOC-SNV", "Bloc SNV (Sciences)", 0 if num <= 5 else 1, "TC SNV (1re année)" if num >= 6 else "Biochimie", 40, (1, 0, 1, 1 if num <= 5 else 0, 1))

    # 16. Pavillon Architecture (Real extracted A101..A224 + S104..S106 + C1..C6)
    for num in [101, 102, 103, 105, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 201, 202, 203, 204, 211, 212, 213, 214, 215, 216, 217, 220, 221, 223, 224]:
        add(f"A{num}", "td", "BLOC-ARCH", "Ateliers Architecture", 0 if num < 200 else 1, "Architecture", 35, (1, 0, 1, 1 if num < 200 else 0, 1))
    for code in ["ARCH-S104", "ARCH-S105", "ARCH-S106", "ARCH-C1", "ARCH-C2", "ARCH-C3", "ARCH-C4", "ARCH-C6"]:
        add(code, "tp" if "S10" in code else "td", "BLOC-ARCH", "Salles & DAO Architecture", 0, "Architecture", 30, (1, 0, 1, 1, 1))

    # 17. CEFOS (Géologie & Mines)
    for code, dept in [
        ("CEFOS-C15", "Mines"), ("CEFOS-C16", "Mines"), ("CEFOS-C17", "Mines"),
        ("CEFOS-C18", "Mines"), ("CEFOS-C110", "Mines"), ("CEFOS-C21", "Mines"),
        ("CEFOS-C22", "Géologie"), ("CEFOS-C23", "Mines"), ("CEFOS-C24", "Géologie"),
        ("CEFOS-C25", "Mines"), ("CEFOS-D11", "Géologie"), ("CEFOS-D12", "Géologie"),
        ("CEFOS-D13", "Géologie"), ("CEFOS-D15", "Mines"), ("CEFOS-D16", "Mines"),
        ("CEFOS-D17", "Mines"), ("CEFOS-D18", "Mines"), ("CEFOS-D21", "Mines"),
        ("CEFOS-D24", "Géologie"), ("CEFOS-D26", "Géologie"), ("CEFOS-D27", "Géologie"),
    ]:
        add(code, "tp" if code == "CEFOS-D18" else "td", "BLOC-CEFOS", "CEFOS (Géologie & Mines)", 0 if "1" in code[6:8] else 1, dept, 36, (1, 0, 1, 0, 1))

    # 18. Teaching Labs & Computing Rooms + Research Labs
    for num in [1, 2, 3]:
        add(f"INFO-0{num}", "tp", "LAB", "Salles Info (TP)", 0, "Informatique", 30, (1, 1, 1, 1, 1))

    for num in range(1, 19):
        dept = "Génie des Procédés" if num in (4, 7, 8, 12, 13, 14) else "EC Sciences et Technologie" if num in (1, 2, 16, 17, 18) else "Électronique"
        add(f"LAB-{num:02d}", "tp", "LAB", "Laboratoires Pédagogiques", 0 if num <= 8 else 1, dept, 26, (1 if num <= 4 else 0, 0, 1, 1 if num <= 8 else 0, 1))

    for code, dept, bloc in [
        ("LABO-1", "Chimie", "Laboratoires Chimie"), ("LABO-2", "Physique", "Laboratoires Physique"),
        ("LABO-3", "Électronique", "Laboratoires Électronique"), ("LABO-4", "Physique", "Laboratoires Physique"),
        ("LABO-6", "Électronique", "Laboratoires Électronique"), ("LABO-7", "Génie des Procédés", "Laboratoires GP"),
        ("LABO-8", "Génie des Procédés", "Laboratoires GP"), ("LABO-10", "Chimie", "Laboratoires Chimie"),
        ("LABO-11", "Chimie", "Laboratoires Chimie"), ("LABO-14BIS", "Chimie", "Laboratoires Chimie"),
        ("LABO-16", "TC Sciences de la Matière", "Laboratoires SM"), ("LABO-18", "Biochimie", "Laboratoires Biochimie"),
        ("LABO-19", "Chimie", "Laboratoires Chimie"), ("LABO-20", "Chimie", "Laboratoires Chimie"),
        ("LABO-21", "Biologie", "Laboratoires Biologie"), ("LABO-22", "Chimie", "Laboratoires Chimie"),
        ("LABO-23", "Chimie", "Laboratoires Chimie"), ("LABO-27", "Biochimie", "Laboratoires Biochimie"),
        ("LABO-28", "Biologie", "Laboratoires Biologie"), ("LABO-40", "Chimie", "Laboratoires Chimie"),
        ("LABO-MDS", "Génie Civil", "Laboratoires GC"), ("LABO-MDC-1", "Génie Civil", "Laboratoires GC"),
        ("LABO-MDC-2", "Génie Civil", "Laboratoires GC"), ("LABO-GC", "Architecture", "Atelier Architecture"),
        ("LABO-API", "Électronique", "Laboratoires Électronique"), ("LABO-HISTO", "Biologie", "Laboratoires Biologie"),
        ("LABO-PHYSIO", "Biologie", "Laboratoires Biologie"), ("LABO-GEO", "Géologie", "Laboratoires Géologie"),
        ("LABO-LMRS", "Mathématiques", "Labo Recherche LMRS"), ("LABO-LRI", "Informatique", "Labo Recherche LRI"),
        ("LABO-LABGED", "Informatique", "Labo Recherche LABGED"), ("LABO-LASE", "Informatique", "Labo Recherche LASE"),
        ("LABO-LISCO", "Informatique", "Labo Recherche LISCO"), ("LABO-LRS", "Informatique", "Labo Recherche LRS"),
    ]:
        is_res = any(k in code for k in ("LRI", "LABGED", "LASE", "LISCO", "LRS", "LMRS"))
        add(code, "labo" if is_res else "tp", "LAB", bloc, 1, dept, 24, (1 if "LRI" in code else 0, 1 if "LRI" in code else 0, 1, 0, 1))

    # 19. Central Services
    add("REU-CRSICT", "reunion", "BLOC-CENTRAL", "Pôle Central (CRSICT)", 1, "CRSICT", 18, (1, 1, 1, 1, 1))
    add("REU-INCUB", "reunion", "BLOC-CENTRAL", "Pôle Central (Incubateur)", 0, "L'Incubateur UBMA", 20, (1, 1, 1, 1, 1))
    add("VIS-MIA", "visio", "BLOC-CENTRAL", "Maison de l'IA (MIA)", 1, "Maison de l'IA (MIA)", 28, (1, 1, 1, 1, 1))
    add("VIS-BU", "visio", "BLOC-CENTRAL", "Bibliothèque Centrale", 1, "Bibliothèque Centrale Sidi Amar", 24, (1, 1, 1, 1, 1))
    add("SPORT-SA-01", "sport", "BLOC-CENTRAL", "Complexe Sportif Sidi Amar", 0, "Activités Sportives Sidi Amar", 60, (0, 0, 0, 1, 1))

    return rooms


# Single Source of Truth for BOTH Weekly Emplois du Temps AND Exam Planner:
# (faculty, department, level, section_label, student_count, groups_list, amphis, tds, tps, modules)
# modules: (name, exam_mode, professor)
UNIFIED_CURRICULUM = [
    # ---- INFORMATIQUE (L1, L2, L3 w/ Sections A & B; M1, M2) ----
    ("Faculté de Technologie", "Informatique", "L1", "Section A", 95, ["G01", "G02"], ["AMPHI-01", "AMPHI-05"], ["AG-B-01", "AG-B-02"], ["INFO-01", "INFO-02"], [
        ("Algorithmique & Structures 1", "in_person", "Azizi Nabiha"),
        ("Architecture des Ordinateurs 1", "in_person", "Tolba Cherif"),
        ("Analyse Mathématique 1", "in_person", "Sari Toufik"),
        ("Systèmes d'Exploitation 1", "in_person", "Badache Sihem"),
        ("Bureautique & Web", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté de Technologie", "Informatique", "L1", "Section B", 90, ["G03", "G04"], ["AMPHI-05", "AMPHI-10"], ["AG-B-03", "AG-B-04"], ["INFO-02", "INFO-03"], [
        ("Algorithmique & Structures 1", "in_person", "Azizi Nabiha"),
        ("Architecture des Ordinateurs 1", "in_person", "Tolba Cherif"),
        ("Analyse Mathématique 1", "in_person", "Melouah Ahlem"),
        ("Systèmes d'Exploitation 1", "in_person", "Badache Sihem"),
        ("Bureautique & Web", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté de Technologie", "Informatique", "L2", "Section A", 92, ["G01", "G02"], ["AMPHI-01", "AMPHI-10"], ["AG-B-05", "AG-B-06"], ["INFO-01", "INFO-02"], [
        ("Algorithmique & Structures 3", "in_person", "Azizi Nabiha"),
        ("Bases de Données", "in_person", "Dr. F. Mansouri"),
        ("Théorie des Graphes", "in_person", "Hafidi Mohammed"),
        ("Systèmes d'Information", "in_person", "Bahi Halima"),
        ("Anglais Technique", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté de Technologie", "Informatique", "L2", "Section B", 88, ["G03", "G04"], ["AMPHI-05", "AMPHI-10"], ["AG-B-07", "AG-B-08"], ["INFO-02", "INFO-03"], [
        ("Algorithmique & Structures 3", "in_person", "Azizi Nabiha"),
        ("Bases de Données", "in_person", "Dr. F. Mansouri"),
        ("Théorie des Graphes", "in_person", "Hafidi Mohammed"),
        ("Logique Mathématique", "in_person", "Melouah Ahlem"),
        ("Anglais Technique", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté de Technologie", "Informatique", "L3", "Section A", 85, ["G01", "G02"], ["AMPHI-01", "AMPHI-05"], ["H00", "H01"], ["INFO-01", "INFO-03"], [
        ("Systèmes Temps Réels", "in_person", "Khadir Mohamed Tarek"),
        ("Sécurité Informatique", "in_person", "Ghoualmi Nacira"),
        ("Administration Bases de Données", "in_person", "Bahi Halima"),
        ("Génie Logiciel Avancé", "in_person", "Dr. F. Mansouri"),
        ("Éthique & Déontologie", "online_remote", "Badache Sihem"),
    ]),
    ("Faculté de Technologie", "Informatique", "L3", "Section B", 82, ["G03", "G04"], ["AMPHI-10", "AUDIT-03"], ["AG-B-09", "H01"], ["INFO-02", "INFO-03"], [
        ("Systèmes Temps Réels", "in_person", "Khadir Mohamed Tarek"),
        ("Réseaux & Protocoles IP", "in_person", "Hariri Walid"),
        ("Génie Logiciel Avancé", "in_person", "Tolba Cherif"),
        ("Compilation", "in_person", "Bahi Halima"),
        ("Python Avancé (En ligne)", "online_on_campus", "Hariri Walid"),
    ]),
    ("Faculté de Technologie", "Informatique", "M1", "Section A · IA", 68, ["G01", "G02"], ["AUDIT-03", "AMPHI-01"], ["AG-B-08", "AG-B-09"], ["LABO-LRI", "LABO-LABGED"], [
        ("Machine Learning Avancé", "in_person", "Dr. K. Amrani"),
        ("Vision Artificielle", "in_person", "Hariri Walid"),
        ("Big Data & NoSQL", "in_person", "Bahi Halima"),
        ("Deep Learning", "in_person", "Khadir Mohamed Tarek"),
    ]),
    ("Faculté de Technologie", "Informatique", "M2", "Section A · Sécurité", 58, ["G01"], ["VIS-MIA", "AUDIT-03"], ["REU-CRSICT"], ["LABO-LRS", "LABO-LISCO"], [
        ("Cryptographie Avancée", "in_person", "Ghoualmi Nacira"),
        ("Sécurité Cloud & SDN", "in_person", "Hariri Walid"),
        ("Audit & Gouvernance SI", "in_person", "Tolba Cherif"),
        ("Méthodologie Recherche", "online_remote", "Badache Sihem"),
    ]),

    # ---- EC SCIENCES ET TECHNOLOGIE (ST) (L1 Sections A/B/C, L2 Sections A/B) ----
    ("Faculté de Technologie", "EC Sciences et Technologie", "L1", "Section A", 105, ["G01", "G02"], ["AMPHI-15", "DST42"], ["C01", "C02"], ["LAB-01", "LAB-02"], [
        ("Analyse Mathématique 1", "in_person", "Sari Toufik"),
        ("Algèbre Générale 1", "in_person", "Melouah Ahlem"),
        ("Physique 1 (Mécanique)", "in_person", "Hadidane Yazid"),
        ("Chimie 1 (Structure Matière)", "in_person", "Berredjem Malika"),
        ("Méthodologie Rédaction", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté de Technologie", "EC Sciences et Technologie", "L1", "Section B", 100, ["G03", "G04"], ["AMPHI-16", "AUDIT-04"], ["C03", "C04"], ["LAB-16", "LAB-17"], [
        ("Analyse Mathématique 1", "in_person", "Sari Toufik"),
        ("Algèbre Générale 1", "in_person", "Melouah Ahlem"),
        ("Physique 1 (Mécanique)", "in_person", "Gouasmi S."),
        ("Informatique 1 (C / Python)", "in_person", "Badache Sihem"),
        ("Méthodologie Rédaction", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté de Technologie", "EC Sciences et Technologie", "L1", "Section C", 96, ["G05", "G06"], ["AMPHI-15", "AUDIT-04"], ["D01", "D02"], ["LAB-17", "LAB-18"], [
        ("Analyse Mathématique 1", "in_person", "Sari Toufik"),
        ("Physique 1 (Mécanique)", "in_person", "Hadidane Yazid"),
        ("Chimie 1 (Structure Matière)", "in_person", "Hessainia Sihem"),
        ("Informatique 1 (Algorithmique)", "in_person", "Azizi Nabiha"),
    ]),
    ("Faculté de Technologie", "EC Sciences et Technologie", "L2", "Section A", 90, ["G01", "G02"], ["AUDIT-04", "DST42"], ["C05", "C06"], ["LAB-02", "LAB-18"], [
        ("Probabilités & Statistiques", "in_person", "Melouah Ahlem"),
        ("Ondes & Vibrations", "in_person", "Zermi Narima"),
        ("Méthodes Numériques", "in_person", "Sari Toufik"),
        ("Mécanique des Fluides", "in_person", "Rahal Rabah"),
    ]),

    # ---- EC SCIENCES DE L'INGÉNIEUR ----
    ("Faculté de Technologie", "EC Sciences de l'Ingénieur", "L2", "Section A", 92, ["G01", "G02"], ["AMPHI-16", "DST42"], ["D03", "D04"], ["LAB-01", "LAB-02"], [
        ("Mathématiques pour l'Ingénieur", "in_person", "Sari Toufik"),
        ("Probabilités & Statistiques", "in_person", "Melouah Ahlem"),
        ("Mécanique Rationnelle", "in_person", "Merzoud Mouloud"),
        ("Électrotechnique Fondamentale", "in_person", "Bouafia Amar"),
    ]),
    ("Faculté de Technologie", "EC Sciences de l'Ingénieur", "L2", "Section B", 85, ["G03", "G04"], ["DST42", "AMPHI-15"], ["D05", "D06"], ["LAB-16"], [
        ("Mathématiques pour l'Ingénieur", "in_person", "Sari Toufik"),
        ("Ondes & Vibrations", "in_person", "Zermi Narima"),
        ("Mécanique Rationnelle", "in_person", "Hadidane Yazid"),
        ("Électrotechnique Fondamentale", "in_person", "Benslim Nouredinne"),
    ]),

    # ---- ÉLECTRONIQUE (L1, L2, L3 w/ Sections, M1, M2) ----
    ("Faculté de Technologie", "Électronique", "L2", "Section A", 78, ["G01", "G02"], ["AMPHI-02", "AMPHI-06"], ["ELN-01", "ELN-02"], ["LABO-3", "LABO-6"], [
        ("Électronique Analogique", "in_person", "Doghmane N."),
        ("Logique Séquentielle", "in_person", "Fezari M."),
        ("Signaux & Systèmes", "in_person", "Zermi Narima"),
        ("Microprocesseurs", "in_person", "Sahraoui K."),
    ]),
    ("Faculté de Technologie", "Électronique", "L3", "Section A", 80, ["G01", "G02"], ["AMPHI-02", "AUDIT-03"], ["ELN-43", "J15"], ["LABO-API", "LABO-3"], [
        ("Traitement Avancé du Signal", "in_person", "Zermi Narima"),
        ("FPGA et VHDL", "in_person", "Fezari M."),
        ("ROBOTIQUE", "in_person", "Doghmane N."),
        ("Électronique de Puissance", "in_person", "Gouasmi S."),
        ("Normes Industrielles", "online_remote", "Gouasmi S."),
    ]),
    ("Faculté de Technologie", "Électronique", "L3", "Section B", 72, ["G03", "G04"], ["AMPHI-06", "AMPHI-07"], ["J16", "J17"], ["LABO-6", "LABO-API"], [
        ("Traitement Avancé du Signal", "in_person", "Zermi Narima"),
        ("Télécommunications Numériques", "in_person", "Sahraoui K."),
        ("ROBOTIQUE", "in_person", "Doghmane N."),
        ("Électronique de Puissance", "in_person", "Gouasmi S."),
    ]),
    ("Faculté de Technologie", "Électronique", "M1", "Section A · Instrumentation", 62, ["G01", "G02"], ["AMPHI-06"], ["ELN-43", "J24"], ["LABO-LASE", "LABO-API"], [
        ("Capteurs & Instrumentation", "in_person", "Zermi Narima"),
        ("Automatique Avancée", "in_person", "Doghmane N."),
        ("Systèmes Temps Réel Embarqués", "in_person", "Fezari M."),
        ("Acquisition de Données", "in_person", "Gouasmi S."),
    ]),

    # ---- ÉLECTROTECHNIQUE & ÉLECTROMÉCANIQUE ----
    ("Faculté de Technologie", "Électrotechnique", "L3", "Section A", 76, ["G01", "G02"], ["AMPHI-07"], ["J20", "C15"], ["LAB-02", "LAB-03"], [
        ("Machines Électriques Spéciales", "in_person", "Bouafia Amar"),
        ("Automates Programmables (API)", "in_person", "Benslim Nouredinne"),
        ("Réseaux Électriques HT", "in_person", "Hadidane Yazid"),
        ("Protection des Systèmes", "in_person", "Keffaf Tarek"),
    ]),
    ("Faculté de Technologie", "Électrotechnique", "M1", "Section A · Réseaux HT", 58, ["G01"], ["AMPHI-07"], ["C16"], ["LAB-03"], [
        ("Transport & Distribution HT", "in_person", "Hadidane Yazid"),
        ("Commande des Entraînements", "in_person", "Bouafia Amar"),
        ("Qualité de l'Énergie", "in_person", "Benslim Nouredinne"),
        ("Sécurité Électrique", "online_remote", "Benslim Nouredinne"),
    ]),
    ("Faculté de Technologie", "Électromécanique", "L3", "Section A", 72, ["G01", "G02"], ["AMPHI-08"], ["H09", "H10", "J11", "J12"], ["LAB-04"], [
        ("Maintenance Industrielle", "in_person", "Hadidane Yazid"),
        ("Hydraulique & Pneumatique", "in_person", "Amarchi Hocine"),
        ("Vibrations Mécaniques", "in_person", "Rahal Rabah"),
        ("Régulation Industrielle", "in_person", "Fezari M."),
    ]),

    # ---- GÉNIE CIVIL (L2, L3 w/ Sections A & B, M1, M2) ----
    ("Faculté de Technologie", "Génie Civil", "L2", "Section A", 88, ["G01", "G02"], ["AMPHI-08", "AMPHI-11"], ["AG-A-17", "AG-A-18"], ["GP-MIC-1", "LABO-MDS"], [
        ("Résistance des Matériaux 1", "in_person", "Merzoud Mouloud"),
        ("Matériaux de Construction", "in_person", "Legseir Belkacem"),
        ("Topographie", "in_person", "Rahal Rabah"),
        ("Géologie de l'Ingénieur", "in_person", "Amarchi Hocine"),
    ]),
    ("Faculté de Technologie", "Génie Civil", "L3", "Section A", 85, ["G01", "G02"], ["AMPHI-11", "AMPHI-12"], ["AG-B-11", "AG-B-12"], ["GP-MIC-1", "LABO-MDC-1"], [
        ("Béton Armé II", "in_person", "Merzoud Mouloud"),
        ("Mécanique des Sols", "in_person", "Rahal Rabah"),
        ("Charpente Métallique", "in_person", "Merzoud Mouloud"),
        ("Dynamique des Structures", "in_person", "Hadidane Yazid"),
    ]),
    ("Faculté de Technologie", "Génie Civil", "L3", "Section B", 80, ["G03", "G04"], ["AMPHI-12", "AMPHI-11"], ["AG-B-13", "AG-B-14"], ["GP-MIC-2", "LABO-MDC-2"], [
        ("Béton Armé II", "in_person", "Merzoud Mouloud"),
        ("Mécanique des Sols", "in_person", "Rahal Rabah"),
        ("Matériaux de Construction", "in_person", "Legseir Belkacem"),
        ("Dynamique des Structures", "in_person", "Hadidane Yazid"),
    ]),
    ("Faculté de Technologie", "Génie Civil", "M1", "Section A · Structures", 64, ["G01", "G02"], ["AMPHI-11"], ["J01", "J02"], ["LABO-MDC-2"], [
        ("Calcul Parasismique", "in_person", "Merzoud Mouloud"),
        ("Ouvrages d'Art", "in_person", "Legseir Belkacem"),
        ("Éléments Finis Appliqués", "in_person", "Hadidane Yazid"),
        ("Réglementation Parasismique", "online_remote", "Merzoud Mouloud"),
    ]),

    # ---- GÉNIE MÉCANIQUE, PROCÉDÉS, HYDRAULIQUE, MÉTALLURGIE ----
    ("Faculté de Technologie", "Génie Mécanique", "L2", "Section A", 80, ["G01", "G02"], ["AMPHI-12"], ["G-04", "G-05"], ["LAB-05"], [
        ("Mécanique Rationnelle", "in_person", "Rahal Rabah"),
        ("Thermodynamique 1", "in_person", "Hadidane Yazid"),
        ("Résistance des Matériaux", "in_person", "Merzoud Mouloud"),
        ("Dessin Technique & CAO", "in_person", "Bouafia Amar"),
    ]),
    ("Faculté de Technologie", "Génie Mécanique", "L3", "Section A", 78, ["G01", "G02"], ["AMPHI-13"], ["G-15", "G-16", "H12"], ["LAB-06"], [
        ("Thermodynamique Appliquée", "in_person", "Rahal Rabah"),
        ("Mécanique des Fluides", "in_person", "Hadidane Yazid"),
        ("Fabrication Mécanique", "in_person", "Bouafia Amar"),
        ("Transfert Thermique", "in_person", "Keffaf Tarek"),
    ]),
    ("Faculté de Technologie", "Génie Mécanique", "M1", "Section A · Énergétique", 56, ["G01"], ["AMPHI-13"], ["G-22", "G-23"], ["LAB-07"], [
        ("Turbomachines", "in_person", "Hadidane Yazid"),
        ("Aérodynamique", "in_person", "Rahal Rabah"),
        ("Énergies Renouvelables", "in_person", "Keffaf Tarek"),
    ]),
    ("Faculté de Technologie", "Génie des Procédés", "L2", "Section A", 74, ["G01", "G02"], ["AMPHI-14"], ["GP-01", "GP-02"], ["LABO-7"], [
        ("Bilans Matière & Énergie", "in_person", "Berredjem Malika"),
        ("Chimie Organique Industrielle", "in_person", "Hessainia Sihem"),
        ("Thermodynamique Chimique", "in_person", "Bouslah Soraya"),
    ]),
    ("Faculté de Technologie", "Génie des Procédés", "L3", "Section A", 72, ["G01", "G02"], ["AMPHI-14"], ["GP-03", "H04", "H05"], ["LAB-04"], [
        ("Opérations Unitaires II", "in_person", "Berredjem Malika"),
        ("Cinétique & Réacteurs", "in_person", "Hessainia Sihem"),
        ("Phénomènes de Transfert", "in_person", "Bouslah Soraya"),
        ("Génie de l'Environnement", "in_person", "Hessainia Sihem"),
    ]),
    ("Faculté de Technologie", "Hydraulique", "L3", "Section A", 68, ["G01", "G02"], ["AMPHI-15"], ["AG-A-06", "AG-A-07", "J09"], ["HYD-MACH"], [
        ("Hydrologie II", "in_person", "Amarchi Hocine"),
        ("Hydraulique à Surface Libre", "in_person", "Rahal Rabah"),
        ("Ouvrages Hydrauliques", "in_person", "Merzoud Mouloud"),
        ("Assainissement Urbain", "in_person", "Amarchi Hocine"),
    ]),
    ("Faculté de Technologie", "Métallurgie et Génie des Matériaux", "L3", "Section A", 62, ["G01", "G02"], ["AMPHI-16"], ["G-17", "G-19"], ["LAB-07"], [
        ("Métallurgie Physique", "in_person", "Legseir Belkacem"),
        ("Traitements Thermiques", "in_person", "Keffaf Tarek"),
        ("Corrosion & Protection", "in_person", "Berredjem Malika"),
        ("Caractérisation des Matériaux", "in_person", "Legseir Belkacem"),
    ]),

    # ---- FACULTÉ DES SCIENCES: MATHS, PHYSIQUE, CHIMIE, SM, BIOLOGIE, SNV ----
    ("Faculté des Sciences", "Mathématiques", "L1", "Section A", 76, ["G01", "G02"], ["AMPHI-09"], ["MATH-01", "MATH-02"], ["TP-MI-1"], [
        ("Analyse 1", "in_person", "Sari Toufik"),
        ("Algèbre 1", "in_person", "Melouah Ahlem"),
        ("Algorithmique & C", "in_person", "Azizi Nabiha"),
        ("Logique Formelle", "in_person", "Bahi Halima"),
    ]),
    ("Faculté des Sciences", "Mathématiques", "L2", "Section A", 74, ["G01", "G02"], ["AMPHI-17"], ["MATH-03", "MATH-04"], ["TP-MI-2"], [
        ("Analyse 3 (Séries)", "in_person", "Sari Toufik"),
        ("Algèbre 3 (Endomorphismes)", "in_person", "Melouah Ahlem"),
        ("Topologie Générale", "in_person", "Sari Toufik"),
        ("Calcul Numérique", "in_person", "Azizi Nabiha"),
    ]),
    ("Faculté des Sciences", "Mathématiques", "L3", "Section A", 66, ["G01", "G02"], ["AMPHI-20"], ["MATH-05", "MATH-06"], ["TP-MI-3"], [
        ("Analyse Complexe", "in_person", "Sari Toufik"),
        ("Mesure & Intégration", "in_person", "Melouah Ahlem"),
        ("Équations Différentielles", "in_person", "Sari Toufik"),
        ("Recherche Opérationnelle", "in_person", "Hafidi Mohammed"),
    ]),
    ("Faculté des Sciences", "Mathématiques", "M1", "Section A · Analyse", 52, ["G01"], ["AMPHI-20"], ["MATH-10", "MI7"], ["LABO-LMRS"], [
        ("Analyse Fonctionnelle", "in_person", "Sari Toufik"),
        ("EDP Avancées", "in_person", "Melouah Ahlem"),
        ("Stochastique", "in_person", "Azizi Nabiha"),
    ]),
    ("Faculté des Sciences", "TC Sciences de la Matière", "L1", "Section A", 92, ["G01", "G02"], ["AUDIT-GUELLATI", "AMPHI-22"], ["I-02", "I-03"], ["LABO-1", "LABO-2"], [
        ("Physique Générale 1", "in_person", "Yakoubi Mohammed Amine"),
        ("Chimie Générale 1", "in_person", "Berredjem Malika"),
        ("Analyse & Algèbre SM", "in_person", "Sari Toufik"),
        ("Informatique & Bureautique", "in_person", "Badache Sihem"),
    ]),
    ("Faculté des Sciences", "TC Sciences de la Matière", "L1", "Section B", 88, ["G03", "G04"], ["AMPHI-22", "AUDIT-GUELLATI"], ["I-04", "I-05"], ["LABO-16"], [
        ("Physique Générale 1", "in_person", "Sahraoui K."),
        ("Chimie Générale 1", "in_person", "Hessainia Sihem"),
        ("Analyse & Algèbre SM", "in_person", "Melouah Ahlem"),
        ("Histoire des Sciences", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté des Sciences", "Physique", "L3", "Section A", 70, ["G01", "G02"], ["AUDIT-GUELLATI"], ["I-11", "I-12", "G-01"], ["LABO-4"], [
        ("Physique Statistique", "in_person", "Yakoubi Mohammed Amine"),
        ("Mécanique Quantique", "in_person", "Sahraoui K."),
        ("Électromagnétisme", "in_person", "Gouasmi S."),
        ("Physique du Solide", "in_person", "Sahraoui K."),
    ]),
    ("Faculté des Sciences", "Chimie", "L3", "Section A", 72, ["G01", "G02"], ["AMPHI-22"], ["I-07", "I-08", "S-03"], ["LABO-10", "LABO-11"], [
        ("Chimie Organique Avancée", "in_person", "Berredjem Malika"),
        ("Chimie Analytique", "in_person", "Hessainia Sihem"),
        ("Chimie Quantique", "in_person", "Bouslah Soraya"),
        ("Spectroscopie Moléculaire", "in_person", "Hessainia Sihem"),
    ]),
    ("Faculté des Sciences", "TC SNV (1re année)", "L1", "Section A", 98, ["G01", "G02"], ["AMPHI-18", "AMPHI-19"], ["S-01", "S-02", "SNV06"], ["LABO-21"], [
        ("Biologie Cellulaire", "in_person", "Bouslah Soraya"),
        ("Chimie Organique & Minérale", "in_person", "Hessainia Sihem"),
        ("Biostatistiques 1", "in_person", "Melouah Ahlem"),
        ("Géologie Générale", "in_person", "Amarchi Hocine"),
    ]),
    ("Faculté des Sciences", "TC SNV (1re année)", "L1", "Section B", 94, ["G03", "G04"], ["AMPHI-19", "AMPHI-18"], ["S-08", "S-09", "SNV07"], ["LABO-21"], [
        ("Biologie Cellulaire", "in_person", "Bouslah Soraya"),
        ("Chimie Organique & Minérale", "in_person", "Berredjem Malika"),
        ("Biostatistiques 1", "in_person", "Melouah Ahlem"),
        ("Techniques Communication", "online_remote", "Benmazou Sarah"),
    ]),
    ("Faculté des Sciences", "TC SNV (2e année)", "L2", "Section A", 90, ["G01", "G02"], ["AMPHI-19", "AMPHI-21"], ["MI4", "MI5", "S-12"], ["LABO-28"], [
        ("Génétique Fondamentale", "in_person", "Bouslah Soraya"),
        ("Biochimie Structurale", "in_person", "Berredjem Malika"),
        ("Microbiologie Générale", "in_person", "Hessainia Sihem"),
        ("Écologie Générale", "in_person", "Amarchi Hocine"),
    ]),
    ("Faculté des Sciences", "Biologie", "L3", "Section A", 82, ["G01", "G02"], ["AMPHI-21", "AMPHI-23"], ["K01", "K02", "K03"], ["LABO-HISTO", "LABO-PHYSIO"], [
        ("Bio-informatique", "in_person", "Hafidi Mohammed"),
        ("Génétique Moléculaire", "in_person", "Bouslah Soraya"),
        ("Microbiologie Industrielle", "in_person", "Hessainia Sihem"),
        ("Immunologie Générale", "in_person", "Hessainia Sihem"),
    ]),
    ("Faculté des Sciences", "Biochimie", "L3", "Section A", 74, ["G01", "G02"], ["AMPHI-23"], ["S-23", "S-29", "SNV01"], ["LABO-18", "LABO-27"], [
        ("Enzymologie Approfondie", "in_person", "Hessainia Sihem"),
        ("Biochimie Métabolique", "in_person", "Berredjem Malika"),
        ("Biologie Cellulaire", "in_person", "Bouslah Soraya"),
        ("Toxicologie Cellulaire", "in_person", "Berredjem Malika"),
    ]),
    ("Faculté des Sciences", "Sciences de la Mer", "L3", "Section A", 58, ["G01"], ["AMPHI-23"], ["I-14", "MI14"], ["LABO-28"], [
        ("Océanographie Physique", "in_person", "Amarchi Hocine"),
        ("Biologie Marine", "in_person", "Bouslah Soraya"),
        ("Écosystèmes Côtiers", "in_person", "Hessainia Sihem"),
        ("Pollution Marine", "in_person", "Berredjem Malika"),
    ]),

    # ---- SCIENCES DE LA TERRE: ARCHITECTURE, GÉOLOGIE, MINES, AMÉNAGEMENT ----
    ("Faculté des Sciences de la Terre", "Architecture", "L1", "Section A", 76, ["G01", "G02"], ["AMPHI-04"], ["A101", "A102"], ["ARCH-S104"], [
        ("Atelier Initiation Projet", "in_person", "Merzoud Mouloud"),
        ("Géométrie Descriptive", "in_person", "Benmazou Sarah"),
        ("Histoire Architecture 1", "in_person", "Legseir Belkacem"),
        ("Dessin d'Architecture", "in_person", "Rahal Rabah"),
    ]),
    ("Faculté des Sciences de la Terre", "Architecture", "L2", "Section A", 74, ["G01", "G02"], ["AMPHI-04"], ["A107", "A108"], ["ARCH-S105"], [
        ("Atelier Habitat & Espace", "in_person", "Merzoud Mouloud"),
        ("Matériaux & Construction", "in_person", "Legseir Belkacem"),
        ("Climatologie & Confort", "in_person", "Rahal Rabah"),
        ("Urbanisme 1", "in_person", "Amarchi Hocine"),
    ]),
    ("Faculté des Sciences de la Terre", "Architecture", "L3", "Section A", 72, ["G01", "G02"], ["AMPHI-04"], ["A201", "A202"], ["ARCH-S106", "LABO-GC"], [
        ("Théorie de l'Architecture", "in_person", "Merzoud Mouloud"),
        ("Histoire Architecture Contemp.", "in_person", "Benmazou Sarah"),
        ("Structures & Matériaux", "in_person", "Legseir Belkacem"),
        ("Confort Thermique & Acoustique", "in_person", "Rahal Rabah"),
    ]),
    ("Faculté des Sciences de la Terre", "Architecture", "M1", "Section A · Urbanisme", 56, ["G01"], ["AMPHI-04"], ["A211", "ARCH-C1"], ["ARCH-S106"], [
        ("Projet Urbain Durable", "in_person", "Merzoud Mouloud"),
        ("Patrimoine Architectural", "in_person", "Benmazou Sarah"),
        ("SIG & Ville Intelligente", "in_person", "Hafidi Mohammed"),
    ]),
    ("Faculté des Sciences de la Terre", "Géologie", "L2", "Section A", 64, ["G01", "G02"], ["CONF-2"], ["CEFOS-D11", "CEFOS-D12"], ["LABO-GEO"], [
        ("Minéralogie & Pétrographie", "in_person", "Legseir Belkacem"),
        ("Stratigraphie", "in_person", "Amarchi Hocine"),
        ("Cartographie Géologique", "in_person", "Rahal Rabah"),
    ]),
    ("Faculté des Sciences de la Terre", "Géologie", "L3", "Section A", 62, ["G01", "G02"], ["CONF-2"], ["CEFOS-D24", "CEFOS-D26"], ["LABO-GEO"], [
        ("Géologie Structurale", "in_person", "Amarchi Hocine"),
        ("Stratigraphie & Sédimentologie", "in_person", "Legseir Belkacem"),
        ("Hydrogéologie Appliquée", "in_person", "Amarchi Hocine"),
        ("Cartographie Géologique", "in_person", "Rahal Rabah"),
    ]),
    ("Faculté des Sciences de la Terre", "Mines", "L3", "Section A", 58, ["G01", "G02"], ["CONF-2"], ["CEFOS-C15", "CEFOS-C16"], ["CEFOS-D18"], [
        ("Exploitation Minière", "in_person", "Legseir Belkacem"),
        ("Mécanique des Roches", "in_person", "Merzoud Mouloud"),
        ("Traitement des Minerais", "in_person", "Keffaf Tarek"),
        ("Ventilation & Sécurité Minière", "in_person", "Hadidane Yazid"),
    ]),
    ("Faculté des Sciences de la Terre", "Aménagement du Territoire", "L3", "Section A", 64, ["G01", "G02"], ["CONF-2"], ["C14", "CEFOS-C22"], ["LABO-GEO"], [
        ("Urbanisme & Planification", "in_person", "Merzoud Mouloud"),
        ("Systèmes d'Info Géographique", "in_person", "Hafidi Mohammed"),
        ("Géographie Économique", "in_person", "Benmazou Sarah"),
        ("Aménagement Littoral", "in_person", "Amarchi Hocine"),
    ]),
]

ALL_SIDI_AMAR_EXAM_COHORTS = [
    (fac, dept, lvl, sec, count, count >= 90, mods)
    for (fac, dept, lvl, sec, count, _grps, _amphis, _tds, _tps, mods) in UNIFIED_CURRICULUM
]
