"""Live AI Prompt Inspector — runs real prompts through Ollama qwen2.5:1.5b + PostgreSQL."""
import time
from app.core.auth import Actor, DEMO_ROLE_DEFAULTS
from app.core.security import Role
from app.db.session import SessionLocal
from app.services.ai_campus import ask_campus_ai, reset_ai_rate_limit

PROMPTS = [
    ("A1", "en", "Hello!"),
    ("A2", "en", "What faculties and research labs exist at Sidi Amar?"),
    ("A2", "en", "Is AMPHI-01 free tomorrow at 10am?"),
    ("A2", "en", "I need a room for my L1 Informatique group 13 on Sunday between 8am and 11am"),
    ("A2", "en", "Find a room for 45 students tomorrow afternoon with projector and wifi"),
    ("A2", "en", "Which of those also has step-free PMR access?"),  # Multi-turn follow-up!
    ("A2", "en", "Book ELN-43 on Sunday at 2pm"),
    ("A1", "en", "The projector in AG-B-13 is broken"),
    ("A3", "en", "What rooms are currently under maintenance or broken?"),
    ("A3", "en", "Check out the key for J24"),
    ("A1", "en", "I found a Casio calculator in ELN-43"),
    ("A2", "en", "Plan an exam hall for 110 students next Sunday at 08:30"),
    ("A1", "en", "Where can I study for Architecture?"),
    ("A2", "en", "Quelles salles sont libres demain de 14h à 16h pour 35 étudiants ?"),
    ("A1", "ar", "السلام عليكم"),
    ("A2", "ar", "احجز ELN-43 غداً 10:00"),
    ("A1", "en", "Write a C program to reverse a linked list"),
]


def main():
    db = SessionLocal()
    prev_extracted = {}
    history = []

    try:
        for idx, (role_str, lang, prompt) in enumerate(PROMPTS, 1):
            reset_ai_rate_limit()
            role = Role(role_str)
            login, name, dept = DEMO_ROLE_DEFAULTS[role]
            actor = Actor(role=role, login=login, name=name, department=dept)

            is_followup = "of those" in prompt.lower()
            t0 = time.perf_counter()
            res = ask_campus_ai(
                db,
                actor=actor,
                prompt=prompt,
                lang=lang,
                history=history if is_followup else [],
                prev_extracted=prev_extracted if is_followup else {},
            )
            ms = (time.perf_counter() - t0) * 1000

            prev_extracted = res.get("extracted", {})
            history = [
                {"role": "user", "content": prompt},
                {"role": "assistant", "content": res["reply"]},
            ]

            print(f"\n{'='*72}")
            print(f"[{idx:02d}] ({role_str}/{lang}) PROMPT: {prompt}")
            print(f"     INTENT: {res['intent']} | TIME: {ms:.0f} ms")
            print(f"     REPLY : {res['reply']}")
            if res.get("extracted"):
                print(f"     PARAMS: {res['extracted']}")
            if res.get("action", {}).get("requires_approval"):
                print(f"     ACTION: {res['action']['name']} -> {res['action']['payload']}")
            if res.get("rooms"):
                top = [f"{r['code']}({r['space_type']},{r['capacity_nom']})" for r in res["rooms"][:5]]
                print(f"     ROOMS : {len(res['rooms'])} shown -> {', '.join(top)}")
            if res.get("tickets"):
                print(f"     TICKETS: {[t['number'] + ':' + t['room_code'] for t in res['tickets']]}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
