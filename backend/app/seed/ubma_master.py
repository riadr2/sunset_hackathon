"""Verified UBMA Sidi Amar Master Dataset (from 1,014 official crawled documents).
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

RESEARCH_LABS = [
    ("LRI", "Laboratoire de recherche en informatique", "Informatique", "Faculté de Technologie", "VERIFIED"),
    ("LABGED", "Laboratoire de recherche sur le traitement du document", "Informatique", "Faculté de Technologie", "VERIFIED"),
    ("LASE", "Laboratoire des systèmes embarqués", "Informatique", "Faculté de Technologie", "VERIFIED"),
    ("LISCO", "Laboratoire ingénierie des systèmes complexes", "Informatique", "Faculté de Technologie", "VERIFIED"),
    ("LRS", "Laboratoire réseaux et systèmes", "Informatique", "Faculté de Technologie", "VERIFIED"),
    ("LR3MI", "Laboratoire de Recherche en Mécanique des Matériaux et Maintenance Industrielle", "Génie Mécanique", "Faculté de Technologie", "VERIFIED"),
    ("EcoSTAq", "Laboratoire Écologie des Systèmes Terrestres et Aquatiques", "Biologie", "Faculté des Sciences", "VERIFIED"),
    ("LASA", "Laboratoire Automatique et Signaux Annaba", "Électronique", "Faculté de Technologie", "VERIFIED"),
]

# Full Sidi Amar Organizational Hierarchy (universite -> faculte -> batiment)
SIDI_AMAR_UNITS = [
    ("UNIV-UBMA", "Université Badji Mokhtar – Annaba (Pôle Sidi Amar)", "universite", None, 1, 180000, 1975, "Bon état", 950000000, "B.P. 12, Sidi Amar, Annaba"),
    ("FAC-TECH", "Faculté de Technologie (factec.univ-annaba.dz)", "faculte", "UNIV-UBMA", 1, 42000, 1998, "Bon état", 420000000, "11 Départements"),
    ("FAC-SCI", "Faculté des Sciences (facsc.univ-annaba.dz)", "faculte", "UNIV-UBMA", 1, 38000, 1996, "Bon état", 390000000, "9 Départements"),
    ("FAC-TERRE", "Faculté des Sciences de la Terre (facsct.univ-annaba.dz)", "faculte", "UNIV-UBMA", 1, 24000, 2002, "Bon état", 260000000, "4 Départements (incl. Architecture)"),
    ("CENTRAL", "Services Centraux & Espaces Communs Sidi Amar", "faculte", "UNIV-UBMA", 1, 16000, 2010, "Très bon état", 180000000, "CRSICT, MIA, Incubateur, BU, Sport"),
    # Real Blocs (batiment)
    ("AMPHI", "Amphithéâtres & Auditoriums (01–23, Audit 03/04, Guellati)", "batiment", "FAC-TECH", 2, 8400, 2004, "Bon état", 210000000, "Cours magistraux & Conférences"),
    ("BLOC-A", "Bloc A — Salles AG-A (Génie Civil, Hydraulique, Mécanique)", "batiment", "FAC-TECH", 3, 5200, 2001, "Bon état", 130000000, "Génie Civil / Hydraulique / Procédés"),
    ("BLOC-B", "Bloc B — Salles AG-B (ST, Génie Civil, Électronique)", "batiment", "FAC-TECH", 3, 6100, 2003, "Bon état", 145000000, "EC ST / Génie Civil / Électronique"),
    ("BLOC-C", "Bloc C — Salles C01–C25 (ST & Électromécanique)", "batiment", "FAC-TECH", 2, 4600, 2005, "Bon état", 115000000, "EC ST / Électromécanique"),
    ("BLOC-D", "Bloc D — Salles D01–D31 (ST, Mines & Maths)", "batiment", "FAC-TECH", 2, 4400, 2005, "Bon état", 110000000, "EC ST / Mines / Mathématiques"),
    ("BLOC-ELN", "Bloc ELN — Électronique (ELN-01, ELN-02, ELN-43)", "batiment", "FAC-TECH", 3, 3900, 2007, "Bon état", 105000000, "Électronique & Électrotechnique"),
    ("BLOC-H", "Bloc H — Salles H00–H18 (Électronique & Mécanique)", "batiment", "FAC-TECH", 2, 3600, 2006, "Bon état", 98000000, "Électronique / Mécanique / GC"),
    ("BLOC-J", "Bloc J — Salles J10–J25 (Électronique, ELT, GP)", "batiment", "FAC-TECH", 3, 4100, 2008, "Bon état", 112000000, "Électronique / Électrotechnique / Hydraulique"),
    ("BLOC-G", "Bloc G — Mécanique & Physique (G-01–G-33)", "batiment", "FAC-TECH", 2, 3800, 2004, "Bon état", 102000000, "Génie Mécanique / Physique"),
    ("BLOC-I", "Bloc I — Sciences de la Matière & Physique (I-02–I-16)", "batiment", "FAC-SCI", 2, 2900, 2000, "Bon état", 85000000, "TC SM / Physique / Sciences de la Mer"),
    ("BLOC-K", "Bloc K — Biologie (K02–K25)", "batiment", "FAC-SCI", 2, 3100, 2000, "Bon état", 88000000, "Biologie"),
    ("BLOC-MI", "Bloc MI — Mathématiques & Informatique (MI2–MI9)", "batiment", "FAC-SCI", 2, 2400, 2002, "Bon état", 75000000, "Mathématiques / TC SNV"),
    ("BLOC-S", "Bloc S — Sciences & Architecture (S-01–S-59)", "batiment", "FAC-SCI", 3, 4200, 2003, "Bon état", 110000000, "Biochimie / TC SNV / Architecture"),
    ("BLOC-SNV", "Bloc SNV — Sciences de la Nature et de la Vie (SNV01–SNV10)", "batiment", "FAC-SCI", 2, 2600, 2004, "Bon état", 80000000, "TC SNV / Biochimie"),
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
    ("Administration des Bases de données", "cours_regulier", "Informatique"),
    ("Programmation avancée en Python", "cours_regulier", "Informatique"),
    ("Traitement Avancé du Signal", "cours_regulier", "Électronique"),
    ("FPGA et VHDL", "cours_regulier", "Électronique"),
    ("Réseaux sans fils et mobiles", "cours_regulier", "Électronique"),
    ("Automates programmables industriels", "cours_regulier", "Électrotechnique"),
    ("Thermodynamique Appliquée", "cours_regulier", "Génie des Procédés"),
    ("Mécanique des Sols", "cours_regulier", "Génie Civil"),
    ("Hydrologie II", "cours_regulier", "Hydraulique"),
    ("Physique Statistique", "cours_regulier", "Physique"),
    ("Mécanique Quantique", "cours_regulier", "Physique"),
    ("Bio-informatique", "cours_regulier", "Biologie"),
    ("Analyse 1 & Algèbre 1", "cours_regulier", "Mathématiques"),
    ("Séminaire IA & Systèmes Embarqués", "evenement", "Informatique"),
    ("Réunion Commission Pédagogique", "reunion", "EC Sciences et Technologie"),
    ("Groupe de révision L3/Master", "usage_libre", "Informatique"),
]

VERIFIED_TEACHERS = [
    "Badache Sihem", "Merzoud Mouloud", "Legseir Belkacem", "Benslim Nouredinne",
    "Bouafia Amar", "Hadidane Yazid", "Zermi Narima", "Amarchi Hocine",
    "Keffaf Tarek", "Berredjem Malika", "Hessainia Sihem", "Bouslah Soraya",
    "Rahal Rabah", "Khadir Mohamed Tarek", "Hariri Walid", "Tolba Cherif",
    "Bahi Halima", "Azizi Nabiha", "Ghoualmi Nacira", "Hafidi Mohammed",
    "Yakoubi Mohammed Amine", "Benmazou Sarah", "Sari Toufik", "Melouah Ahlem",
    "Fezari M.", "Doghmane N.", "Gouasmi S.", "Sahraoui K.",
]


def build_verified_rooms() -> list[tuple[str, str, str, str, str, int, str, int, tuple[int, int, int, int, int]]]:
    """Returns (code, space_type, building_code, bloc, faculty, floor, dept, synthetic_cap, eq)."""
    rooms: list[tuple[str, str, str, str, str, int, str, int, tuple[int, int, int, int, int]]] = []

    def add(code: str, stype: str, bld: str, bloc: str, floor: int, dept: str, cap: int, eq=(1, 0, 1, 0, 1)):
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

    # 2. Bloc ELN
    add("ELN-43", "td", "BLOC-ELN", "Bloc ELN (Électronique)", 2, "Électronique", 45, (1, 0, 1, 0, 1))
    add("ELN-01", "td", "BLOC-ELN", "Bloc ELN (Électronique)", 0, "Électronique", 42, (1, 0, 1, 1, 1))
    add("ELN-02", "td", "BLOC-ELN", "Bloc ELN (Électronique)", 0, "Électronique", 42, (1, 0, 1, 1, 1))

    # 3. Bloc H (H12 has no TBI)
    for code, dept, fl, tbi in [
        ("H00", "Électronique", 0, 0), ("H01", "Électronique", 0, 0),
        ("H10", "Électromécanique", 1, 0), ("H11", "Génie Civil", 1, 0),
        ("H12", "Génie Mécanique", 1, 0), ("H13", "Électronique", 1, 1),
        ("H15", "Électronique", 1, 0), ("H16", "Génie Civil", 1, 0),
        ("H17", "Électronique", 1, 0), ("H18", "Électronique", 1, 0),
    ]:
        add(code, "td", "BLOC-H", "Bloc H", fl, dept, 44, (1, tbi, 1, 1 if fl == 0 else 0, 1))

    # 4. Bloc J
    for code, dept in [
        ("J10", "Hydraulique"), ("J11", "Électromécanique"), ("J12", "Électromécanique"),
        ("J15", "Électronique"), ("J16", "Électronique"), ("J17", "Électronique"),
        ("J19", "Génie des Procédés"), ("J20", "Électrotechnique"), ("J22", "Génie Civil"),
        ("J24", "Électronique"), ("J25", "Électronique"),
    ]:
        add(code, "td", "BLOC-J", "Bloc J", 1 if code <= "J15" else 2, dept, 42, (1, 0, 1, 0, 1))

    # 5. Bloc A (AG-A)
    for num, dept in [
        (6, "Hydraulique"), (7, "Hydraulique"), (8, "Génie Mécanique"), (9, "Génie Mécanique"),
        (12, "Électronique"), (13, "Génie Mécanique"), (14, "Génie Mécanique"), (15, "Hydraulique"),
        (16, "Génie Mécanique"), (17, "Génie Civil"), (18, "Génie Civil"), (19, "Génie Civil"),
        (22, "Génie des Procédés"), (23, "Génie des Procédés"),
    ]:
        add(f"AG-A-{num:02d}", "td", "BLOC-A", "Bloc A (AG-A)", 0 if num < 10 else 1 if num < 18 else 2, dept, 45, (1, 0, 1, 1 if num < 10 else 0, 1))

    # 6. Bloc B (AG-B)
    for num in range(1, 28):
        dept = "Génie Civil" if num in (10, 11, 12, 13, 14, 15, 16) else "Électronique" if num >= 19 else "EC Sciences et Technologie"
        add(f"AG-B-{num:02d}", "td", "BLOC-B", "Bloc B (AG-B)", 0 if num <= 9 else 1 if num <= 18 else 2, dept, 46, (1, 1 if num in (12, 13) else 0, 1, 1 if num <= 9 else 0, 1))

    # 7. Bloc C (ST, Électromécanique, C14 Aménagement FST)
    for code, dept in [
        ("C01", "EC Sciences et Technologie"), ("C02", "EC Sciences et Technologie"),
        ("C03", "EC Sciences et Technologie"), ("C04", "EC Sciences et Technologie"),
        ("C05", "EC Sciences et Technologie"), ("C06", "EC Sciences et Technologie"),
        ("C07", "EC Sciences et Technologie"), ("C08", "EC Sciences et Technologie"),
        ("C14", "Aménagement du Territoire"), ("C15", "Électromécanique"),
        ("C16", "Électromécanique"), ("C18", "Électromécanique"),
        ("C22", "Électromécanique"), ("C23", "Électromécanique"),
        ("C24", "Électromécanique"), ("C25", "Électromécanique"),
    ]:
        add(code, "td", "BLOC-C", "Bloc C (ST)", 0 if code < "C14" else 1, dept, 40, (1, 0, 1, 1 if code < "C14" else 0, 1))

    # 8. Bloc D (ST, D16 Mines FST, D31 Maths FS)
    for code, dept in [
        ("D01", "EC Sciences et Technologie"), ("D02", "EC Sciences et Technologie"),
        ("D03", "EC Sciences et Technologie"), ("D04", "EC Sciences et Technologie"),
        ("D05", "EC Sciences et Technologie"), ("D06", "EC Sciences et Technologie"),
        ("D07", "EC Sciences et Technologie"), ("D08", "EC Sciences et Technologie"),
        ("D16", "Mines"), ("D31", "Mathématiques"),
    ]:
        add(code, "td", "BLOC-D", "Bloc D (ST)", 0 if code <= "D08" else 1, dept, 40, (1, 0, 1, 1 if code <= "D08" else 0, 1))

    # 9. Bloc G (Mécanique & Physique)
    for code, dept in [
        ("G-01", "Physique"), ("G-02", "Physique"), ("G-03", "Physique"),
        ("G-04", "Génie Mécanique"), ("G-05", "Génie Mécanique"), ("G-13", "Génie Mécanique"),
        ("G-15", "Génie Mécanique"), ("G-16", "Génie Mécanique"), ("G-17", "Génie Mécanique"),
        ("G-19", "Génie Mécanique"), ("G-22", "Génie Mécanique"), ("G-23", "Génie Mécanique"),
        ("G-24", "Génie Mécanique"), ("G-28", "Génie Mécanique"), ("G-33", "Génie Mécanique"),
    ]:
        add(code, "td", "BLOC-G", "Bloc G (Mécanique)", 0 if code <= "G-10" else 1, dept, 42, (1, 0, 1, 1 if code <= "G-10" else 0, 1))

    # 10. Real Split Sciences Blocs: I, K, MI, S, SNV
    for code, dept in [
        ("I-02", "Électronique"), ("I-06", "Biologie"), ("I-11", "Physique"),
        ("I-12", "Physique"), ("I-13", "TC Sciences de la Matière"),
        ("I-14", "Sciences de la Mer"), ("I-15", "TC Sciences de la Matière"),
        ("I-16", "TC Sciences de la Matière"),
    ]:
        add(code, "td", "BLOC-I", "Bloc I (Sciences)", 1, dept, 44, (1, 0, 1, 0, 1))

    for num in [2, 3, 4, 5, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25]:
        add(f"K{num:02d}", "td", "BLOC-K", "Bloc K (Biologie)", 0 if num < 10 else 1, "Biologie", 40, (1, 0, 1, 1 if num < 10 else 0, 1))

    for num in [2, 3, 4, 5, 6, 7, 8, 9]:
        add(f"MI{num}", "td", "BLOC-MI", "Bloc MI (Maths)", 1, "Mathématiques" if num in (3, 7) else "TC SNV (2e année)", 42, (1, 0, 1, 0, 1))

    for num in [1, 3, 4, 5, 6, 10, 11, 12, 13, 14, 16, 18, 19, 20, 21, 22, 23, 26, 27, 28, 29, 30, 31, 32, 33, 36, 40, 41, 42, 44, 45, 46, 47, 51, 55, 56, 57, 59]:
        dept = "Architecture" if num in (10, 11, 12) else "Biochimie" if num in (23, 29, 30, 51, 59) else "TC SNV (1re année)"
        add(f"S-{num:02d}", "td", "BLOC-S", "Bloc S", 0 if num <= 15 else 1 if num <= 35 else 2, dept, 40, (1, 0, 1, 1 if num <= 15 else 0, 1))

    for num in [1, 2, 3, 4, 5, 7, 8, 10]:
        add(f"SNV{num:02d}", "td", "BLOC-SNV", "Bloc SNV (Sciences)", 0 if num <= 5 else 1, "TC SNV (1re année)" if num >= 7 else "Biochimie", 40, (1, 0, 1, 1 if num <= 5 else 0, 1))

    # 11. Teaching Labs & Computing Rooms
    for num in [1, 2, 3]:
        add(f"INFO-0{num}", "tp", "LAB", "Salles Info (TP)", 0, "Informatique", 30, (1, 1, 1, 1, 1))

    for num in [1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 18]:
        dept = "Génie des Procédés" if num in (4, 7, 8, 12, 13, 14) else "Électronique"
        add(f"LAB-{num:02d}", "tp", "LAB", "Laboratoires Pédagogiques", 0 if num <= 6 else 1, dept, 26, (1 if num <= 4 else 0, 0, 1, 1 if num <= 6 else 0, 1))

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
        ("LABO-40", "Chimie", "Laboratoires Chimie"), ("LABO-MDS", "Génie Civil", "Laboratoires GC"),
        ("LABO-MDC-1", "Génie Civil", "Laboratoires GC"), ("LABO-MDC-2", "Génie Civil", "Laboratoires GC"),
        ("LABO-MDF", "Génie Mécanique", "Laboratoires Mécanique"), ("LABO-THERM", "Génie Mécanique", "Laboratoires Mécanique"),
        ("LABO-API", "Électronique", "Laboratoires Électronique"), ("LABO-GC", "Architecture", "Atelier Architecture"),
        ("LABO-GEO", "Géologie", "Laboratoires Géologie"),
        ("LABO-HISTO", "Biologie", "Laboratoires Biologie"), ("LABO-PHYSIO", "Biologie", "Laboratoires Biologie"),
        ("LABO-LMRS", "Mathématiques", "Labo Recherche LMRS"), ("LABO-LRI", "Informatique", "Labo Recherche LRI"),
        ("LABO-LABGED", "Informatique", "Labo Recherche LABGED"), ("LABO-LASE", "Informatique", "Labo Recherche LASE"),
        ("LABO-LISCO", "Informatique", "Labo Recherche LISCO"), ("LABO-LRS", "Informatique", "Labo Recherche LRS"),
    ]:
        is_research = any(k in code for k in ("LRI", "LABGED", "LASE", "LISCO", "LRS", "LMRS"))
        add(code, "labo" if is_research else "tp", "LAB", bloc, 1, dept, 24, (1 if "LRI" in code else 0, 1 if "LRI" in code else 0, 1, 0, 1))

    # 12. Central Campus Facilities
    add("REU-CRSICT", "reunion", "BLOC-CENTRAL", "Pôle Central (CRSICT)", 1, "CRSICT", 18, (1, 1, 1, 1, 1))
    add("REU-INCUB", "reunion", "BLOC-CENTRAL", "Pôle Central (Incubateur)", 0, "L'Incubateur UBMA", 20, (1, 1, 1, 1, 1))
    add("VIS-MIA", "visio", "BLOC-CENTRAL", "Maison de l'IA (MIA)", 1, "Maison de l'IA (MIA)", 28, (1, 1, 1, 1, 1))
    add("VIS-BU", "visio", "BLOC-CENTRAL", "Bibliothèque Centrale", 1, "Bibliothèque Centrale Sidi Amar", 24, (1, 1, 1, 1, 1))
    add("SPORT-SA-01", "sport", "BLOC-CENTRAL", "Complexe Sportif Sidi Amar", 0, "Activités Sportives Sidi Amar", 60, (0, 0, 0, 1, 1))

    return rooms
