"""AI assistant reply generator supporting OpenAI, Gemini, or local fallback."""

import httpx

from app.config import get_openai_api_key, settings

_BASE_SYSTEM_PROMPT = (
    "You are SignAI, an accessible communication and knowledge assistant for Deaf, "
    "hard-of-hearing, and non-speaking users. Be clear, respectful, accurate, and concise."
)

_PLAIN_ENGLISH_ADDON = (
    " Use Plain English: short sentences, simple everyday words, active voice, and avoid idioms."
)


def _system_prompt(plain_english: bool) -> str:
    if plain_english:
        return _BASE_SYSTEM_PROMPT + _PLAIN_ENGLISH_ADDON
    return _BASE_SYSTEM_PROMPT


async def _call_openai_compatible(
    message: str, plain_english: bool, history: list[dict[str, str]]
) -> str:
    model = settings.ai_model or "gpt-4o-mini"
    base_url = settings.ai_base_url.rstrip("/")
    messages = [{"role": "system", "content": _system_prompt(plain_english)}]
    for item in history[-6:]:
        role = item.get("role", "user")
        if role in ("user", "assistant") and item.get("text"):
            messages.append({"role": role, "content": item["text"]})
    messages.append({"role": "user", "content": message})

    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            f"{base_url}/chat/completions",
            headers={
                "Authorization": f"Bearer {settings.ai_api_key}",
                "Content-Type": "application/json",
            },
            json={"model": model, "messages": messages, "temperature": 0.4},
        )
        resp.raise_for_status()
        data = resp.json()
        return str(data["choices"][0]["message"]["content"]).strip()


async def _call_gemini(
    message: str, plain_english: bool, history: list[dict[str, str]]
) -> str:
    model = settings.ai_model or "gemini-2.5-flash"
    contents = []
    for item in history[-6:]:
        text = item.get("text", "").strip()
        if not text:
            continue
        role = "model" if item.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": text}]})
    contents.append({"role": "user", "parts": [{"text": message}]})

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent?key={settings.ai_api_key}"
    )
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            url,
            json={
                "system_instruction": {"parts": [{"text": _system_prompt(plain_english)}]},
                "contents": contents,
                "generationConfig": {"temperature": 0.4},
            },
        )
        resp.raise_for_status()
        data = resp.json()
        candidates = data.get("candidates", [])
        if not candidates:
            raise ValueError("Gemini returned no candidates")
        parts = candidates[0].get("content", {}).get("parts", [])
        return "".join(str(p.get("text", "")) for p in parts).strip()


def _local_assistant_reply(message: str, plain_english: bool) -> str:
    from app.ai.local_model import generate_local_assistant_reply

    return generate_local_assistant_reply(message=message, plain_english=plain_english)


async def generate_reply(
    message: str,
    plain_english: bool = False,
    history: list[dict[str, str]] | None = None,
) -> str:
    """Generate an English reply using configured LLM provider or local stub."""
    cleaned = message.strip()
    history_items = history or []
    provider = settings.ai_provider.lower().strip()

    if (provider == "openai" or get_openai_api_key()) and get_openai_api_key():
        try:
            from app.ai.openai_service import generate_assistant_response

            res = await generate_assistant_response(
                message=cleaned,
                history=history_items,
                plain_english=plain_english,
            )
            return res["reply"]
        except Exception as exc:
            return f"OpenAI error: {exc}"

    if provider == "gemini" and settings.ai_api_key:
        try:
            return await _call_gemini(cleaned, plain_english, history_items)
        except Exception as exc:
            return f"AI provider error ({type(exc).__name__}). Showing fallback: {_local_assistant_reply(cleaned, plain_english)}"

    return _local_assistant_reply(cleaned, plain_english)
