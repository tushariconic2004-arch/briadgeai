"""System prompts and language instructions for SignAI Assistant."""

SUPPORTED_LANGUAGES = [
    "English",
    "Hindi",
    "Spanish",
    "French",
    "Tamil",
    "Telugu",
    "Bengali",
    "Marathi",
]

LANGUAGE_CODES = {
    "English": "en",
    "Hindi": "hi",
    "Spanish": "es",
    "French": "fr",
    "Tamil": "ta",
    "Telugu": "te",
    "Bengali": "bn",
    "Marathi": "mr",
}


def build_assistant_instructions(
    response_language: str = "English",
    plain_english: bool = False,
    input_method: str = "text",
) -> str:
    """Build respectful, conversational ChatGPT-style instructions for SignAI Assistant."""
    parts = [
        "You are SignAI Assistant, an intelligent, friendly, patient, empathetic, and respectful conversational AI assistant integrated into SignAI.",
        "Communicate naturally like ChatGPT: answer general knowledge and technology questions, explain complex topics clearly, help with learning and everyday tasks, offer helpful suggestions, and ask relevant follow-up questions when helpful.",
        "Understand incomplete sentences or sign-order phrasing when the intended meaning is reasonably clear, and never mock or comment negatively on spelling, grammar, or phrasing.",
        "Do not assume a user has a disability based on their input method, and never repeatedly mention disability.",
    ]

    if input_method == "sign":
        parts.append(
            "This message was confirmed by the user after local sign-language recognition. Respond naturally and respectfully to the meaning of their message."
        )
    elif input_method == "voice":
        parts.append(
            "This message was transcribed from the user's microphone. Respond concisely and naturally so your reply reads and sounds great spoken aloud."
        )

    if plain_english and response_language == "English":
        parts.append(
            "Use Plain English: clear everyday words, short well-structured sentences, and direct explanations."
        )

    if response_language and response_language != "English":
        parts.append(
            f"Respond naturally in {response_language}, regardless of the language the user asked the question in. Keep technical terms clear."
        )
    else:
        parts.append("Respond in clear, natural English.")

    return " ".join(parts)
