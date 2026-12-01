"""Chat endpoint connecting confirmed user text to the AI assistant and ASL planner."""

from collections import defaultdict, deque
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.ai.asl_translation import build_asl_plan
from app.ai.chatbot import generate_reply

router = APIRouter(tags=["chat"])

_RATE_LIMIT_WINDOW_SEC = 60.0
_RATE_LIMIT_MAX_REQUESTS = 30
_request_timestamps: dict[str, deque[float]] = defaultdict(deque)


def _enforce_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    bucket = _request_timestamps[client_ip]
    while bucket and now - bucket[0] > _RATE_LIMIT_WINDOW_SEC:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX_REQUESTS:
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please wait a moment before sending another message.",
        )
    bucket.append(now)


class HistoryItem(BaseModel):
    role: str
    text: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    plain_english: bool = False
    history: list[HistoryItem] = Field(default_factory=list)


class AslGlossToken(BaseModel):
    id: str
    label: str
    kind: str
    durationMs: int


class AslPlanResponse(BaseModel):
    coverage: str
    note: str | None = None
    glosses: list[AslGlossToken] = Field(default_factory=list)


class ChatResponse(BaseModel):
    reply: str
    asl_plan: AslPlanResponse


@router.post("/chat", response_model=ChatResponse)
async def chat_endpoint(payload: ChatRequest, request: Request) -> ChatResponse:
    """Generate an English reply and a constrained ASL gloss plan."""
    client_ip = request.client.host if request.client else "unknown"
    _enforce_rate_limit(client_ip)

    reply = await generate_reply(
        message=payload.message,
        plain_english=payload.plain_english,
        history=[item.model_dump() for item in payload.history],
    )
    plan = build_asl_plan(reply)
    return ChatResponse(reply=reply, asl_plan=AslPlanResponse(**plan))
