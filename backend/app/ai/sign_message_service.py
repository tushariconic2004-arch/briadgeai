"""Validates and normalizes confirmed sign-language input before sending to OpenAI."""

from __future__ import annotations

from app.ai.openai_service import OpenAIServiceError


def prepare_confirmed_sign_message(
    confirmed_text: str,
    recognized_tokens: list[str] | None = None,
    confidence: float | None = None,
) -> str:
    """Ensure sign messages are non-empty and never invent unrecognized words."""
    cleaned = confirmed_text.strip()
    if not cleaned:
        raise OpenAIServiceError(
            "No confirmed sign message to send. Sign a word or edit the draft first.",
            status_code=400,
        )

    if confidence is not None and confidence < 0.4 and not recognized_tokens:
        raise OpenAIServiceError(
            "Sign recognition confidence is too low. Please repeat or edit the text.",
            status_code=400,
        )

    return cleaned
