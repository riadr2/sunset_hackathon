"""Protected Site-Wide Multi-Turn Campus AI Router (Unary + RFC-Compliant SSE via sse-starlette)."""
import json
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.core.auth import Actor, require_actor
from app.db.session import get_db
from app.services.ai_campus import ask_campus_ai, execute_approved_action, stream_campus_ai

router = APIRouter(prefix="/ai", tags=["ai-assistant"])


class AskIn(BaseModel):
    prompt: str = Field(min_length=1, max_length=500)
    lang: str = "en"
    history: list[dict[str, str]] = []
    prev_extracted: dict[str, Any] = {}
    page_context: str = "/"


class ExecuteActionIn(BaseModel):
    action: dict[str, Any]


@router.post("/ask")
def ask_campus(
    payload: AskIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    return ask_campus_ai(
        db,
        actor=actor,
        prompt=payload.prompt,
        lang=payload.lang,
        history=payload.history,
        prev_extracted=payload.prev_extracted,
        page_context=payload.page_context,
    )


@router.post("/ask-stream")
def ask_campus_stream(
    payload: AskIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    def gen():
        try:
            for ev in stream_campus_ai(
                db,
                actor=actor,
                prompt=payload.prompt,
                lang=payload.lang,
                history=payload.history,
                prev_extracted=payload.prev_extracted,
                page_context=payload.page_context,
            ):
                yield {"data": json.dumps(ev, ensure_ascii=True, default=str)}
        except Exception as exc:
            yield {"data": json.dumps({"type": "error", "message": str(exc)}, ensure_ascii=True)}

    return EventSourceResponse(gen(), ping=10)


@router.post("/execute-action")
def execute_action(
    payload: ExecuteActionIn,
    db: Session = Depends(get_db),
    actor: Actor = Depends(require_actor),
):
    return execute_approved_action(db, actor, payload.action)
