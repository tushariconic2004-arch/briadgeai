"""Conversation lifecycle and persistent memory orchestration across Sign, Voice, and Text modes."""

from __future__ import annotations

from typing import Any

from app.ai.asl_translation import build_asl_plan
from app.ai.openai_service import OpenAIServiceError, generate_assistant_response
from app.database import models as db_models


def ensure_owned_conversation(
    conversation_id: str | None,
    user_id: str,
    response_language: str = "English",
) -> dict[str, Any]:
    if conversation_id:
        existing = db_models.get_conversation(conversation_id, user_id)
        if existing is None:
            raise OpenAIServiceError(
                "Conversation not found or you do not have permission to access it.",
                status_code=404,
            )
        return existing

    created = db_models.create_conversation(
        user_id=user_id,
        title="New Conversation",
        response_language=response_language,
    )
    created["messages"] = []
    return created


async def process_turn(
    user_id: str,
    message: str,
    input_method: str,
    conversation_id: str | None = None,
    response_language: str = "English",
    plain_english: bool = False,
    model: str | None = None,
) -> dict[str, Any]:
    """Persist user message, generate OpenAI response with conversation memory, and persist reply."""
    cleaned = message.strip()
    if not cleaned:
        raise OpenAIServiceError("Message cannot be empty.", status_code=400)

    conv = ensure_owned_conversation(conversation_id, user_id, response_language)
    conv_id = conv["id"]
    history = [
        {"role": m["role"], "content": m["content"]}
        for m in conv.get("messages", [])
    ]

    # Auto-name new conversation from first user message
    if len(history) == 0:
        title = cleaned[:48] + ("..." if len(cleaned) > 48 else "")
        db_models.update_conversation_state(
            conv_id,
            user_id,
            title=title,
            response_language=response_language,
        )

    user_msg = db_models.add_message(
        conversation_id=conv_id,
        role="user",
        content=cleaned,
        input_method=input_method,
        response_language=response_language,
    )

    ai_result = await generate_assistant_response(
        message=cleaned,
        previous_response_id=conv.get("openai_previous_response_id"),
        history=history,
        response_language=response_language,
        plain_english=plain_english,
        input_method=input_method,
        model=model,
    )

    reply_text = ai_result["reply"]
    asl_plan = build_asl_plan(reply_text) if response_language == "English" else {
        "coverage": "none",
        "note": f"ASL avatar manifest currently covers English starter vocabulary (response in {response_language}).",
        "glosses": [],
    }

    assistant_msg = db_models.add_message(
        conversation_id=conv_id,
        role="assistant",
        content=reply_text,
        input_method=input_method,
        response_language=response_language,
        asl_plan=asl_plan,
    )

    db_models.update_conversation_state(
        conv_id,
        user_id,
        previous_response_id=ai_result["response_id"],
        response_language=response_language,
    )

    return {
        "conversation_id": conv_id,
        "user_message": user_msg,
        "assistant_message": assistant_msg,
        "reply": reply_text,
        "asl_plan": asl_plan,
        "model": ai_result["model"],
        "response_id": ai_result["response_id"],
    }
