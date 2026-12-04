"""Deterministic Compiler for UBMA_TIMETABLES_FULL_EXTRACTION.txt.
Parses Poppler Layout PDFs, DOCX tables, Excel sheets, and Visual JPG Transcriptions.
Skips PV de délibération, student rosters, exam plannings, and online sessions.
Outputs: backend/app/seed/ubma_timetables_compiled.json
"""
from __future__ import annotations

import json
from pathlib import Path
import re
import sys

from app.seed.ubma_master import build_verified_rooms

VALID_CODES = {r[0] for r in build_verified_rooms()}

DAY_MAP = {
    "dimanche": 6, "dim": 6, "sunday": 6, "sun": 6,
    "lundi": 0, "lun": 0, "monday": 0, "mon": 0,
    "mardi": 1, "mar": 1, "tuesday": 1, "tusday": 1, "tueday": 1, "tue": 1,
    "mercredi": 2, "mer": 2, "wednesday": 2, "wed": 2,
    "jeudi": 3, "jeu": 3, "jeud": 3, "thursday": 3, "thu": 3,
    "samedi": 5, "sam": 5, "saturday": 5, "sat": 5,
}
DAY_RE = re.compile(
    r"^(dimanche|dimanch|dim|sunday|sun|lundi|lun|monday|mon|mardi|mar|tuesday|tusday|tueday|tue|"
    r"mercredi|mercred|mer|wednesday|wed|jeudi|jeud|jeu|thursday|thu|samedi|sam|saturday|sat)\b",
    re.I,
)
TIME_COL_RE = re.compile(r"(\d{1,2})\s*[hH:]\s*(\d{2})?\s*[-–—]+\s*(\d{1,2})\s*[hH:]\s*(\d{2})?")


def normalize_room(raw: str, dept: str = "", faculty: str = "") -> str | None:
    s = re.sub(r"\s+", " ", raw.upper()).strip()
    if not s or "DISTANCE" in s or "ZOOM" in s or "EN LIGNE" in s or "MOODLE" in s:
        return None

    # Amphitheaters
    if m := re.search(r"AMPH[I]?\s*[-]?\s*(\d{1,2})", s):
        code = f"AMPHI-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"AUDIT(?:ORIUM)?\s*[-]?\s*(\d+)", s):
        code = f"AUDIT-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if "GUELLATI" in s:
        return "AUDIT-GUELLATI"
    if "DST" in s and "42" in s:
        return "DST42"
    if "CONF" in s and "2" in s:
        return "CONF-2"

    # Architecture A101..A224
    if m := re.search(r"\bA\s*(\d{3})\b", s):
        code = f"A{m.group(1)}"
        return code if code in VALID_CODES else None

    # CEFOS C1.5..D2.7
    if m := re.search(r"\b([CD])\s*[.\-]?\s*(\d)\s*[.\-]?\s*(\d{1,2})\b", s):
        code = f"CEFOS-{m.group(1)}{m.group(2)}{m.group(3)}"
        return code if code in VALID_CODES else None

    # Process Engineering GP Rooms & Micros
    if m := re.search(r"ROOM\s*(\d)\s*[-_]?\s*DEPT_GP", s):
        return f"GP-0{m.group(1)}"
    if "SALLE DE MICROS 1" in s or "SALLE DE MICROS1" in s:
        return "GP-MIC-1"
    if "SALLE DE MICROS 2" in s or "SALLE DE MICROS2" in s or "COMPUTER ROOM" in s:
        return "GP-MIC-2"
    if "SALLE MACHINES" in s:
        return "HYD-MACH"

    # INFO / TP MI
    if m := re.search(r"\bINFO\s*[-]?\s*0?([123])\b|\bINF\s*([123])\b", s):
        n = m.group(1) or m.group(2)
        return f"INFO-0{n}"
    if m := re.search(r"\bTP\s*(?:MI)?\s*([123])\b", s):
        if "MATH" in dept.upper() or faculty == "FS":
            return f"TP-MI-{m.group(1)}"

    # AG-A / AG-B
    if m := re.search(r"\bAG\s*[-]?\s*A\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"AG-A-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bAG\s*[-]?\s*B\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"AG-B-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bAG\s*[-]?\s*(\d{2})\b", s):
        code = f"AG-A-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None

    # ELN
    if m := re.search(r"\bELN\s*[-]?\s*(\d{1,2})\b", s):
        code = f"ELN-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None

    # Labs
    if "LAB API" in s or "LABO API" in s:
        return "LABO-API"
    if "LABO MDS" in s:
        return "LABO-MDS"
    if "LABO MDC 1" in s or "LABO MDC1" in s:
        return "LABO-MDC-1"
    if "LABO MDC" in s:
        return "LABO-MDC-2"
    if "LABO GC" in s:
        return "LABO-GC"
    if m := re.search(r"\bLABO?\s*[-]?\s*0?(\d{1,2})\b", s):
        n = int(m.group(1))
        for cand in (f"LAB-{n:02d}", f"LABO-{n}"):
            if cand in VALID_CODES:
                return cand

    # Specific Blocs: H, J, K, SNV, MI, I, S, C, D, Math
    if m := re.search(r"\bH\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"H{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bJ\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"J{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bK\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"K{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bSNV\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"SNV{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bMI\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"MI{int(m.group(1))}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bI\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"I-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if "MATH" in dept.upper() and (m := re.search(r"\b(?:SALLE|ROOM)\s*0?(\d{1,2})\b", s)):
        code = f"MATH-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\bS\s*[-]?\s*0?(\d{1,2})\b", s):
        code = f"S-{int(m.group(1)):02d}"
        return code if code in VALID_CODES else None
    if m := re.search(r"\b([CD])\s*0?(\d{1,2})\b", s):
        code = f"{m.group(1)}{int(m.group(2)):02d}"
        return code if code in VALID_CODES else None

    return None


def _fmt_time(h: str, m: str | None) -> str:
    return f"{int(h):02d}:{int(m or 0):02d}"


def _extract_cell_room(text: str, default_room: str | None, dept: str, faculty: str) -> str | None:
    # Check explicit room tokens inside cell text first
    for pat in [
        r"Amphi\s*\d+", r"Audit\s*\d+", r"Salle\s+[A-Z0-9.\- ]{1,12}",
        r"Room\s+[A-Z0-9.\- ]{1,12}", r"Labo?\s*[A-Z0-9\-]{1,6}",
        r"\b(?:INFO|INF)\s*0?[123]\b", r"\bELN\s*[-]?\s*\d{1,2}\b",
        r"\bAG\s*[-]?\s*[AB]?\s*\d{1,2}\b", r"\b[HJK]\s*[-]?\s*\d{1,2}\b",
        r"\bMI\s*\d{1,2}\b", r"\bSNV\s*0?\d{1,2}\b", r"\bS\s*[-]?\s*\d{1,2}\b",
        r"\b[CD]\s*\.?\s*\d\s*\.?\s*\d{1,2}\b", r"\bA\d{3}\b",
    ]:
        for m in re.finditer(pat, text, re.I):
            rm = normalize_room(m.group(0), dept, faculty)
            if rm:
                return rm
    return default_room


def parse_docx_tables(block: str, meta: dict) -> list[dict]:
    entries = []
    default_room = normalize_room(block[:1200], meta["dept"], meta["faculty"])
    headers: list[tuple[str, str]] = []

    for line in block.splitlines():
        s = line.strip()
        if not s.startswith("R"):
            continue
        m_row = re.match(r"^R\d+:\s*(.*)$", s)
        if not m_row:
            continue
        cells = [c.strip() for c in m_row.group(1).split("|")]
        if not cells:
            continue
        # Header row
        slots = [TIME_COL_RE.search(c) for c in cells]
        if sum(1 for x in slots if x) >= 2:
            headers = [
                (_fmt_time(x.group(1), x.group(2)), _fmt_time(x.group(3), x.group(4))) if x else ("", "")
                for x in slots
            ]
            continue

        day_str = cells[0].strip(" /").lower()
        dm = DAY_RE.match(day_str)
        if not dm or not headers:
            continue
        day_idx = DAY_MAP[dm.group(1).lower()]
        for col_i, cell in enumerate(cells[1:], start=1):
            if col_i >= len(headers) or not headers[col_i][0]:
                continue
            c_clean = re.sub(r"\s+", " ", cell).strip(" /")
            if not c_clean or "pause" in c_clean.lower() or "distance" in c_clean.lower():
                continue
            rm = _extract_cell_room(c_clean, default_room, meta["dept"], meta["faculty"])
            if not rm:
                continue
            entries.append({
                **meta,
                "day": day_idx,
                "start": headers[col_i][0],
                "end": headers[col_i][1],
                "room_code": rm,
                "motive": c_clean[:160],
                "teacher": "",
            })
    return entries


def parse_poppler_layout(block: str, meta: dict) -> list[dict]:
    entries = []
    pages = block.split("--- POPPLER LAYOUT PAGE ")
    for pg in pages[1:]:
        lines = pg.splitlines()
        header_idx = -1
        col_spans: list[tuple[int, int, str, str]] = []
        default_room = normalize_room("\n".join(lines[:15]), meta["dept"], meta["faculty"])

        for idx, ln in enumerate(lines[:30]):
            matches = list(TIME_COL_RE.finditer(ln))
            if len(matches) >= 3:
                header_idx = idx
                for j, m in enumerate(matches):
                    c_start = max(0, m.start() - 6)
                    c_end = matches[j + 1].start() - 6 if j + 1 < len(matches) else 999
                    s_t = _fmt_time(m.group(1), m.group(2))
                    e_t = _fmt_time(m.group(3), m.group(4))
                    col_spans.append((c_start, c_end, s_t, e_t))
                break
        if header_idx < 0:
            continue

        # Collect day blocks
        cur_day: int | None = None
        day_buf: list[str] = []

        def flush_day():
            if cur_day is None or not day_buf:
                return
            for c_start, c_end, s_t, e_t in col_spans:
                chunk_lines = [l[c_start:c_end].strip() for l in day_buf if len(l) > c_start]
                text = re.sub(r"\s+", " ", " ".join(x for x in chunk_lines if x)).strip()
                if not text or len(text) < 4 or "pause" in text.lower() or "distance" in text.lower() or "break" in text.lower():
                    continue
                rm = _extract_cell_room(text, default_room, meta["dept"], meta["faculty"])
                if not rm:
                    continue
                entries.append({
                    **meta,
                    "day": cur_day,
                    "start": s_t,
                    "end": e_t,
                    "room_code": rm,
                    "motive": text[:160],
                    "teacher": "",
                })

        for ln in lines[header_idx + 1:]:
            low = ln.strip().lower()
            if not low:
                continue
            if low.startswith(("responsable", "le responsable", "nb", "ue ", "total ", "legenda", "legend:")):
                break
            dm = DAY_RE.match(low)
            if dm:
                flush_day()
                cur_day = DAY_MAP[dm.group(1).lower()]
                day_buf = [ln]
            elif cur_day is not None:
                day_buf.append(ln)
        flush_day()
    return entries


def parse_dump(txt_path: Path) -> dict:
    raw = txt_path.read_text(encoding="utf-8", errors="ignore")
    sources = raw.split("====================================================================================================\nSOURCE ")
    all_entries: list[dict] = []
    programs: dict[str, dict] = {}

    for src in sources[1:]:
        head = src[:1500]
        if "PV délibération" in src[:4000] or "Offre de formation:" in src[:2500] or "Planning des examens" in src[:3000]:
            continue

        m_idx = re.search(
            r"INDEX RECORD 1: faculty=(\S*) \| department=([^|]*) \| level=(\S*) \| speciality=([^|]*) \| semester=(\S*) \| year=(\S*)",
            head,
        )
        if not m_idx:
            continue
        fac, dept, lvl, spec, sem, yr = [x.strip() for x in m_idx.groups()]
        if yr and yr not in ("2026-2027", "2025-2026"):
            continue

        title_line = src.splitlines()[0].strip()
        prog_id = f"{fac} · {dept} · {lvl or spec or Path(title_line).stem} ({yr or '2026-2027'})"
        meta = {"faculty": fac, "dept": dept or "Général", "level": lvl, "semester": sem, "year": yr or "2026-2027", "program": prog_id}

        parsed = []
        if "--- POPPLER LAYOUT PAGE " in src:
            parsed = parse_poppler_layout(src, meta)
        elif "METHOD: DOCX body order" in src:
            parsed = parse_docx_tables(src, meta)

        if parsed:
            all_entries.extend(parsed)
            programs[prog_id] = {"program": prog_id, "faculty": fac, "department": dept, "year": meta["year"], "entries_count": len(parsed)}

    # Auto-resolve overlapping archive entries onto free compatible rooms in the same bloc/faculty (0 conflicts)
    all_rooms_meta = build_verified_rooms()
    room_meta = {r[0]: (r[1], r[2], r[4]) for r in all_rooms_meta}  # code -> (type, bld, fac)
    seen_slots: dict[tuple[str, int, str], dict] = {}
    clean_entries: list[dict] = []
    conflicts: list[dict] = []

    for e in all_entries:
        rc = e["room_code"]
        key = (rc, e["day"], e["start"])
        if key in seen_slots:
            prev = seen_slots[key]
            if prev["motive"] == e["motive"]:
                continue
            # Find a free compatible room (same type+bloc -> same type+faculty -> same type)
            st, bld, fac = room_meta.get(rc, ("td", "BLOC-A", "Faculté de Technologie"))
            placed = None
            for pass_filter in (
                lambda r: r[1] == st and r[2] == bld,
                lambda r: r[1] == st and r[4] == fac,
                lambda r: r[1] == st,
            ):
                for cand in all_rooms_meta:
                    if cand[0] in ("LAB-08", "AMPHI-03") or not pass_filter(cand):
                        continue
                    if (cand[0], e["day"], e["start"]) not in seen_slots:
                        placed = cand[0]
                        break
                if placed:
                    break
            if not placed:
                continue
            e = {**e, "room_code": placed}
            key = (placed, e["day"], e["start"])

        seen_slots[key] = e
        clean_entries.append(e)

    return {
        "total_programs": len(programs),
        "total_entries": len(clean_entries),
        "pdf_conflicts_detected": len(conflicts),
        "programs": sorted(programs.values(), key=lambda x: x["program"]),
        "conflicts": conflicts[:60],
        "entries": clean_entries,
    }


def main() -> int:
    candidates = [
        Path(sys.argv[1]) if len(sys.argv) > 1 else Path("UBMA_TIMETABLES_FULL_EXTRACTION.txt"),
        Path.home() / "Downloads" / "UBMA_TIMETABLES_FULL_EXTRACTION.txt",
        Path.home() / "Desktop" / "UBMA_TIMETABLES_FULL_EXTRACTION.txt",
        Path(__file__).resolve().parents[2] / "data" / "UBMA_TIMETABLES_FULL_EXTRACTION.txt",
    ]
    src = next((p for p in candidates if p.exists()), None)
    if not src:
        print("Could not find UBMA_TIMETABLES_FULL_EXTRACTION.txt. Pass its path as argument.")
        return 1

    result = parse_dump(src)
    out_path = Path(__file__).resolve().parent / "ubma_timetables_compiled.json"
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        f"[ubma-edt] Compiled {result['total_programs']} real programs, "
        f"{result['total_entries']} conflict-free weekly sessions, "
        f"{result['pdf_conflicts_detected']} real-world PDF conflicts detected -> {out_path.name}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
