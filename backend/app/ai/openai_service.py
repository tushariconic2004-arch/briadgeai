"""Official OpenAI Responses API integration with streaming, memory chaining, and error handling."""

from __future__ import annotations

import asyncio
from typing import Any, AsyncIterator

from openai import (
    APIConnectionError,
    APIError,
    APITimeoutError,
    AsyncOpenAI,
    AuthenticationError,
    BadRequestError,
    NotFoundError,
    PermissionDeniedError,
    RateLimitError,
)

from app.ai.local_model import (
    LOCAL_MODEL_ID,
    generate_local_assistant_reply,
    stream_local_assistant_reply,
)
from app.ai.prompts import build_assistant_instructions
from app.config import get_openai_api_key, get_openai_base_url, get_openai_model, settings

# Active generation cancellation registry keyed by request_id or conversation_id
_ACTIVE_CANCEL_EVENTS: dict[str, asyncio.Event] = {}


class OpenAIServiceError(Exception):
    """User-friendly error mapped from OpenAI SDK or configuration failures."""

    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def is_openai_configured() -> bool:
    return bool(get_openai_api_key())


def get_openai_client() -> AsyncOpenAI:
    api_key = get_openai_api_key()
    if not api_key:
        raise OpenAIServiceError(
            "OpenAI API key is not configured yet. Enter your key in the assistant header or set OPENAI_API_KEY in backend/.env.",
            status_code=503,
        )
    base_url = get_openai_base_url()
    kwargs: dict[str, Any] = {
        "api_key": api_key,
        "timeout": settings.openai_timeout_seconds,
        "max_retries": 1,
    }
    if base_url:
        kwargs["base_url"] = base_url
    return AsyncOpenAI(**kwargs)


async def verify_openai_connection() -> str:
    """Verify configured API key against OpenAI models endpoint."""
    client = get_openai_client()
    try:
        await client.models.list()
        return "OpenAI API key verified and connected."
    except Exception as exc:
        raise _map_openai_exception(exc) from exc


def register_cancel_event(key: str) -> asyncio.Event:
    ev = asyncio.Event()
    _ACTIVE_CANCEL_EVENTS[key] = ev
    return ev


def trigger_cancel(key: str) -> bool:
    ev = _ACTIVE_CANCEL_EVENTS.get(key)
    if ev is None:
        return False
    ev.set()
    return True


def clear_cancel_event(key: str) -> None:
    _ACTIVE_CANCEL_EVENTS.pop(key, None)


def _format_history_fallback(history: list[dict[str, str]]) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    for msg in history[-12:]:
        role = msg.get("role", "user")
        text = str(msg.get("content") or msg.get("text") or "").strip()
        if role in ("user", "assistant") and text:
            items.append({"role": role, "content": text})
    return items


def _map_openai_exception(exc: Exception) -> OpenAIServiceError:
    code = str(getattr(exc, "code", "") or "").lower()
    raw_msg = str(getattr(exc, "message", "") or exc)

    if (
        code in {"credit_balance_exhausted", "insufficient_quota", "billing_hard_limit_reached"}
        or "no credits remaining" in raw_msg.lower()
        or "insufficient_quota" in raw_msg.lower()
    ):
        return OpenAIServiceError(
            "OpenAI API credits are exhausted on this key. Add billing credits at https://platform.openai.com/settings/organization/billing/ or enter another active key.",
            status_code=429,
        )
    if isinstance(exc, AuthenticationError) or code == "invalid_api_key":
        return OpenAIServiceError(
            "Invalid OpenAI API key. Please check OPENAI_API_KEY in backend/.env.",
            status_code=401,
        )
    if isinstance(exc, PermissionDeniedError):
        return OpenAIServiceError(
            f"OpenAI access denied: {raw_msg[:180]}",
            status_code=403,
        )
    if isinstance(exc, NotFoundError) or code == "model_not_found":
        return OpenAIServiceError(
            "Configured OpenAI model was not found or is unavailable for this key. Check OPENAI_MODEL in Settings.",
            status_code=404,
        )
    if isinstance(exc, RateLimitError):
        return OpenAIServiceError(
            "OpenAI rate limit or quota exceeded. Please wait a moment or check your billing quota.",
            status_code=429,
        )
    if isinstance(exc, APITimeoutError):
        return OpenAIServiceError(
            "The OpenAI request timed out. Please try again.",
            status_code=504,
        )
    if isinstance(exc, APIConnectionError):
        return OpenAIServiceError(
            "Could not connect to OpenAI. Please check your internet connection.",
            status_code=503,
        )
    if isinstance(exc, BadRequestError):
        return OpenAIServiceError(
            f"The AI request could not be processed: {raw_msg[:180]}",
            status_code=400,
        )
    if isinstance(exc, APIError):
        return OpenAIServiceError(
            f"OpenAI service error: {raw_msg[:200]}" if raw_msg else "OpenAI returned an unexpected service error.",
            status_code=502,
        )
    return OpenAIServiceError(
        "Unable to generate a response right now. Please try again.",
        status_code=500,
    )


async def generate_assistant_response(
    message: str,
    previous_response_id: str | None = None,
    history: list[dict[str, str]] | None = None,
    response_language: str = "English",
    plain_english: bool = False,
    input_method: str = "text",
    model: str | None = None,
) -> dict[str, Any]:
    """Generate a response via OpenAI Responses API or SignAI Mini local model."""
    if model == LOCAL_MODEL_ID:
        return {
            "reply": generate_local_assistant_reply(
                message=message,
                history=history,
                response_language=response_language,
                plain_english=plain_english,
            ),
            "response_id": None,
            "model": LOCAL_MODEL_ID,
        }

    is_auto = model == "auto"
    if is_auto and not is_openai_configured():
        return {
            "reply": generate_local_assistant_reply(
                message=message,
                history=history,
                response_language=response_language,
                plain_english=plain_english,
            ),
            "response_id": None,
            "model": LOCAL_MODEL_ID,
        }

    active_model = get_openai_model() if (model is None or is_auto) else model
    try:
        client = get_openai_client()
        instructions = build_assistant_instructions(
            response_language=response_language,
            plain_english=plain_english,
            input_method=input_method,
        )

        if previous_response_id:
            response = await client.responses.create(
                model=active_model,
                instructions=instructions,
                input=message,
                previous_response_id=previous_response_id,
            )
        else:
            input_payload: Any = (
                _format_history_fallback(history or [])
                + [{"role": "user", "content": message}]
                if history
                else message
            )
            response = await client.responses.create(
                model=active_model,
                instructions=instructions,
                input=input_payload,
            )

        return {
            "reply": (response.output_text or "").strip(),
            "response_id": response.id,
            "model": active_model,
        }
    except OpenAIServiceError as exc:
        if is_auto and exc.status_code in (429, 502, 503, 504):
            return {
                "reply": generate_local_assistant_reply(
                    message=message,
                    history=history,
                    response_language=response_language,
                    plain_english=plain_english,
                ),
                "response_id": None,
                "model": LOCAL_MODEL_ID,
            }
        raise
    except Exception as exc:
        # If previous_response_id expired or is invalid, retry once with local DB history
        if previous_response_id and isinstance(exc, BadRequestError) and history:
            try:
                client = get_openai_client()
                instructions = build_assistant_instructions(
                    response_language=response_language,
                    plain_english=plain_english,
                    input_method=input_method,
                )
                fallback_input = _format_history_fallback(history) + [
                    {"role": "user", "content": message}
                ]
                response = await client.responses.create(
                    model=active_model,
                    instructions=instructions,
                    input=fallback_input,
                )
                return {
                    "reply": (response.output_text or "").strip(),
                    "response_id": response.id,
                    "model": active_model,
                }
            except Exception as inner_exc:
                mapped = _map_openai_exception(inner_exc)
                if is_auto and mapped.status_code in (429, 502, 503, 504):
                    return {
                        "reply": generate_local_assistant_reply(
                            message=message,
                            history=history,
                            response_language=response_language,
                            plain_english=plain_english,
                        ),
                        "response_id": None,
                        "model": LOCAL_MODEL_ID,
                    }
                raise mapped from inner_exc
        mapped = _map_openai_exception(exc)
        if is_auto and mapped.status_code in (429, 502, 503, 504):
            return {
                "reply": generate_local_assistant_reply(
                    message=message,
                    history=history,
                    response_language=response_language,
                    plain_english=plain_english,
                ),
                "response_id": None,
                "model": LOCAL_MODEL_ID,
            }
        raise mapped from exc


async def stream_assistant_response(
    message: str,
    cancel_key: str,
    previous_response_id: str | None = None,
    history: list[dict[str, str]] | None = None,
    response_language: str = "English",
    plain_english: bool = False,
    input_method: str = "text",
    model: str | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """Stream text deltas from OpenAI Responses API or SignAI Mini local model."""
    cancel_event = register_cancel_event(cancel_key)
    is_auto = model == "auto"

    try:
        if model == LOCAL_MODEL_ID or (is_auto and not is_openai_configured()):
            async for chunk in stream_local_assistant_reply(
                message=message,
                cancel_key=cancel_key,
                history=history,
                response_language=response_language,
                plain_english=plain_english,
                cancel_events=_ACTIVE_CANCEL_EVENTS,
            ):
                yield chunk
            return

        client = get_openai_client()
        instructions = build_assistant_instructions(
            response_language=response_language,
            plain_english=plain_english,
            input_method=input_method,
        )
        active_model = get_openai_model() if (model is None or is_auto) else model

        input_payload: Any = (
            message
            if previous_response_id or not history
            else _format_history_fallback(history) + [{"role": "user", "content": message}]
        )

        kwargs: dict[str, Any] = {
            "model": active_model,
            "instructions": instructions,
            "input": input_payload,
        }
        if previous_response_id:
            kwargs["previous_response_id"] = previous_response_id

        accumulated: list[str] = []
        final_response_id = None

        async with client.responses.stream(**kwargs) as stream:
            async for event in stream:
                if cancel_event.is_set():
                    yield {
                        "type": "stopped",
                        "content": "".join(accumulated).strip(),
                    }
                    return

                ev_type = getattr(event, "type", "")
                if ev_type == "response.output_text.delta":
                    delta = getattr(event, "delta", "")
                    if delta:
                        accumulated.append(delta)
                        yield {"type": "delta", "delta": delta}

            final_resp = await stream.get_final_response()
            final_response_id = getattr(final_resp, "id", None)
            full_text = (getattr(final_resp, "output_text", None) or "".join(accumulated)).strip()
            yield {
                "type": "done",
                "content": full_text,
                "response_id": final_response_id,
                "model": active_model,
            }
    except OpenAIServiceError as exc:
        if is_auto and exc.status_code in (429, 502, 503, 504):
            async for chunk in stream_local_assistant_reply(
                message=message,
                cancel_key=cancel_key,
                history=history,
                response_language=response_language,
                plain_english=plain_english,
                cancel_events=_ACTIVE_CANCEL_EVENTS,
            ):
                yield chunk
            return
        raise
    except Exception as exc:
        mapped = _map_openai_exception(exc)
        if is_auto and mapped.status_code in (429, 502, 503, 504):
            async for chunk in stream_local_assistant_reply(
                message=message,
                cancel_key=cancel_key,
                history=history,
                response_language=response_language,
                plain_english=plain_english,
                cancel_events=_ACTIVE_CANCEL_EVENTS,
            ):
                yield chunk
            return
        raise mapped from exc
    finally:
        clear_cancel_event(cancel_key)
