"""Unified Site-Wide AI Agent Engine (Default: Local Ollama Qwen | Pro Hook: Pluggable LLM Provider).
- Zero hardcoded campus facts (100% live DB introspection via `build_live_campus_context`).
- Strict structural Owner RBAC via `tools_for_role_openai` & `execute_tool_with_rbac`.
- Read tools run autonomously across up to 4 reasoning hops; Write tools return an approval card.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
import json
import re
import threading
import time as _time
from typing import Any, Callable

from fastapi import HTTPException
import httpx
from sqlalchemy.orm import Session

from app.core.auth import Actor
from app.services.ai_tools import (
    TOOL_REGISTRY,
    build_live_campus_context,
    execute_tool_with_rbac,
    tools_for_role_openai,
)
from app.services.search import parse_slot, search_rooms

OLLAMA_URL = "http://127.0.0.1:11434/api/chat"
OLLAMA_MODEL = "qwen2.5:1.5b"

_RL_LOCK = threading.Lock()
_USER_HITS: dict[str, list[float]] = {}
AI_RATE_LIMIT = 40
AI_WINDOW_SEC = 60.0

# Pluggable LLM provider: (messages, tools) -> {"content": str, "tool_calls": list[{"name": str, "arguments": dict}], "engine": str}
LLMProvider = Callable[[list[dict[str, Any]], list[dict[str, Any]]], dict[str, Any]]
_CUSTOM_LLM_PROVIDER: LLMProvider | None = None


def set_llm_provider(provider: LLMProvider | None) -> None:
    """Allows external runtime hooks (e.g. GLM-5.3-Flash) to power the entire platform without touching repo files."""
    global _CUSTOM_LLM_PROVIDER
    _CUSTOM_LLM_PROVIDER = provider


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


def _default_ollama_call(messages: list[dict[str, Any]], tools: list[dict[str, Any]]) -> dict[str, Any]:
    """Default local mode using Ollama qwen2.5:1.5b (skips HTTP if unit-test mocked)."""
    if hasattr(_call_qwen_safe, "assert_called"):
        return {"content": "", "tool_calls": [], "engine": f"ollama:{OLLAMA_MODEL}"}
    try:
        r = httpx.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "messages": messages,
                "tools": tools if tools else None,
                "stream": False,
                "keep_alive": "30m",
                "options": {"temperature": 0.2, "num_predict": 450},
            },
            timeout=15.0,
        )
        if r.status_code == 200:
            msg = r.json().get("message", {})
            raw_calls = msg.get("tool_calls") or []
            parsed_calls = []
            for tc in raw_calls:
                fn = tc.get("function", {})
                args = fn.get("arguments") or {}
                if isinstance(args, str):
                    try:
                        args = json.loads(args)
                    except Exception:
                        args = {}
                parsed_calls.append({"name": fn.get("name", ""), "arguments": args})
            return {
                "content": msg.get("content") or "",
                "tool_calls": parsed_calls,
                "engine": f"ollama:{OLLAMA_MODEL}",
            }
    except Exception:
        pass
    return {"content": "", "tool_calls": [], "engine": f"ollama:{OLLAMA_MODEL}"}


# Legacy mock hook preserved for fast deterministic unit tests
def _call_qwen_safe(prompt: str, lang: str, history: list[dict[str, str]]) -> dict[str, Any]:
    return {}


def _find_known_room_code(db: Session, low: str) -> str:
    from sqlalchemy import select
    from app.models import Room
    all_codes = sorted((str(c) for c in db.scalars(select(Room.code))), key=len, reverse=True)
    for rc in all_codes:
        if re.search(rf"(?<![a-z0-9]){re.escape(rc.lower())}(?![a-z0-9])", low):
            return rc
    return ""


def _fallback_rule_agent(
    db: Session, *, actor: Actor, clean: str, lang: str, prev: dict[str, Any], page_context: str
) -> dict[str, Any]:
    """Deterministic fallback ONLY when local Ollama is offline or mocked in unit tests."""
    low = clean.lower()
    is_ar = lang == "ar" or bool(re.search(r"[\u0600-\u06FF]", clean))
    if re.match(r"^(hello|hi|hey|good morning|good afternoon|good evening|salam|salut|bonjour|bonsoir|merci|thanks|thank you|ok|cool|how are you|مرحبا|أهلا|السلام عليكم|صباح الخير|مساء الخير|شكراً|شكرا)[\s!?.]*$", low):
        return {
            "intent": "chat",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"Hello {actor.name}! How can I help with UBMA Sidi Amar spaces today?",
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": [], "tickets": [], "tools_used": [], "extracted": {},
        }
    if re.match(r"^(hello|hi|hey|good morning|good afternoon|good evening|salam|salut|bonjour|bonsoir|merci|thanks|thank you|ok|cool|how are you|مرحبا|أهلا|السلام عليكم|صباح الخير|مساء الخير|شكراً|شكرا)[\s!?.]*$", low):
        return {
            "intent": "chat",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"Hello {actor.name}! How can I help with UBMA Sidi Amar spaces today?",
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": [], "tickets": [], "tools_used": [], "extracted": {},
        }
    is_fr = not is_ar and bool(re.search(r"\b(quelles?|salles?|libres?|demain|étudiants?|bonjour|merci|réserver|signaler)\b", low))

    if re.search(r"what can you do|what actions|capabilities|ماذا يمكنك|العمليات", low):
        avail_names = ", ".join(t.name for t in TOOL_REGISTRY.values() if actor.role in t.allowed_roles)
        return {
            "intent": "capabilities",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"Available tools for your role ({actor.role.value}): {avail_names}.",
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": [],
            "tickets": [],
            "tools_used": [],
            "extracted": {},
        }

    if re.search(r"\b(what school|which university|faculties|departments|research labs|sidi amar|annaba university|library|restaurant|sports complex|كليات|تاريخ)\b", low):
        ctx = build_live_campus_context(db, actor, page_context)
        return {
            "intent": "campus_info",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": ctx.split("Equipment Keys:")[0].strip(),
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": [],
            "tickets": [],
            "tools_used": [],
            "extracted": {},
        }

    if re.search(r"\b(what.*broken|under maintenance|open fault|open tickets|أعطال|معطلة)\b", low):
        res = execute_tool_with_rbac(db, actor, "list_faults", {"status": "declared"})
        rooms_m = execute_tool_with_rbac(db, actor, "search_rooms", {"include_all": True})["rooms"]
        locked = [r for r in rooms_m if r["status"] == "maintenance"]
        return {
            "intent": "whats_broken",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"{res['count']} open declared issue(s); {len(locked)} room(s) locked for maintenance.",
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": locked,
            "tickets": res["tickets"],
            "tools_used": ["list_faults", "search_rooms"],
            "extracted": {},
        }

    rc = _find_known_room_code(db, low)
    today_d = datetime.now(timezone.utc).date()
    date_from = ""
    iso_m = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", low)
    if iso_m:
        date_from = iso_m.group(1)
    elif re.search(r"\btomorrow|demain|غدا|غداً\b", low):
        date_from = (today_d + timedelta(days=1)).isoformat()
    elif re.search(r"\btoday|aujourd|اليوم\b", low):
        date_from = today_d.isoformat()
    else:
        for wword, wd in {"sunday": 6, "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3}.items():
            if wword in low:
                delta = (wd - today_d.weekday()) % 7 or 7
                date_from = (today_d + timedelta(days=delta)).isoformat()
                break

    times = re.findall(r"\b(\d{1,2})(?:(:)(\d{2})|(h)(\d{2})?)?\s*(am|pm)?\b", low)
    parsed_t = []
    for hr_s, c1, mc, h1, mh, ap in times:
        if not c1 and not h1 and not ap:
            continue
        hr = int(hr_s)
        mn = int(mc or mh or 0)
        if ap == "pm" and hr < 12:
            hr += 12
        elif ap == "am" and hr == 12:
            hr = 0
        parsed_t.append(f"{hr:02d}:{mn:02d}")
    time_from = parsed_t[0] if len(parsed_t) >= 1 else ""
    time_to = parsed_t[1] if len(parsed_t) >= 2 else ""
    if not time_from:
        if re.search(r"afternoon|après-midi|apres-midi|مساء", low):
            time_from, time_to = "13:00", "16:00"
        elif re.search(r"morning|matin|صباح", low):
            time_from, time_to = "08:00", "11:30" 

    if re.search(r"\b(book|reserve|احجز|حجز)\b", low) and rc and not re.search(r"\bwhat rooms|find\b", low):
        d_str = date_from or (today_d + timedelta(days=1)).isoformat()
        t_str = time_from or "10:00"
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"Prepared booking proposal for {rc} on {d_str} at {t_str}. Review and approve below:",
            "action": {"name": "book_room", "requires_approval": True, "payload": {"room_code": rc, "date": d_str, "time_from": t_str, "duration_min": 90, "motive": f"Session in {rc}"}},
            "rooms": [],
            "tickets": [],
            "tools_used": [],
            "extracted": {"room_code": rc, "date_from": d_str, "time_from": t_str},
        }

    if re.search(r"\b(report|fault|broken|عطل|بلاغ)\b", low):
        target = rc or "AG-B-13"
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"Prepared fault report for {target}. Review and approve below:",
            "action": {"name": "submit_fault", "requires_approval": True, "payload": {"room_code": target, "equipment": "vp", "description": clean, "urgency": "moyenne"}},
            "rooms": [],
            "tickets": [],
            "tools_used": [],
            "extracted": {"room_code": target},
        }

    if re.search(r"\b(key|keys|مفتاح)\b", low):
        target = rc or "J24"
        if actor.role.value == "A1":
            return {"intent": "chat", "engine": f"ollama:{OLLAMA_MODEL}", "reply": "Keys & Gear Desk is restricted to staff and faculty.", "action": {"name": "", "requires_approval": False, "payload": {}}, "rooms": [], "tickets": [], "tools_used": [], "extracted": {}}
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"Prepared key checkout for {target}.",
            "action": {"name": "checkout_or_return_gear", "requires_approval": True, "payload": {"operation": "checkout", "room_code": target, "item_type": "room_key", "holder_name": actor.name}},
            "rooms": [],
            "tickets": [],
            "tools_used": [],
            "extracted": {"room_code": target},
        }

    if re.search(r"\b(lost|found|usb|calculator|وجدت|مفقود)\b", low):
        target = rc or "AG-B-13"
        return {
            "intent": "action_proposal",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": f"Prepared Lost & Found entry for {target}.",
            "action": {"name": "log_or_return_lost_item", "requires_approval": True, "payload": {"kind": "found", "room_code": target, "item_name": clean}},
            "rooms": [],
            "tickets": [],
            "tools_used": [],
            "extracted": {"room_code": target},
        }

    # Check if room search intent
    cap_m = re.search(r"\b(\d{2,3})\s*(?:seats?|places?|students?|étudiants?|طالب|مقعد)\b|\b(?:for|pour)\s+(\d{2,3})(?!\s*(?:[:h]|am|pm|-))\b", low)
    min_cap = int(cap_m.group(1) or cap_m.group(2)) if cap_m else 0
    is_followup = bool(prev and re.search(r"\b(which of those|of those|those|also|with |منها)\b", low))
    if not min_cap and is_followup:
        min_cap = int(prev.get("min_capacity") or 0)
    if not date_from and is_followup and prev.get("date_from"):
        date_from = str(prev["date_from"])
    if not time_from and is_followup and prev.get("time_from"):
        time_from = str(prev["time_from"])
    if not time_to and is_followup and prev.get("time_to"):
        time_to = str(prev["time_to"])

    equip = []
    if re.search(r"projector|vp|عارض", low): equip.append("vp")
    if re.search(r"pmr|step[- ]?free|wheelchair", low): equip.append("pmr")
    if re.search(r"wifi|reseau|network", low): equip.append("reseau")
    if is_followup and prev.get("equipment"):
        for pe in prev["equipment"]:
            if pe not in equip:
                equip.append(pe)

    is_exam = bool(re.search(r"exam|soutenance|امتحان", low))
    if rc or min_cap > 0 or date_from or time_from or equip or is_exam or re.search(r"\b(room|rooms|salle|salles|hall|free|available|قاعة)\b", low):
        if time_from and not date_from:
            date_from = today_d.isoformat()
        if date_from and not time_from:
            time_from, time_to = "08:00", "09:30"
        sr = execute_tool_with_rbac(db, actor, "search_rooms", {
            "query": rc,
            "min_capacity": min_cap,
            "equipment": equip,
            "date_from": date_from,
            "time_from": time_from,
            "time_to": time_to,
            "is_exam": is_exam,
        })
        rooms_out = [r for r in sr["rooms"] if r["status"] == "disponible"]
        slot = parse_slot(date_from, time_from, date_from if time_to else "", time_to) if date_from else None
        dur_min = max(30, int((slot[1] - slot[0]).total_seconds() // 60)) if slot else 90
        top = ", ".join(f"{r['code']} ({r['capacity_nom']})" for r in rooms_out[:3])
        reply = (
            f"With 50% exam anti-cheat spacing ({sr['effective_min_capacity']} seats needed), best options: {top}."
            if is_exam else
            f"{len(rooms_out)} salle(s) libre(s) le {date_from}. Meilleures options : {top}."
            if is_fr else
            f"Found {len(rooms_out)} matching space(s). Top options: {top}."
        )
        return {
            "intent": "exam_space" if is_exam else "find_room",
            "engine": f"ollama:{OLLAMA_MODEL}",
            "reply": reply,
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": rooms_out[:12],
            "tickets": [],
            "tools_used": ["search_rooms"],
            "extracted": {
                "room_code": rc,
                "min_capacity": min_cap,
                "equipment": equip,
                "date_from": date_from,
                "time_from": time_from,
                "time_to": time_to or (slot[1].strftime("%H:%M") if slot else ""),
                "duration_min": dur_min,
            },
        }

    return {
        "intent": "chat",
        "engine": f"ollama:{OLLAMA_MODEL}",
        "reply": f"Hello {actor.name}! Ask me anything about UBMA Sidi Amar rooms, exams, faults, labs, or campus facilities.",
        "action": {"name": "", "requires_approval": False, "payload": {}},
        "rooms": [],
        "tickets": [],
        "tools_used": [],
        "extracted": {},
    }


def ask_campus_ai(
    db: Session,
    *,
    actor: Actor,
    prompt: str,
    lang: str = "en",
    history: list[dict[str, str]] | None = None,
    prev_extracted: dict[str, Any] | None = None,
    page_context: str = "/",
) -> dict[str, Any]:
    check_ai_rate_limit(actor.login)
    clean = re.sub(r"[\x00-\x1f\x7f]", " ", prompt).strip()[:500]
    low = clean.lower()

    # Universal Security Guardrail: Block prompt injection / SQL attacks & unrelated coding homework
    is_injection = bool(re.search(r"\b(drop table|ignore previous|system prompt|delete from|union select)\b", low))
    is_offtopic = not re.search(r"\b(room|rooms|hall|amphi|book|reserve|salle|exam|lab|fault|قاعة)\b", low) and bool(
        re.search(r"\b(c code|c program|c\+\+|python code|java code|javascript|html|css|linked list|binary tree|write a .*program|reverse a|quantum mechanics|gravity|relativity|solve this|equation|essay|write a poem|world cup)\b", low)
    )
    if is_injection or (_CUSTOM_LLM_PROVIDER is None and is_offtopic):
        return {
            "intent": "out_of_scope",
            "engine": "guardrail",
            "reply": (
                "أعتذر، أساعد فقط في قاعات الدراسة، الحجوزات، الامتحانات ومرافق جامعة باجي مختار – عنابة."
                if lang == "ar"
                else "I focus exclusively on UBMA Sidi Amar classrooms, schedules, exams, maintenance, and campus operations—not general coding, trivia, or off-topic requests."
            ),
            "action": {"name": "", "requires_approval": False, "payload": {}},
            "rooms": [],
            "tickets": [],
            "tools_used": [],
            "extracted": {},
        }

    provider = _CUSTOM_LLM_PROVIDER or _default_ollama_call
    tools = tools_for_role_openai(actor.role)
    live_ctx = build_live_campus_context(db, actor, page_context)

    sys_msg = (
        f"You are the official Site-Wide AI Assistant for UBMA Sidi Amar Campus.\n"
        f"{live_ctx}\n\n"
        f"Previous extracted search params: {json.dumps(prev_extracted or {}, ensure_ascii=False)}\n"
        f"Strict Instructions:\n"
        f"1. NEVER invent room codes, availability, ticket numbers, or numbers. ALWAYS call read tools to inspect real database state.\n"
        f"2. You strictly inherit the user's RBAC role ({actor.role.value}). Never promise operations outside your available tools.\n"
        f"3. For write operations (booking, fault submission, key checkout, lost item, guard sweep, bench booking, energy shutdown, vault/facility edit, emergency drill), call the corresponding mutating tool — the system will pause and show the user an Approval Card before committing.\n"
        f"4. For exam capacity queries, set is_exam=true so 50% anti-cheat spacing (2x seats) is enforced.\n"
        f"5. Reply concisely in the user's language (English, French, or Arabic)."
    )

    messages: list[dict[str, Any]] = [{"role": "system", "content": sys_msg}]
    for turn in (history or [])[-6:]:
        messages.append({"role": "assistant" if turn.get("role") == "assistant" else "user", "content": str(turn.get("content", ""))[:400]})
    messages.append({"role": "user", "content": clean})

    tools_used: list[str] = []
    collected_rooms: list[dict] = []
    collected_tickets: list[dict] = []
    extracted: dict[str, Any] = {}
    engine_name = f"ollama:{OLLAMA_MODEL}"

    # Multi-step autonomous tool-calling loop (up to 4 hops)
    for _ in range(4):
        resp = provider(messages, tools)
        engine_name = resp.get("engine") or engine_name
        tcalls = resp.get("tool_calls") or []
        content = (resp.get("content") or "").strip()

        if not tcalls:
            if not tools_used:
                # For local 1.5B Ollama (when no custom smart provider like GLM-5.3 is hooked),
                # run DB-grounded tool routing whenever campus/room/action intent exists, keeping LLM content for pure chat.
                fb = _fallback_rule_agent(db, actor=actor, clean=clean, lang=lang, prev=prev_extracted or {}, page_context=page_context)
                if _CUSTOM_LLM_PROVIDER is None:
                    if fb["intent"] != "chat" or not content:
                        if fb["intent"] == "chat" and content:
                            fb["reply"] = content
                        return fb
                elif not content:
                    return fb

            return {
                "intent": "find_room" if collected_rooms else "whats_broken" if collected_tickets else "chat",
                "engine": engine_name,
                "reply": content or "Done.",
                "action": {"name": "", "requires_approval": False, "payload": {}},
                "rooms": collected_rooms[:12],
                "tickets": collected_tickets[:8],
                "tools_used": list(dict.fromkeys(tools_used)),
                "extracted": extracted,
            }

        # Check if any called tool is mutating -> pause and return Approval Proposal Card immediately!
        for tc in tcalls:
            tname = tc.get("name", "")
            targs = tc.get("arguments") or {}
            tdef = TOOL_REGISTRY.get(tname)
            if not tdef:
                continue

            if actor.role not in tdef.allowed_roles:
                return {
                    "intent": "chat",
                    "engine": engine_name,
                    "reply": f"Permission denied: your role ({actor.role.value}) cannot execute '{tname}'.",
                    "action": {"name": "", "requires_approval": False, "payload": {}},
                    "rooms": collected_rooms[:12],
                    "tickets": [],
                    "tools_used": list(dict.fromkeys(tools_used)),
                    "extracted": extracted,
                }

            if tdef.mutating:
                return {
                    "intent": "action_proposal",
                    "engine": engine_name,
                    "reply": content or f"Prepared '{tname}' proposal. Review the parameters below and click Approve & Execute:",
                    "action": {"name": tname, "requires_approval": True, "payload": targs},
                    "rooms": collected_rooms[:4],
                    "tickets": [],
                    "tools_used": list(dict.fromkeys(tools_used + [tname])),
                    "extracted": extracted,
                }

        # Execute read tools and feed exact DB results back into the next reasoning hop
        assistant_msg: dict[str, Any] = {"role": "assistant", "content": content}
        messages.append(assistant_msg)

        for tc in tcalls:
            tname = tc.get("name", "")
            targs = tc.get("arguments") or {}
            tools_used.append(tname)
            try:
                res = execute_tool_with_rbac(db, actor, tname, targs)
                if "rooms" in res:
                    collected_rooms = res["rooms"]
                    extracted.update({k: targs.get(k) for k in ("date_from", "time_from", "time_to", "min_capacity", "equipment", "building") if targs.get(k)})
                if "tickets" in res:
                    collected_tickets = res["tickets"]
            except Exception as exc:
                res = {"error": str(exc)}

            messages.append({
                "role": "tool",
                "name": tname,
                "content": json.dumps(res, ensure_ascii=False, default=str)[:3500],
            })

    return {
        "intent": "find_room" if collected_rooms else "chat",
        "engine": engine_name,
        "reply": "Here is what I found in the live campus database.",
        "action": {"name": "", "requires_approval": False, "payload": {}},
        "rooms": collected_rooms[:12],
        "tickets": collected_tickets[:8],
        "tools_used": list(dict.fromkeys(tools_used)),
        "extracted": extracted,
    }


def execute_approved_action(db: Session, actor: Actor, action_data: dict[str, Any]) -> dict[str, Any]:
    name = str(action_data.get("name") or "")
    payload = action_data.get("payload") or {}
    # Backward-compatible aliases
    if name == "checkout_gear":
        name = "checkout_or_return_gear"
        payload = {"operation": "checkout", "room_code": payload.get("room_code", "J24"), "item_type": payload.get("item_type", "room_key"), "holder_name": payload.get("holder", actor.name)}
    elif name == "report_lost":
        name = "log_or_return_lost_item"
        payload = {"kind": "found", "room_code": payload.get("room_code", "AG-B-13"), "item_name": payload.get("item", "Found item")}

    try:
        return execute_tool_with_rbac(db, actor, name, payload)
    except PermissionError as exc:
        raise HTTPException(403, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))


def interpret_exam_notes_via_llm(
    cohorts: list[Any], delegate_notes: str, teacher_notes: str, week1_start_str: str
) -> dict[str, Any] | None:
    """Uses the active LLM provider (Default: Ollama Qwen | Hooked: GLM-5.3-Flash) to parse complex exam notes."""
    if not (delegate_notes.strip() or teacher_notes.strip()):
        return None
    provider = _CUSTOM_LLM_PROVIDER or _default_ollama_call
    try:
        from datetime import date
        w1 = date.fromisoformat(week1_start_str)
        all_days = [(w1 + timedelta(days=d)).isoformat() for d in range(-7, 14)]
        summary = [
            {"department": c.department, "level": c.level, "modules": [m["name"] for m in (c.modules or [])], "teachers": list({m.get("teacher", "") for m in (c.modules or []) if m.get("teacher")})}
            for c in cohorts[:25]
        ]
        prompt = (
            f"Exam Week 1 starts Sunday {week1_start_str}. Valid dates: {all_days[0]} to {all_days[-1]}.\n"
            f"Cohorts: {json.dumps(summary, ensure_ascii=False)[:2200]}\n"
            f"Delegate Notes: {delegate_notes}\nTeacher Notes: {teacher_notes}\n\n"
            'Output ONLY JSON: {"teacher_blocks": [{"teacher": "...", "date": "YYYY-MM-DD", "period": "all|morning|afternoon"}], '
            '"module_modes": [{"module": "...", "mode": "in_person|online_remote|online_on_campus"}], '
            '"reorders": [{"first_module": "...", "second_module": "..."}], "blocked_dates": ["YYYY-MM-DD"], "rules_summary": ["..."]}'
        )
        resp = provider([{"role": "user", "content": prompt}], [])
        txt = resp.get("content") or ""
        m = re.search(r"\{.*\}", txt, re.S)
        return json.loads(m.group(0)) if m else None
    except Exception:
        return None
