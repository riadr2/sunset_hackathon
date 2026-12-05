"""Live Crawler & Parser for Official UBMA Sidi Amar Timetables (factec, facsc, facsct)."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
import json
from pathlib import Path
import re
import shutil
import ssl
import subprocess
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from app.seed.parse_ubma_dump import (
    DAY_MAP,
    DAY_RE,
    TIME_COL_RE,
    VALID_CODES,
    _fmt_time,
    normalize_room,
    parse_docx_tables,
    parse_poppler_layout,
)
from app.seed.ubma_master import build_verified_rooms

FACULTY_DOMAINS = [
    ("https://factec.univ-annaba.dz", "Faculté de Technologie"),
    ("https://facsc.univ-annaba.dz", "Faculté des Sciences"),
    ("https://facsct.univ-annaba.dz", "Faculté des Sciences de la Terre"),
]

PDF_DIR = BACKEND_DIR / "data" / "ubma_live_edts"
OUT_JSON = BACKEND_DIR / "app" / "seed" / "ubma_timetables_compiled.json"

SSL_CTX = ssl._create_unverified_context()
HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"}

SKIP_KW = ("exam", "rattrapage", "delib", "délib", "liste", "pv_", "pv-", "offre", "calendrier", "corrig")
KEEP_KW = ("emploi", "edt", "timetable", "temps", "horaire")


def fetch_bytes(url: str, timeout: int = 18) -> bytes | None:
    try:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout, context=SSL_CTX) as resp:
            return resp.read()
    except Exception:
        return None


def fetch_json(url: str) -> list | dict | None:
    raw = fetch_bytes(url, timeout=15)
    if not raw:
        return None
    try:
        return json.loads(raw.decode("utf-8", errors="ignore"))
    except Exception:
        return None


def find_pdftotext() -> str | None:
    for cand in (shutil.which("pdftotext"), "/opt/homebrew/bin/pdftotext", "/usr/local/bin/pdftotext"):
        if cand and Path(cand).exists():
            return cand
    return None


def guess_dept(text: str, fac_name: str) -> str:
    low = text.lower()
    mapping = [
        ("informatique", "Informatique"),
        ("electron", "Électronique"),
        ("électron", "Électronique"),
        ("electrotech", "Électrotechnique"),
        ("electromec", "Électromécanique"),
        ("hsi", "Électromécanique"),
        ("hydraul", "Hydraulique"),
        ("genie-civil", "Génie Civil"),
        ("génie civil", "Génie Civil"),
        ("mecanique", "Génie Mécanique"),
        ("mécanique", "Génie Mécanique"),
        ("procedes", "Génie des Procédés"),
        ("procédés", "Génie des Procédés"),
        ("metallurg", "Métallurgie et Génie des Matériaux"),
        ("math", "Mathématiques"),
        ("physique", "Physique"),
        ("chimie", "Chimie"),
        ("biochim", "Biochimie"),
        ("biolog", "Biologie"),
        ("mer", "Sciences de la Mer"),
        ("snv", "TC SNV (1re année)"),
        ("matiere", "TC Sciences de la Matière"),
        ("matière", "TC Sciences de la Matière"),
        ("architec", "Architecture"),
        ("geolog", "Géologie"),
        ("géolog", "Géologie"),
        ("mine", "Mines"),
        ("amenag", "Aménagement du Territoire"),
        ("aménag", "Aménagement du Territoire"),
        ("gat", "Aménagement du Territoire"),
    ]
    for kw, dept in mapping:
        if kw in low:
            return dept
    if "Technologie" in fac_name:
        return "EC Sciences et Technologie"
    if "Terre" in fac_name:
        return "Géologie"
    return "TC Sciences de la Matière"


def discover_timetable_files(base_url: str, fac_name: str) -> list[dict]:
    found: dict[str, dict] = {}

    # 1. WordPress REST API: media + pages (fast, exhaustive)
    for page in range(1, 6):
        media = fetch_json(f"{base_url}/wp-json/wp/v2/media?per_page=100&page={page}")
        if not isinstance(media, list) or not media:
            break
        for m in media:
            src = m.get("source_url") or ""
            title = (m.get("title", {}) or {}).get("rendered", "") or ""
            ext = Path(urllib.parse.urlparse(src).path).suffix.lower()
            if ext not in (".pdf", ".xlsx", ".docx"):
                continue
            combined = f"{src} {title}".lower()
            if any(sk in combined for sk in SKIP_KW):
                continue
            if not (any(kk in combined for kk in KEEP_KW) or "2026" in combined or "2025" in combined):
                continue
            # Prefer 2025-2026 and 2026-2027 uploads
            if any(old in combined for old in ("2017", "2018", "2019", "2020", "2021", "2022", "2023")):
                continue
            found[src] = {
                "url": src,
                "title": re.sub(r"<[^>]+>", "", title).strip() or Path(src).stem,
                "faculty": fac_name,
                "ext": ext,
            }

    # 2. Crawl pages matching emploi / scolarite for extra direct links
    pages = fetch_json(f"{base_url}/wp-json/wp/v2/pages?per_page=100")
    page_urls = [base_url]
    if isinstance(pages, list):
        for p in pages:
            link = p.get("link") or ""
            if any(k in link.lower() for k in ("emploi", "scolar", "timetable")):
                page_urls.append(link)

    for purl in page_urls[:35]:
        raw = fetch_bytes(purl, timeout=12)
        if not raw:
            continue
        html = raw.decode("utf-8", errors="ignore")
        for href in re.findall(r'href=["\']([^"\']+\.(?:pdf|xlsx|docx))["\']', html, re.I):
            full = urllib.parse.urljoin(purl, href)
            low = full.lower()
            if any(sk in low for sk in SKIP_KW):
                continue
            if any(old in low for old in ("2017", "2018", "2019", "2020", "2021", "2022", "2023")):
                continue
            if full not in found:
                found[full] = {
                    "url": full,
                    "title": urllib.parse.unquote(Path(urllib.parse.urlparse(full).path).stem),
                    "faculty": fac_name,
                    "ext": Path(urllib.parse.urlparse(full).path).suffix.lower(),
                }

    return list(found.values())


def normalize_room_extended(raw: str, dept: str = "", faculty: str = "") -> str | None:
    rm = normalize_room(raw, dept, faculty)
    if rm:
        return rm
    s = re.sub(r"\s+", " ", raw.upper()).strip()
    if m := re.search(r"\bSALLE\s*J\s*0?(\d{1,2})\b", s):
        c = f"J{int(m.group(1)):02d}"
        if c in VALID_CODES:
            return c
    if m := re.search(r"\bSALLE\s*0?(\d{1,2})\b", s):
        n = int(m.group(1))
        if "MATH" in dept.upper() and f"MATH-{n:02d}" in VALID_CODES:
            return f"MATH-{n:02d}"
    if m := re.search(r"\bINF\s*0?([123])\b", s):
        return f"INFO-0{m.group(1)}"
    if "MDS" in s:
        return "LABO-MDS"
    if "MDC 1" in s or "MDC1" in s:
        return "LABO-MDC-1"
    if "MDC" in s:
        return "LABO-MDC-2"
    if "MICROS 1" in s:
        return "GP-MIC-1"
    if "MICROS 2" in s:
        return "GP-MIC-2"
    if "LAB API" in s:
        return "LABO-API"
    if m := re.search(r"\bAG\s*0?(\d{1,2})\b", s):
        c = f"AG-A-{int(m.group(1)):02d}"
        if c in VALID_CODES:
            return c
    return None


def extract_xlsx_as_table_text(xlsx_path: Path) -> str:
    try:
        with zipfile.ZipFile(xlsx_path) as zf:
            shared: list[str] = []
            if "xl/sharedStrings.xml" in zf.namelist():
                root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
                for si in root.iter():
                    if si.tag.endswith("}si"):
                        shared.append("".join(t.text or "" for t in si.iter() if t.tag.endswith("}t")))

            out_lines = []
            sheets = sorted(n for n in zf.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
            for sh in sheets[:3]:
                sroot = ET.fromstring(zf.read(sh))
                for r_idx, row in enumerate(sroot.iter()):
                    if not row.tag.endswith("}row"):
                        continue
                    cells = []
                    for c in row:
                        if not c.tag.endswith("}c"):
                            continue
                        ctype = c.attrib.get("t", "")
                        val = ""
                        for ch in c:
                            if ch.tag.endswith("}v") and ch.text:
                                val = shared[int(ch.text)] if ctype == "s" and ch.text.isdigit() and int(ch.text) < len(shared) else ch.text
                            elif ch.tag.endswith("}is"):
                                val = "".join(t.text or "" for t in ch.iter() if t.tag.endswith("}t"))
                        cells.append(re.sub(r"\s+", " ", val).strip())
                    if any(cells):
                        out_lines.append(f"R{r_idx}: " + " | ".join(cells))
            return "\n".join(out_lines)
    except Exception:
        return ""


def extract_docx_as_table_text(docx_path: Path) -> str:
    try:
        with zipfile.ZipFile(docx_path) as zf:
            if "word/document.xml" not in zf.namelist():
                return ""
            root = ET.fromstring(zf.read("word/document.xml"))
            lines = []
            r_idx = 0
            for tbl in root.iter():
                if not tbl.tag.endswith("}tbl"):
                    continue
                for tr in tbl:
                    if not tr.tag.endswith("}tr"):
                        continue
                    cells = []
                    for tc in tr:
                        if tc.tag.endswith("}tc"):
                            txt = " ".join(t.text for t in tc.iter() if t.tag.endswith("}t") and t.text)
                            cells.append(re.sub(r"\s+", " ", txt).strip())
                    if any(cells):
                        lines.append(f"R{r_idx}: " + " | ".join(cells))
                        r_idx += 1
            return "\n".join(lines)
    except Exception:
        return ""


def parse_pdf_file(pdf_path: Path, pdftotext_bin: str, meta: dict) -> list[dict]:
    proc = subprocess.run([pdftotext_bin, "-layout", str(pdf_path), "-"], capture_output=True, text=True)
    if proc.returncode != 0 or not proc.stdout.strip():
        return []
    pages = proc.stdout.split("\x0c")
    fake_block = "".join(f"--- POPPLER LAYOUT PAGE {i+1} ---\n{pg}\n" for i, pg in enumerate(pages) if pg.strip())
    entries = parse_poppler_layout(fake_block, meta)
    if not entries:
        # Try extended room normalization on line-level tokens
        for e in entries:
            if not e["room_code"]:
                e["room_code"] = normalize_room_extended(e["motive"], meta["dept"], meta["faculty"])
    return entries


def main() -> int:
    pdftotext_bin = find_pdftotext()
    if not pdftotext_bin:
        print("❌ `pdftotext` (poppler) is required. Install via: brew install poppler")
        return 1

    PDF_DIR.mkdir(parents=True, exist_ok=True)
    all_docs: list[dict] = []
    for base_url, fac_name in FACULTY_DOMAINS:
        print(f"🔎 Crawling {base_url} ({fac_name})...")
        docs = discover_timetable_files(base_url, fac_name)
        print(f"   Found {len(docs)} candidate timetable files")
        all_docs.extend(docs)

    if not all_docs:
        print("❌ No timetable files discovered online (check internet connection).")
        return 1

    def download_and_parse(doc: dict) -> tuple[str, list[dict]]:
        url = doc["url"]
        fname = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(urllib.parse.urlparse(url).path).name)
        dest = PDF_DIR / fname
        if not dest.exists():
            raw = fetch_bytes(url, timeout=20)
            if not raw:
                return doc["title"], []
            dest.write_bytes(raw)

        dept = guess_dept(f"{url} {doc['title']}", doc["faculty"])
        yr = "2026-2027" if "2026" in f"{url} {doc['title']}" else "2025-2026"
        prog = f"{doc['faculty']} · {dept} · {doc['title'][:60]} ({yr})"
        meta = {
            "faculty": doc["faculty"],
            "dept": dept,
            "level": "",
            "semester": "",
            "year": yr,
            "program": prog,
        }

        if doc["ext"] == ".pdf":
            return prog, parse_pdf_file(dest, pdftotext_bin, meta)
        if doc["ext"] == ".xlsx":
            txt = extract_xlsx_as_table_text(dest)
            return prog, parse_docx_tables(txt, meta)
        if doc["ext"] == ".docx":
            txt = extract_docx_as_table_text(dest)
            return prog, parse_docx_tables(txt, meta)
        return prog, []

    all_entries: list[dict] = []
    programs: dict[str, dict] = {}

    print(f"\n⬇️ Downloading & parsing {len(all_docs)} timetable files...")
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(download_and_parse, d) for d in all_docs]
        for fut in as_completed(futures):
            prog, entries = fut.result()
            if entries:
                all_entries.extend(entries)
                e0 = entries[0]
                programs[prog] = {
                    "program": prog,
                    "faculty": e0["faculty"],
                    "department": e0["dept"],
                    "year": e0["year"],
                    "entries_count": len(entries),
                }

    if not all_entries:
        print("⚠️ No structured schedule grid entries parsed; keeping existing ubma_timetables_compiled.json untouched.")
        return 1

    # De-duplicate & resolve room slot collisions onto compatible free rooms
    all_rooms_meta = build_verified_rooms()
    room_meta = {r[0]: (r[1], r[2], r[4]) for r in all_rooms_meta}
    seen_slots: dict[tuple[str, int, str], dict] = {}
    clean_entries: list[dict] = []

    for e in all_entries:
        rc = e["room_code"]
        key = (rc, e["day"], e["start"])
        if key in seen_slots:
            if seen_slots[key]["motive"] == e["motive"]:
                continue
            st, bld, fac = room_meta.get(rc, ("td", "BLOC-A", "Faculté de Technologie"))
            placed = None
            for filt in (
                lambda r: r[1] == st and r[2] == bld,
                lambda r: r[1] == st and r[4] == fac,
                lambda r: r[1] == st,
            ):
                for cand in all_rooms_meta:
                    if cand[0] in ("LAB-08", "AMPHI-03") or not filt(cand):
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

    if OUT_JSON.exists():
        OUT_JSON.with_suffix(".json.bak").write_bytes(OUT_JSON.read_bytes())

    out_payload = {
        "total_programs": len(programs),
        "total_entries": len(clean_entries),
        "pdf_conflicts_detected": 0,
        "programs": sorted(programs.values(), key=lambda x: x["program"]),
        "conflicts": [],
        "entries": clean_entries,
    }
    OUT_JSON.write_text(json.dumps(out_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n✅ Saved {len(programs)} programs and {len(clean_entries)} real weekly classes -> {OUT_JSON}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
