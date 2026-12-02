"""FastAPI routes for SignAI Assistant (OpenAI Responses, TTS, STT, Conversations, Streaming)."""

from __future__ import annotations

from collections import defaultdict, deque
import json
import time
from typing import Any, Literal
import uuid

from fastapi import APIRouter, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, Field

from app.ai.asl_translation import build_asl_plan
from app.ai.conversation_service import ensure_owned_conversation, process_turn
from app.ai.local_model import LOCAL_MODEL_ID
from app.ai.openai_service import (
    OpenAIServiceError,
    is_openai_configured,
    stream_assistant_response,
    trigger_cancel,
    verify_openai_connection,
)
from app.ai.prompts import SUPPORTED_LANGUAGES
from app.ai.sign_message_service import prepare_confirmed_sign_message
from app.ai.speech_service import (
    SUPPORTED_VOICES,
    synthesize_speech_audio,
    transcribe_microphone_audio,
)
from app.config import (
    get_openai_model,
    get_openai_stt_model,
    get_openai_tts_model,
    get_openai_tts_voice,
    save_openai_config,
    settings,
)
from app.database import models as db_models

router = APIRouter(prefix="/ai", tags=["ai-assistant"])

_AI_RATE_WINDOW = 60.0
_AI_RATE_MAX = 40
_ai_rate_buckets: dict[str, deque[float]] = defaultdict(deque)


def _enforce_ai_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    bucket = _ai_rate_buckets[client_ip]
    while bucket and now - bucket[0] > _AI_RATE_WINDOW:
        bucket.popleft()
    if len(bucket) >= _AI_RATE_MAX:
        raise HTTPException(
            status_code=429,
            detail="Too many AI requests in a short window. Please pause a moment.",
        )
    bucket.append(now)


def _resolve_user_id(x_signai_user: str | None) -> str:
    clean = (x_signai_user or "default_user").strip()
    return clean[:64] if clean else "default_user"


class ConversationCreateRequest(BaseModel):
    title: str = Field(default="New Conversation", max_length=80)
    response_language: str = Field(default="English", max_length=32)


class PreferencesPatchRequest(BaseModel):
    auto_speak: bool | None = None
    speech_rate: float | None = Field(default=None, ge=0.5, le=1.6)
    voice_name: str | None = Field(default=None, max_length=24)
    response_language: str | None = Field(default=None, max_length=32)
    plain_english: bool | None = None


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: str | None = None
    response_language: str = Field(default="English", max_length=32)
    plain_english: bool = False
    model: str | None = Field(default=None, max_length=64)
    stream: bool = False
    request_id: str | None = None


class SignMessageRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    recognized_tokens: list[str] = Field(default_factory=list)
    confidence: float | None = Field(default=None, ge=0.0, le=1.0)
    conversation_id: str | None = None
    response_language: str = Field(default="English", max_length=32)
    plain_english: bool = False
    model: str | None = Field(default=None, max_length=64)
    stream: bool = False
    request_id: str | None = None


class SpeechSynthesizeRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4096)
    voice: str | None = None
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


class StopGenerationRequest(BaseModel):
    request_id: str | None = None
    conversation_id: str | None = None


class OpenAiKeySetupRequest(BaseModel):
    api_key: str = Field(..., min_length=10, max_length=256)
    model: str | None = Field(default=None, max_length=64)
    base_url: str | None = Field(default=None, max_length=256)
    verify: bool = True


def _sse_event(event_name: str, payload: dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload)}\n\n"


async def _stream_turn_response(
    user_id: str,
    message: str,
    input_method: Literal["text", "sign", "voice"],
    conversation_id: str | None,
    response_language: str,
    plain_english: bool,
    model: str | None,
    request_id: str | None,
) -> StreamingResponse:
    conv = ensure_owned_conversation(conversation_id, user_id, response_language)
    conv_id = conv["id"]
    history = [{"role": m["role"], "content": m["content"]} for m in conv.get("messages", [])]

    if len(history) == 0:
        title = message[:48] + ("..." if len(message) > 48 else "")
        db_models.update_conversation_state(
            conv_id, user_id, title=title, response_language=response_language
        )

    user_msg = db_models.add_message(
        conversation_id=conv_id,
        role="user",
        content=message,
        input_method=input_method,
        response_language=response_language,
    )
    cancel_key = request_id or conv_id

    async def event_generator():
        yield _sse_event(
            "meta",
            {
                "conversation_id": conv_id,
                "request_id": cancel_key,
                "user_message": user_msg,
            },
        )
        try:
            async for chunk in stream_assistant_response(
                message=message,
                cancel_key=cancel_key,
                previous_response_id=conv.get("openai_previous_response_id"),
                history=history,
                response_language=response_language,
                plain_english=plain_english,
                input_method=input_method,
                model=model,
            ):
                ctype = chunk["type"]
                if ctype == "delta":
                    yield _sse_event("delta", {"delta": chunk["delta"]})
                elif ctype in ("done", "stopped"):
                    reply_text = chunk.get("content", "")
                    if not reply_text and ctype == "stopped":
                        reply_text = "[Generation stopped by user]"
                    asl_plan = (
                        build_asl_plan(reply_text)
                        if response_language == "English" and ctype == "done"
                        else {
                            "coverage": "none",
                            "note": (
                                "Generation stopped."
                                if ctype == "stopped"
                                else f"ASL starter library covers English responses (active: {response_language})."
                            ),
                            "glosses": [],
                        }
                    )
                    assistant_msg = db_models.add_message(
                        conversation_id=conv_id,
                        role="assistant",
                        content=reply_text,
                        input_method=input_method,
                        response_language=response_language,
                        asl_plan=asl_plan,
                    )
                    if chunk.get("response_id"):
                        db_models.update_conversation_state(
                            conv_id,
                            user_id,
                            previous_response_id=chunk["response_id"],
                            response_language=response_language,
                        )
                    yield _sse_event(
                        ctype,
                        {
                            "conversation_id": conv_id,
                            "assistant_message": assistant_msg,
                            "reply": reply_text,
                            "asl_plan": asl_plan,
                            "model": chunk.get("model", settings.openai_model),
                        },
                    )
        except OpenAIServiceError as exc:
            yield _sse_event("error", {"message": exc.message, "status_code": exc.status_code})

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.get("/config")
def get_ai_config() -> dict[str, Any]:
    return {
        "configured": is_openai_configured(),
        "model": get_openai_model(),
        "local_model": LOCAL_MODEL_ID,
        "tts_model": get_openai_tts_model(),
        "stt_model": get_openai_stt_model(),
        "default_voice": get_openai_tts_voice(),
        "voices": SUPPORTED_VOICES,
        "languages": SUPPORTED_LANGUAGES,
    }


@router.post("/config/key")
async def save_ai_key(payload: OpenAiKeySetupRequest, request: Request) -> dict[str, Any]:
    client_host = request.client.host if request.client else ""
    if settings.app_env != "development" or client_host not in {
        "127.0.0.1",
        "::1",
        "localhost",
        "testclient",
    }:
        raise HTTPException(
            status_code=403,
            detail="Saving API keys from HTTP is only permitted on localhost in development mode.",
        )

    cleaned_key = payload.api_key.strip()
    if len(cleaned_key) < 16 or " " in cleaned_key:
        raise HTTPException(
            status_code=400,
            detail="Invalid API key format. Paste your full OpenAI API key without spaces.",
        )

    save_openai_config(cleaned_key, payload.model, payload.base_url)
    verified = False
    detail = "Saved OpenAI API key to backend/.env."
    if payload.verify:
        try:
            detail = await verify_openai_connection()
            verified = True
        except OpenAIServiceError as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    return {
        "configured": is_openai_configured(),
        "verified": verified,
        "detail": detail,
        "model": get_openai_model(),
        "tts_model": get_openai_tts_model(),
        "stt_model": get_openai_stt_model(),
        "default_voice": get_openai_tts_voice(),
        "voices": SUPPORTED_VOICES,
        "languages": SUPPORTED_LANGUAGES,
    }


@router.get("/preferences")
def get_user_preferences(x_signai_user: str | None = Header(default=None)) -> dict[str, Any]:
    user_id = _resolve_user_id(x_signai_user)
    return db_models.get_preferences(user_id)


@router.put("/preferences")
def update_user_preferences(
    payload: PreferencesPatchRequest,
    x_signai_user: str | None = Header(default=None),
) -> dict[str, Any]:
    user_id = _resolve_user_id(x_signai_user)
    patch = {k: v for k, v in payload.model_dump().items() if v is not None}
    return db_models.update_preferences(user_id, patch)


@router.post("/conversation")
def create_conversation_endpoint(
    payload: ConversationCreateRequest,
    x_signai_user: str | None = Header(default=None),
) -> dict[str, Any]:
    user_id = _resolve_user_id(x_signai_user)
    return db_models.create_conversation(
        user_id=user_id,
        title=payload.title,
        response_language=payload.response_language,
    )


@router.get("/conversations")
def list_conversations_endpoint(
    x_signai_user: str | None = Header(default=None),
) -> dict[str, Any]:
    user_id = _resolve_user_id(x_signai_user)
    return {"conversations": db_models.list_conversations(user_id)}


@router.get("/conversation/{conversation_id}")
def get_conversation_endpoint(
    conversation_id: str,
    x_signai_user: str | None = Header(default=None),
) -> dict[str, Any]:
    user_id = _resolve_user_id(x_signai_user)
    conv = db_models.get_conversation(conversation_id, user_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return conv


@router.delete("/conversation/{conversation_id}")
def delete_conversation_endpoint(
    conversation_id: str,
    x_signai_user: str | None = Header(default=None),
) -> dict[str, Any]:
    user_id = _resolve_user_id(x_signai_user)
    deleted = db_models.delete_conversation(conversation_id, user_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return {"deleted": True, "conversation_id": conversation_id}


@router.post("/chat")
async def ai_chat_endpoint(
    payload: AiChatRequest,
    request: Request,
    x_signai_user: str | None = Header(default=None),
):
    client_ip = request.client.host if request.client else "unknown"
    _enforce_ai_rate_limit(client_ip)
    user_id = _resolve_user_id(x_signai_user)

    if payload.stream:
        return await _stream_turn_response(
            user_id=user_id,
            message=payload.message.strip(),
            input_method="text",
            conversation_id=payload.conversation_id,
            response_language=payload.response_language,
            plain_english=payload.plain_english,
            model=payload.model,
            request_id=payload.request_id or str(uuid.uuid4()),
        )

    try:
        return await process_turn(
            user_id=user_id,
            message=payload.message,
            input_method="text",
            conversation_id=payload.conversation_id,
            response_language=payload.response_language,
            plain_english=payload.plain_english,
            model=payload.model,
        )
    except OpenAIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/sign-message")
async def ai_sign_message_endpoint(
    payload: SignMessageRequest,
    request: Request,
    x_signai_user: str | None = Header(default=None),
):
    client_ip = request.client.host if request.client else "unknown"
    _enforce_ai_rate_limit(client_ip)
    user_id = _resolve_user_id(x_signai_user)

    try:
        confirmed = prepare_confirmed_sign_message(
            confirmed_text=payload.message,
            recognized_tokens=payload.recognized_tokens,
            confidence=payload.confidence,
        )
        if payload.stream:
            return await _stream_turn_response(
                user_id=user_id,
                message=confirmed,
                input_method="sign",
                conversation_id=payload.conversation_id,
                response_language=payload.response_language,
                plain_english=payload.plain_english,
                model=payload.model,
                request_id=payload.request_id or str(uuid.uuid4()),
            )
        return await process_turn(
            user_id=user_id,
            message=confirmed,
            input_method="sign",
            conversation_id=payload.conversation_id,
            response_language=payload.response_language,
            plain_english=payload.plain_english,
            model=payload.model,
        )
    except OpenAIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/voice-message")
async def ai_voice_message_endpoint(
    request: Request,
    audio: UploadFile | None = File(default=None),
    transcript: str | None = Form(default=None),
    conversation_id: str | None = Form(default=None),
    response_language: str = Form(default="English"),
    plain_english: bool = Form(default=False),
    transcribe_only: bool = Form(default=False),
    x_signai_user: str | None = Header(default=None),
):
    client_ip = request.client.host if request.client else "unknown"
    _enforce_ai_rate_limit(client_ip)
    user_id = _resolve_user_id(x_signai_user)

    try:
        text_input = (transcript or "").strip()
        if audio is not None:
            raw_audio = await audio.read()
            text_input = await transcribe_microphone_audio(
                audio_bytes=raw_audio,
                filename=audio.filename or "recording.webm",
                language=response_language,
            )

        if not text_input:
            raise HTTPException(
                status_code=400,
                detail="Provide microphone audio or a non-empty voice transcript.",
            )

        if transcribe_only:
            return {"transcript": text_input}

        result = await process_turn(
            user_id=user_id,
            message=text_input,
            input_method="voice",
            conversation_id=conversation_id,
            response_language=response_language,
            plain_english=plain_english,
        )
        result["transcript"] = text_input
        return result
    except OpenAIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/speech")
async def ai_speech_endpoint(
    payload: SpeechSynthesizeRequest,
    request: Request,
) -> Response:
    client_ip = request.client.host if request.client else "unknown"
    _enforce_ai_rate_limit(client_ip)
    try:
        audio_bytes = await synthesize_speech_audio(
            text=payload.text,
            voice=payload.voice,
            speed=payload.speed,
        )
        return Response(content=audio_bytes, media_type="audio/mpeg")
    except OpenAIServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post("/stop")
def ai_stop_endpoint(payload: StopGenerationRequest) -> dict[str, Any]:
    stopped = False
    if payload.request_id:
        stopped = trigger_cancel(payload.request_id) or stopped
    if payload.conversation_id:
        stopped = trigger_cancel(payload.conversation_id) or stopped
    return {"stopped": stopped}
