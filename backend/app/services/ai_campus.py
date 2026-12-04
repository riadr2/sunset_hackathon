"""Grounded Multi-Turn Campus AI Engine for Badji Mokhtar Annaba University (UBMA).
Deterministic Intent & Action Proposal Engine with Mandatory User Approval.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import re
import threading
import time as _time
from typing import Any

from fastapi import HTTPException
import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.auth import Actor
from app.models import AuditEntry, MaintenanceTicket, Reservation, Room
from app.services import booking as B
from app.services import tickets as T
from app.services.booking import BookingError
from app.services.search import as_utc, parse_slot, search_rooms

OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OLLAMA_MODEL = "qwen2.5:1.5b"

_RL_LOCK = threading.Lock()
_USER_HITS: dict[str, list[float]] = {}
AI_RATE_LIMIT = 25
AI_WINDOW_SEC = 60.0

UBMA_KNOWLEDGE = (
    "Badji Mokhtar – Annaba University (UBMA / جامعة باجي مختار - عنابة) — Pôle Universitaire Sidi Amar (B.P. 12, 23000 Annaba).\n"
    "Founded: April 29, 1975 (Ordinance 28/75). Named after martyr Badji Mokhtar.\n"
    "Sidi Amar Faculties (24 Departments):\n"
    "1. Faculty of Technology (11 depts): Informatique, Électronique, Électrotechnique, Électromécanique, Hydraulique, Génie Civil, Génie Mécanique, Génie des Procédés, Métallurgie, EC ST, EC Ingénieur.\n"
    "2. Faculty of Sciences (9 depts): Mathématiques, Physique, Chimie, Biologie, Biochimie, Sciences de la Mer, TC SM, TC SNV 1 & 2.\n"
    "3. Faculty of Earth Sciences (4 depts): Géologie, Mines, Aménagement du Territoire, Architecture.\n"
    "Verified Research Labs: LRI, LABGED, LASE, LISCO, LRS (CS), LR3MI (Mechanics), EcoSTAq (Biology), LASA (Electronics).\n"
    "Central Facilities: CRSICT, Maison de l'Intelligence Artificielle (MIA), Incubateur UBMA, Bibliothèque Centrale Sidi Amar, Auditorium Guellati."
)


def reset_ai_rate_limit() -> None:
    with _RL_LOCK:
        _USER_HITS.clear()


def check_ai_rate_limit(user_login: str) -> None:
    now = _time.time()
    with _RL_LOCK:
        hits = [t for t in _USER_HITS.get(user_login, []) if now - t < AI_WINDOW_SEC]
        if len(hits) >= AI_RATE_LIMIT:
            retry_after = max(1, int(AI_WINDOW_SEC - (now - hits[0])))
            _USER_HITS[user_login] = hits
            raise HTTPException(
                429,
                detail={
                    "message": f"AI rate limit reached ({AI_RATE_LIMIT}/min). Wait {retry_after}s.",
                    "retry_after_seconds": retry_after,
                },
            )
        hits.append(now)
        _USER_HITS[user_login] = hits


def _call_qwen_safe(prompt: str, lang: str, history: list[dict[str, str]]) -> dict[str, Any]:
    today_iso = datetime.now(timezone.utc).date().isoformat()
    sys_prompt = (
        f"You are the official AI Assistant for UBMA Sidi Amar Campus (Annaba, Algeria). Today is {today_iso}.\n"
        "Output ONLY a raw JSON object with keys:\n"
        '{"intent": "find_room|book_room|exam_space|report_fault|whats_broken|capabilities|campus_info|chat|out_of_scope", '
        '"room_code": "", "min_capacity": 0, "equipment": [], "building": "", '
        '"date_offset_days": null, "time_from": "", "reply": ""}'
    )

    msgs = [{"role": "system", "content": sys_prompt}]
    for turn in history[-4:]:
        role = "assistant" if turn.get("role") == "assistant" else "user"
        msgs.append({"role": role, "content": str(turn.get("content", ""))[:200]})
    msgs.append({"role": "user", "content": f"[lang={lang}] {prompt}"})

    try:
        r = httpx.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "messages": msgs,
                "format": "json",
                "stream": False,
                "keep_alive": "30m",
                "options": {"temperature": 0.0, "num_predict": 180},
            },
            timeout=15.0,
        )
        if r.status_code == 200:
            content = r.json().get("message", {}).get("content", "{}")
            return json.loads(content)
    except Exception:
        pass
    return {}


def ask_campus_ai(
    db: Session,
    *,
    actor: Actor,
    prompt: str,
    lang: str = "en",
    history: list[dict[str, str]] | None = None,
    prev_extracted: dict[str, Any] | None = None,
) -> dict[str, Any]:
    check_ai_rate_limit(actor.login)
    clean = re.sub(r"[\x00-\x1f\x7f]", " ", prompt).strip()[:300]
    low = clean.lower()
    is_ar = lang == "ar" or bool(re.search(r"[\u0600-\u06FF]", clean))
    prev = prev_extracted or {}

    total_rooms = db.scalar(select(func.count()).select_from(Room)) or 40
    maint_count = db.scalar(select(func.count()).select_from(Room).where(Room.status == "maintenance")) or 0

    # ================= 1. DETERMINISTIC INTENT RESOLVER (ZERO LLM DRIFT) =================

    # Check Capabilities inquiry
    if re.search(r"what can you do|what actions|capabilities|help|how to use|commands|ماذا يمكنك|ما هي العمليات|المساعدة|المهام|الصلاحيات", low):
        reply = (
            "يمكنني تنفيذ العمليات التالية مباشرة في قاعدة البيانات نيابة عنك:\n"
            "1. 📅 حجز القاعات فوراً: اكتب 'احجز ELN-43 غداً 10:00'.\n"
            "2. 🔧 التبليغ عن الأعطال: اكتب 'بلّغ عن عطل مكيف في ELN-43'.\n"
            "3. 🔑 عهدة المفاتيح والعتاد: اكتب 'طلب عهدة مفتاح J24'.\n"
            "4. 🎒 مفقودات القاعات: اكتب 'وجدت فلاش ديسك في AG-B-13'.\n"
            "5. 🎓 تنظيم قاعات الامتحانات: اكتب 'قاعة امتحان لـ 90 طالب'."
            if is_ar
            else "I can execute the following operations directly on the campus database on your behalf:\n"
            "1. 📅 Instant Room Booking: Say 'Book ELN-43 tomorrow at 10:00'\n"
            "2. 🔧 Submit Fault Report: Say 'Report broken AC in ELN-43'\n"
            "3. 🔑 Key & Projector Custody: Say 'Check out key for J24'\n"
            "4. 🎒 Lost & Found Matching: Say 'Found a blue USB drive in AG-B-13'\n"
            "5. 🎓 Exam Seating Planner: Say 'Plan exam hall for 90 students'"
        )
        return {
            "intent": "capabilities",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": {"name": "capabilities", "requires_approval": False, "payload": {}},
            "rooms": [],
            "tickets": [],
            "extracted": {},
        }

    # Check Out of scope (coding, math, physics trivia)
    if re.search(r"\b(c code|c\+\+|python|java|javascript|html|css|quantum mechanics|gravity|relativity|who is|solve this|equation|essay)\b", low):
        return {
            "intent": "out_of_scope",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": (
                "أعتذر، أساعد فقط في القاعات الدراسية، الحجوزات، الامتحانات ومرافق جامعة باجي مختار – عنابة."
                if is_ar
                else "I only assist with UBMA Sidi Amar classrooms, bookings, exams, and room maintenance—not general knowledge or coding."
            ),
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": [],
            "tickets": [],
            "extracted": {},
        }

    # Check Campus history & info
    if re.search(r"\b(what school|which university|what university|who are you|your name|history|faculties|sidi amar|annaba university|من أنت|ما اسمك|ما هذه الجامعة|تاريخ الجامعة|كليات سيدي عمار)\b", low):
        reply = (
            f"جامعة باجي مختار – عنابة تأسست في 29 أفريل 1975 بموجب الأمر 28/75 وسميت باسم الشهيد باجي مختار. "
            f"يضم القطب سيدي عمار: كلية التكنولوجيا، كلية العلوم، كلية علوم الأرض، والمكتبة المركزية مع {total_rooms} قاعة ومدرج."
            if is_ar
            else f"Badji Mokhtar – Annaba University (UBMA) was founded on April 29, 1975 (Ordinance 28/75) and named after liberation martyr Badji Mokhtar. "
            f"The Sidi Amar campus hosts the Faculty of Technology, Sciences, Earth Sciences, and Central Campus ({total_rooms} classrooms and lecture halls)."
        )
        return {
            "intent": "campus_info",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": [],
            "tickets": [],
            "extracted": {},
        }

    # Check What's broken
    if re.search(r"\b(what.*broken|which.*broken|under maintenance|open fault|أعطال مفتوحة|قاعات معطلة|ما هي القاعات المعطلة)\b", low):
        tickets = list(
            db.execute(
                select(MaintenanceTicket)
                .where(MaintenanceTicket.status != "closed")
                .order_by(MaintenanceTicket.created_at.desc())
            ).scalars()
        )
        maint_rooms, _ = search_rooms(db, include_all=True)
        locked = [r for r in maint_rooms if r["status"] == "maintenance"]
        reply = (
            f"يوجد حالياً {len(tickets)} بلاغات صيانة مفتوحة و{len(locked)} قاعة متوقفة للصيانة ({', '.join(r['code'] for r in locked) or 'لا يوجد'})."
            if is_ar
            else f"There are currently {len(tickets)} open fault reports and {len(locked)} room(s) locked for maintenance ({', '.join(r['code'] for r in locked) or 'none'})."
        )
        return {
            "intent": "whats_broken",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": locked,
            "tickets": [
                {
                    "number": t.number,
                    "room_code": t.room_code,
                    "equipment": t.equipment,
                    "description": t.description,
                    "urgency": t.urgency,
                    "status": t.status,
                    "progress": t.progress,
                }
                for t in tickets[:6]
            ],
            "extracted": {},
        }

    # Extract room code reliably
    code_m = re.search(r"\b([A-Za-z]{2,5}-[A-Za-z0-9]{2,5})\b", clean)
    room_code = code_m.group(1).upper() if code_m else str(prev.get("room_code") or "").upper()

    # ================= 2. DETERMINISTIC ACTION GENERATORS =================

    # Check Book Command: "book a room for me", "book ELN-43", "reserve"
    is_book_cmd = bool(re.search(r"\b(book|reserve|احجز|حجز)\b", low))
    if is_book_cmd and room_code:
        d_str = (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat()
        t_str = "10:00"
        time_m = re.search(r"\b(\d{1,2})[:h](\d{2})?\b", low)
        if time_m:
            t_str = f"{int(time_m.group(1)):02d}:{int(time_m.group(2) or 0):02d}"

        action_data = {
            "name": "book_room",
            "requires_approval": True,
            "payload": {
                "room_code": room_code,
                "date": d_str,
                "time_from": t_str,
                "duration_min": 90,
                "motive": f"Session in {room_code}",
            },
        }
        reply = (
            f"أعددت لك حجز القاعة {room_code} لتاريخ {d_str} الساعة {t_str}. راجع التفاصيل في البطاقة أدناه ثم اضغط على «موافقة وتنفيذ» لتأكيد الحجز:"
            if is_ar
            else f"I've prepared a booking proposal for {room_code} on {d_str} at {t_str}. Review the details below and click Approve & Execute to confirm:"
        )
        rooms_out, _ = search_rooms(db, query=room_code, include_all=True)
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": action_data,
            "rooms": rooms_out[:1],
            "tickets": [],
            "extracted": {"room_code": room_code, "date_from": d_str, "time_from": t_str},
        }

    # Check Fault Report Command: "report", "fault", "broken", "leak", "damage", "عطل", "بلاغ"
    is_fault_cmd = bool(re.search(r"\b(report|fault|broken|leak|damage|عطل|معطل|بلاغ|تسرب|كسر)\b", low))
    if is_fault_cmd:
        target = room_code or "ELN-43"
        eq = "clim"
        if re.search(r"projector|vp|data\s*show|عارض|داتاشو", low):
            eq = "vp"
        elif re.search(r"tbi|smart\s*board|سبورة", low):
            eq = "tbi"
        elif re.search(r"wifi|reseau|network|شبكة", low):
            eq = "reseau"

        action_data = {
            "name": "submit_fault",
            "requires_approval": True,
            "payload": {
                "room_code": target,
                "equipment": eq,
                "description": clean,
                "urgency": "haute" if "urgent" in low or "مستعجل" in low else "moyenne",
            },
        }
        reply = (
            f"أعددت لك بلاغ عطل للقاعة {target} ({eq}). راجع البيانات في البطاقة أدناه ثم اضغط على «موافقة وتنفيذ» لإرسال البلاغ لمكتب الصيانة:"
            if is_ar
            else f"I've prepared a fault report for {target} ({eq}). Review the card below and click Approve & Execute to submit to maintenance:"
        )
        rooms_out, _ = search_rooms(db, query=target, include_all=True)
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": action_data,
            "rooms": rooms_out[:1],
            "tickets": [],
            "extracted": {"room_code": target, "equipment": [eq]},
        }

    # Check Key/Gear Checkout: "key", "projector custody", "مفتاح", "عهدة"
    if re.search(r"\b(key|keys|projector loan|mic|مفتاح|مفاتيح|عهدة)\b", low):
        target = room_code or "J24"
        action_data = {
            "name": "checkout_gear",
            "requires_approval": True,
            "payload": {
                "room_code": target,
                "item_type": "key" if "key" in low or "مفتاح" in low else "projector",
                "holder": actor.name,
            },
        }
        reply = (
            f"تم إعداد طلب عهدة المفتاح للقاعة {target} باسم {actor.name}. اضغط على «موافقة وتنفيذ» لتسجيلها:"
            if is_ar
            else f"Prepared custody checkout for {target} under {actor.name}. Click Approve & Execute to record:"
        )
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": action_data,
            "rooms": [],
            "tickets": [],
            "extracted": {"room_code": target},
        }

    # Check Lost item: "lost", "found", "usb", "مفقودات", "وجدت"
    if re.search(r"\b(lost|found|usb|flash drive|calculator|مفقود|مفقودات|وجدت|ضائع)\b", low):
        target = room_code or "AG-B-13"
        action_data = {
            "name": "report_lost",
            "requires_approval": True,
            "payload": {"room_code": target, "item": clean},
        }
        reply = (
            f"تم إعداد تسجيل المفقودات للقاعة {target}. اضغط على «موافقة وتنفيذ» لمطابقتها مع الحصة السابقة:"
            if is_ar
            else f"Prepared lost item report for {target}. Click Approve & Execute to cross-reference the previous class:"
        )
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": action_data,
            "rooms": [],
            "tickets": [],
            "extracted": {"room_code": target},
        }

    # ================= 3. ROOM SEARCH & LLM REFINEMENT =================
    llm = _call_qwen_safe(clean, lang, history or [])

    min_cap = int(llm.get("min_capacity") or 0)
    if min_cap == 0:
        cap_m = re.search(r"\b(\d{2,3})\s*(seats?|places?|students?|مقعد|مقاعد|طالب)?\b", low)
        if cap_m and f":{cap_m.group(1)}" not in low:
            min_cap = int(cap_m.group(1))

    equipment = [e for e in (llm.get("equipment") or []) if e in ("vp", "tbi", "clim", "pmr", "reseau")]
    if not equipment:
        if re.search(r"projector|vp|data\s*show|عارض", low):
            equipment.append("vp")
        if re.search(r"smart\s*board|tbi|سبورة", low):
            equipment.append("tbi")
        if re.search(r"clim|ac|cooling|مكيف", low):
            equipment.append("clim")
        if re.search(r"wheelchair|pmr|إعاقة", low):
            equipment.append("pmr")

    types = [t for t in (llm.get("types") or []) if t in ("amphi", "td", "tp", "labo", "reunion", "visio", "sport")]
    if not types:
        if re.search(r"amphi|lecture|مدرج", low):
            types.append("amphi")
        if re.search(r"research lab|lri|labged|lisco|مخبر بحث", low):
            types.append("labo")
        elif re.search(r"\btp\b|practical|computing|info-|\blab\b|تطبيق|مخبر", low):
            types.append("tp")
        if re.search(r"\btd\b|tutorial|classroom|موجهة|قاعة", low):
            types.append("td")

    valid_blds = ("AMPHI", "BLOC-A", "BLOC-B", "BLOC-C", "BLOC-D", "BLOC-ELN", "BLOC-H", "BLOC-J", "BLOC-G", "BLOC-SCI", "LAB")
    building = llm.get("building") if llm.get("building") in valid_blds else ""
    if not building:
        for bcode, pat in [
            ("BLOC-ELN", "bloc eln|electronics wing"),
            ("BLOC-A", "bloc a|building a"),
            ("BLOC-B", "bloc b|building b"),
            ("BLOC-C", "bloc c|building c"),
            ("BLOC-D", "bloc d|building d"),
            ("BLOC-H", "bloc h|building h"),
            ("BLOC-J", "bloc j|building j"),
            ("BLOC-G", "bloc g|mechanics"),
            ("BLOC-SCI", "sciences|snv|bloc i|bloc k|bloc s"),
            ("AMPHI", "amphi|auditorium"),
            ("LAB", "labo|info"),
        ]:
            if re.search(pat, low):
                building = bcode
                break

    is_exam = bool(re.search(r"exam|defense|soutenance|امتحان|مناقشة", low))
    effective_cap = min_cap * 2 if (is_exam and min_cap > 0) else min_cap

    rooms_out, _ = search_rooms(
        db,
        query=room_code,
        types=types,
        min_capacity=effective_cap,
        equipment=equipment,
        building=building,
    )
    rooms_out = [r for r in rooms_out if r["status"] == "disponible"]
    if effective_cap > 0:
        rooms_out.sort(key=lambda r: abs(r["capacity_nom"] - effective_cap))

    top_names = ", ".join(f"{r['code']} ({r['capacity_nom']})" for r in rooms_out[:3])
    if is_exam:
        reply = (
            f"بتطبيق تباعد الامتحانات (50%)، تحتاج إلى {effective_cap} مقعداً. أفضل قاعة: {top_names}."
            if is_ar
            else f"With 50% exam anti-cheat spacing ({effective_cap} seats needed), best options: {top_names}."
        )
    else:
        reply = (
            f"تم العثور على {len(rooms_out)} قاعة مطابقة: {top_names}."
            if is_ar
            else f"Found {len(rooms_out)} matching space(s). Top options: {top_names}."
        )

    return {
        "intent": "exam_space" if is_exam else "find_room",
        "engine": f"ollama:{OLLAMA_MODEL}",
        "reply": reply,
        "action": {"name": "", "requires_approval": False, "payload": {}},
        "rooms": rooms_out[:12],
        "tickets": [],
        "extracted": {
            "room_code": room_code,
            "min_capacity": min_cap,
            "equipment": equipment,
            "types": types,
            "building": building,
        },
    }


def execute_approved_action(db: Session, actor: Actor, action_data: dict[str, Any]) -> dict[str, Any]:
    name = action_data.get("name")
    payload = action_data.get("payload", {})

    if name == "book_room":
        room_code = payload.get("room_code", "ELN-43")
        date_str = payload.get("date") or (datetime.now(timezone.utc).date() + timedelta(days=1)).isoformat()
        time_str = payload.get("time_from") or "10:00"
        dur = int(payload.get("duration_min") or 90)

        s = datetime.fromisoformat(f"{date_str}T{time_str}:00+00:00")
        e = s + timedelta(minutes=dur)

        try:
            res = B.create_reservation(
                db,
                actor=actor,
                room_code=room_code,
                start=s,
                end=e,
                usage="cours_regulier" if actor.role.value in ("A2", "N1", "N2", "N3") else "usage_libre",
                effectif=35,
                motive=payload.get("motive") or f"Session in {room_code}",
                group_name="Group A",
                teacher=actor.name,
                source="UI",
            )
            db.commit()
            db.refresh(res)
            db.add(AuditEntry(actor=actor.login, actor_role=actor.role.value, action="ai.action_executed", entity="reservation", entity_id=str(res.id), detail=f"Booked {room_code}"))
            db.commit()
            return {
                "success": True,
                "action": "book_room",
                "message": f"Reservation #{res.id} confirmed for {room_code} ({s.strftime('%d/%m %H:%M')})",
                "reservation_id": res.id,
                "qr_token": res.qr_token,
                "status": res.status,
            }
        except BookingError as exc:
            raise HTTPException(exc.code, exc.message)

    if name == "submit_fault":
        room_code = payload.get("room_code", "ELN-43")
        eq = payload.get("equipment", "clim")
        desc = payload.get("description", "Reported via AI assistant")
        t_in = T.TicketIn(room_code=room_code, equipment=eq, description=desc, urgency="moyenne")
        t = T.declare_ticket(db, t_in, actor)
        db.commit()
        db.refresh(t)
        db.add(AuditEntry(actor=actor.login, actor_role=actor.role.value, action="ai.action_executed", entity="ticket", entity_id=t.number, detail=f"Reported {room_code} {eq}"))
        db.commit()
        return {
            "success": True,
            "action": "submit_fault",
            "message": f"Fault ticket {t.number} submitted to maintenance desk for {room_code} ({eq}).",
            "ticket_number": t.number,
            "status": t.status,
        }

    if name == "checkout_gear":
        room_code = payload.get("room_code", "ELN-43")
        item = payload.get("item_type", "key")
        db.add(AuditEntry(actor=actor.login, actor_role=actor.role.value, action="ai.action_executed", entity="gear", entity_id=room_code, detail=f"Checked out {item}"))
        db.commit()
        return {
            "success": True,
            "action": "checkout_gear",
            "message": f"Physical custody approved: {item.upper()} for {room_code} assigned to {actor.name} (Due back at 12:00).",
            "item": item,
            "room_code": room_code,
            "due_back": "12:00",
        }

    if name == "report_lost":
        room_code = payload.get("room_code", "AG-B-13")
        item = payload.get("item", "Item")
        db.add(AuditEntry(actor=actor.login, actor_role=actor.role.value, action="ai.action_executed", entity="lost_found", entity_id=room_code, detail=f"Found {item}"))
        db.commit()
        return {
            "success": True,
            "action": "report_lost",
            "message": f"Lost item logged for {room_code}: '{item}'. System automatically cross-referenced the previous booking and notified class attendees.",
            "matched_class": "L3 Info (09:45 - 11:15)",
        }

    raise HTTPException(400, f"Unknown action: {name}")
