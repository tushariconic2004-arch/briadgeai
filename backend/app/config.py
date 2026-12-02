"""Application settings loaded from environment variables and backend/.env (with hot reload)."""

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv, set_key

_BACKEND_DIR = Path(__file__).resolve().parents[1]
ENV_FILE_PATH = _BACKEND_DIR / ".env"
load_dotenv(ENV_FILE_PATH)


def _parse_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def reload_env() -> None:
    if ENV_FILE_PATH.exists():
        load_dotenv(ENV_FILE_PATH, override=True)


def get_openai_api_key() -> str:
    reload_env()
    return (os.getenv("OPENAI_API_KEY") or os.getenv("AI_API_KEY") or "").strip()


def get_openai_model() -> str:
    reload_env()
    return (os.getenv("OPENAI_MODEL") or os.getenv("AI_MODEL") or "gpt-4.1-mini").strip()


def get_openai_tts_model() -> str:
    reload_env()
    return (os.getenv("OPENAI_TTS_MODEL") or "gpt-4o-mini-tts").strip()


def get_openai_tts_voice() -> str:
    reload_env()
    return (os.getenv("OPENAI_TTS_VOICE") or "alloy").strip()


def get_openai_stt_model() -> str:
    reload_env()
    return (os.getenv("OPENAI_STT_MODEL") or "gpt-4o-mini-transcribe").strip()


def get_openai_base_url() -> str:
    reload_env()
    return (os.getenv("OPENAI_BASE_URL") or "").strip()


def save_openai_config(
    api_key: str,
    model: str | None = None,
    base_url: str | None = None,
) -> None:
    """Persist OpenAI API key and optional model/base_url into backend/.env and reload in-memory env."""
    if not ENV_FILE_PATH.exists():
        example = _BACKEND_DIR / ".env.example"
        ENV_FILE_PATH.write_text(
            example.read_text(encoding="utf-8") if example.exists() else "",
            encoding="utf-8",
        )
    set_key(str(ENV_FILE_PATH), "OPENAI_API_KEY", api_key.strip())
    os.environ["OPENAI_API_KEY"] = api_key.strip()
    if model and model.strip():
        set_key(str(ENV_FILE_PATH), "OPENAI_MODEL", model.strip())
        os.environ["OPENAI_MODEL"] = model.strip()
    if base_url is not None:
        cleaned_url = base_url.strip()
        set_key(str(ENV_FILE_PATH), "OPENAI_BASE_URL", cleaned_url)
        os.environ["OPENAI_BASE_URL"] = cleaned_url


@dataclass(frozen=True)
class Settings:
    app_env: str = field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    cors_origins: list[str] = field(
        default_factory=lambda: _parse_origins(
            os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
        )
    )
    database_path: str = field(
        default_factory=lambda: str(
            (_BACKEND_DIR / os.getenv("DATABASE_PATH", "data/signai.db")).resolve()
        )
    )

    openai_api_key: str = field(
        default_factory=lambda: os.getenv("OPENAI_API_KEY") or os.getenv("AI_API_KEY", "")
    )
    openai_model: str = field(
        default_factory=lambda: os.getenv("OPENAI_MODEL") or os.getenv("AI_MODEL") or "gpt-4.1-mini"
    )
    openai_tts_model: str = field(
        default_factory=lambda: os.getenv("OPENAI_TTS_MODEL", "gpt-4o-mini-tts")
    )
    openai_tts_voice: str = field(
        default_factory=lambda: os.getenv("OPENAI_TTS_VOICE", "alloy")
    )
    openai_stt_model: str = field(
        default_factory=lambda: os.getenv("OPENAI_STT_MODEL", "gpt-4o-mini-transcribe")
    )
    openai_timeout_seconds: float = field(
        default_factory=lambda: float(os.getenv("OPENAI_TIMEOUT_SECONDS", "30"))
    )

    ai_provider: str = field(default_factory=lambda: os.getenv("AI_PROVIDER", "openai"))
    ai_api_key: str = field(
        default_factory=lambda: os.getenv("OPENAI_API_KEY") or os.getenv("AI_API_KEY", "")
    )
    ai_model: str = field(
        default_factory=lambda: os.getenv("OPENAI_MODEL") or os.getenv("AI_MODEL") or "gpt-4.1-mini"
    )
    ai_base_url: str = field(
        default_factory=lambda: os.getenv("AI_BASE_URL", "https://api.openai.com/v1")
    )


settings = Settings()
