"""Official OpenAI Audio Text-to-Speech (TTS) and Speech-to-Text (STT) services."""

from __future__ import annotations

from app.ai import openai_service
from app.ai.openai_service import OpenAIServiceError, _map_openai_exception
from app.ai.prompts import LANGUAGE_CODES
from app.config import get_openai_stt_model, get_openai_tts_model, get_openai_tts_voice

SUPPORTED_VOICES = ["alloy", "coral", "nova", "sage", "verse", "echo"]


async def synthesize_speech_audio(
    text: str,
    voice: str | None = None,
    speed: float = 1.0,
) -> bytes:
    """Convert assistant text into natural spoken MP3 audio via OpenAI TTS API."""
    cleaned = text.strip()
    if not cleaned:
        raise OpenAIServiceError("Cannot synthesize speech for empty text.", status_code=400)

    client = openai_service.get_openai_client()
    chosen_voice = voice if voice in SUPPORTED_VOICES else get_openai_tts_voice()
    clamped_speed = max(0.5, min(2.0, float(speed)))

    try:
        response = await client.audio.speech.create(
            model=get_openai_tts_model(),
            voice=chosen_voice,  # type: ignore[arg-type]
            input=cleaned[:4096],
            response_format="mp3",
            speed=clamped_speed,
        )
        return await response.aread()
    except Exception as exc:
        raise _map_openai_exception(exc) from exc


async def transcribe_microphone_audio(
    audio_bytes: bytes,
    filename: str = "recording.webm",
    language: str | None = None,
) -> str:
    """Transcribe microphone audio into text via OpenAI Speech-to-Text API."""
    if not audio_bytes or len(audio_bytes) < 64:
        raise OpenAIServiceError(
            "Recorded audio was empty or too short. Please hold and speak clearly.",
            status_code=400,
        )

    client = openai_service.get_openai_client()
    lang_code = LANGUAGE_CODES.get(language or "", None)

    try:
        kwargs: dict = {
            "model": get_openai_stt_model(),
            "file": (filename or "recording.webm", audio_bytes),
        }
        if lang_code:
            kwargs["language"] = lang_code

        result = await client.audio.transcriptions.create(**kwargs)
        transcript = (getattr(result, "text", None) or str(result)).strip()
        if not transcript:
            raise OpenAIServiceError(
                "No speech was detected in the recording. Please try speaking again.",
                status_code=400,
            )
        return transcript
    except OpenAIServiceError:
        raise
    except Exception as exc:
        raise _map_openai_exception(exc) from exc
