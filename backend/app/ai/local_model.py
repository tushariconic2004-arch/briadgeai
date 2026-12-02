"""Compact built-in SignAI Mini conversational & knowledge model (offline TF-IDF + reasoning).

Used when the user selects `signai-mini-local` or when OpenAI credits/connectivity are
unavailable in `auto` mode. Never claims to be OpenAI; reports `model="signai-mini-local"`.
"""

from __future__ import annotations

import ast
import asyncio
from dataclasses import dataclass
from datetime import datetime
import math
import operator
import re
from typing import Any, AsyncIterator

import numpy as np

LOCAL_MODEL_ID = "signai-mini-local"

_STOP_WORDS = frozenset({
    "a", "an", "the", "is", "are", "was", "were", "am", "be", "been",
    "to", "of", "in", "on", "for", "with", "at", "by", "from", "as",
    "do", "does", "did", "can", "could", "would", "should", "please",
    "tell", "me", "about", "what", "when", "where", "who", "why", "how",
    "you", "your", "i", "my", "this", "that", "it",
})

_BINARY_OPS: dict[type[ast.operator], Any] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}

_UNARY_OPS: dict[type[ast.unaryop], Any] = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


@dataclass(frozen=True)
class KnowledgeEntry:
    topic: str
    patterns: tuple[str, ...]
    answer: str
    plain_answer: str
    example: str
    hindi_answer: str | None = None


KNOWLEDGE_CORPUS: tuple[KnowledgeEntry, ...] = (
    KnowledgeEntry(
        topic="greeting",
        patterns=("hello", "hi", "hey", "good morning", "good evening", "namaste", "greetings"),
        answer="Hello! I am SignAI Mini, your built-in assistant. You can sign to the camera, speak by voice, or type any question.",
        plain_answer="Hello! I am SignAI. You can sign, speak, or type to ask me anything.",
        example="Try asking: 'What is artificial intelligence?' or signing HELLO and THANK YOU.",
        hindi_answer="नमस्ते! मैं SignAI Mini हूँ। आप साइन, आवाज़ या टाइप करके कोई भी सवाल पूछ सकते हैं।",
    ),
    KnowledgeEntry(
        topic="how_are_you",
        patterns=("how are you", "how are you doing", "how is it going", "are you okay"),
        answer="I am doing great, thank you for asking! How can I help you today?",
        plain_answer="I am good, thank you! How can I help you today?",
        example="You can ask me a science question, practice ASL signs, or solve quick math.",
        hindi_answer="मैं बिल्कुल ठीक हूँ, पूछने के लिए धन्यवाद! आज मैं आपकी क्या मदद कर सकता हूँ?",
    ),
    KnowledgeEntry(
        topic="thanks",
        patterns=("thank you", "thanks", "thank you very much", "thx", "appreciate it"),
        answer="You are very welcome! Let me know anytime you want to practice signs or ask another question.",
        plain_answer="You are welcome! Ask me anytime if you need more help.",
        example="Try clicking 'Thank You' on the avatar stage to see how SignAI signs THANK-YOU.",
        hindi_answer="आपका स्वागत है! जब चाहें तब और सवाल पूछ सकते हैं।",
    ),
    KnowledgeEntry(
        topic="goodbye",
        patterns=("goodbye", "bye", "see you later", "talk later", "good night"),
        answer="Goodbye! It was great communicating with you. Have a wonderful day ahead!",
        plain_answer="Goodbye! Have a great day!",
        example="Your conversation history stays saved on the left so you can return anytime.",
        hindi_answer="अलविदा! आपका दिन शुभ हो!",
    ),
    KnowledgeEntry(
        topic="identity",
        patterns=("who are you", "what are you", "what is signai", "your name", "what can you do"),
        answer=(
            "I am SignAI Assistant running on the built-in SignAI Mini local model. "
            "I answer questions, remember conversation context, respond in English or Hindi, "
            "translate supported replies into 3D ASL avatar signs, and speak aloud."
        ),
        plain_answer="I am SignAI. I understand your signs, voice, and text, and answer with words, speech, and 3D ASL signs.",
        example="Try asking 'What is machine learning?', 'How do computers recognize hands?', or '25 * 4'.",
        hindi_answer="मैं SignAI असिस्टेंट हूँ। मैं आपके साइन, आवाज़ और टेक्स्ट को समझकर जवाब देता हूँ।",
    ),
    KnowledgeEntry(
        topic="help_guide",
        patterns=("help", "how do i use", "how does this work", "guide", "instructions"),
        answer=(
            "You can start your camera to sign ASL letters or words, speak into your microphone, or type here. "
            "Recognized words appear in the draft box where you can edit, speak them aloud, or send them to get an answer."
        ),
        plain_answer="Start your camera to sign, or type here. Edit your sentence if needed, then press Confirm & Send.",
        example="For example, show an open hand for HELLO, wait half a second, and it speaks and fills your sentence.",
        hindi_answer="शुरू करने के लिए कैमरा चालू करें और साइन दिखाएं, या नीचे बॉक्स में अपना सवाल टाइप करें।",
    ),
    KnowledgeEntry(
        topic="artificial_intelligence",
        patterns=("what is artificial intelligence", "artificial intelligence", "explain ai", "define ai"),
        answer=(
            "Artificial intelligence (AI) is technology that allows computers to learn patterns from data, "
            "understand language or images, and make helpful decisions—similar to human problem-solving."
        ),
        plain_answer="Artificial intelligence lets computers learn from examples, understand language or images, and solve problems.",
        example="A real example is SignAI: computer vision tracks your hand landmarks and neural networks predict which ASL sign you made.",
        hindi_answer="आर्टिफिशियल इंटेलिजेंस (AI) ऐसी तकनीक है जिससे कंप्यूटर डेटा से सीखकर समझदारी से काम कर पाते हैं।",
    ),
    KnowledgeEntry(
        topic="machine_learning",
        patterns=("machine learning", "ml model", "how does ml learn", "neural network", "deep learning"),
        answer=(
            "Machine learning teaches computers to improve at a task using examples instead of hard-coded rules. "
            "Neural networks adjust tiny internal weights during training so they can recognize patterns like hand gestures or speech."
        ),
        plain_answer="Machine learning trains a computer with many examples so it learns to recognize patterns on its own.",
        example="In SignAI's Training Lab, you record hand samples for signs like HELLO or YES, and a neural network learns to classify them.",
        hindi_answer="मशीन लर्निंग में कंप्यूटर उदाहरणों और डेटा से खुद पैटर्न पहचानना सीखता है।",
    ),
    KnowledgeEntry(
        topic="mediapipe_hand_tracking",
        patterns=("hand tracking", "mediapipe", "landmarks", "how camera detects hands", "two hands"),
        answer=(
            "SignAI uses MediaPipe Hands locally in your browser to locate 21 3D landmarks on each hand (wrist, knuckles, and fingertips). "
            "From those joint angles and distances, our classifier recognizes both static A–Z letters and dynamic two-hand movements."
        ),
        plain_answer="The camera finds 21 key points on each hand locally in your browser and measures finger bends and movement.",
        example="Because only joint coordinates are analyzed, J and Z motion paths and two-hand signs like HELP work without uploading your video.",
        hindi_answer="SignAI आपके ब्राउज़र में MediaPipe की मदद से हर हाथ के 21 पॉइंट्स ट्रैक करके साइन पहचानता है।",
    ),
    KnowledgeEntry(
        topic="asl_overview",
        patterns=("american sign language", "what is asl", "asl grammar", "difference between asl and english", "fingerspelling"),
        answer=(
            "American Sign Language (ASL) is a complete visual language with its own grammar, spatial cues, "
            "and Non-Manual Markers like eyebrow raises for yes/no questions. Fingerspelling spells names or specific English words A–Z."
        ),
        plain_answer="ASL is a full visual language that uses hand shapes, movement, and facial expressions.",
        example="For instance, WH-questions (WHO, WHAT, WHERE) use furrowed eyebrows, while J and Z draw shapes in the air.",
    ),
    KnowledgeEntry(
        topic="photosynthesis",
        patterns=("photosynthesis", "how plants make food", "chlorophyll", "sunlight plants"),
        answer=(
            "Photosynthesis is how green plants, algae, and some bacteria convert sunlight, water, and carbon dioxide "
            "into glucose (food energy) and release oxygen into the air."
        ),
        plain_answer="Plants use sunlight, water, and air to make their own food and release oxygen.",
        example="Inside plant leaves, green chlorophyll captures sunlight to turn 6CO2 + 6H2O into sugar and oxygen.",
        hindi_answer="प्रकाश संश्लेषण (Photosynthesis) वह प्रक्रिया है जिससे पौधे धूप, पानी और कार्बन डाइऑक्साइड से भोजन और ऑक्सीजन बनाते हैं।",
    ),
    KnowledgeEntry(
        topic="gravity",
        patterns=("gravity", "why things fall", "newton gravity", "orbit"),
        answer=(
            "Gravity is the natural force of attraction between objects with mass. Earth's gravity pulls objects toward its center "
            "and keeps the Moon and satellites in steady orbit."
        ),
        plain_answer="Gravity is the force that pulls things together, keeps our feet on Earth, and keeps planets in orbit.",
        example="When you drop a ball, Earth's gravity accelerates it downward at about 9.8 meters per second squared.",
    ),
    KnowledgeEntry(
        topic="solar_system",
        patterns=("solar system", "planets", "sun earth moon", "how many planets"),
        answer=(
            "Our solar system has eight planets orbiting the Sun: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, and Neptune. "
            "Earth is the third planet and has liquid water and a protective atmosphere."
        ),
        plain_answer="Eight planets travel around the Sun. Earth is the third planet from the Sun.",
        example="Jupiter is the largest gas giant planet, while Mars is often called the Red Planet because of iron oxide dust.",
    ),
    KnowledgeEntry(
        topic="water_cycle",
        patterns=("water cycle", "rain clouds evaporation", "where does rain come from"),
        answer=(
            "The water cycle moves water continuously around Earth: heat from the Sun evaporates water into vapor, "
            "vapor cools into clouds (condensation), falls as rain or snow (precipitation), and flows back to rivers and oceans."
        ),
        plain_answer="Sun heats water into vapor, vapor forms clouds, and clouds fall back down as rain.",
        example="Morning dew on grass is an everyday example of water vapor condensing back into liquid droplets.",
    ),
    KnowledgeEntry(
        topic="internet_computers",
        patterns=("how internet works", "what is internet", "http website", "wifi"),
        answer=(
            "The internet is a global network of computers connected by fiber-optic cables, routers, and wireless links. "
            "Information is split into small packets addressed with IP numbers so websites and messages arrive reliably."
        ),
        plain_answer="The internet connects computers worldwide so they can send small data packets back and forth quickly.",
        example="When you open a page, your browser sends an HTTP request to a server, which sends back HTML, styles, and scripts.",
    ),
    KnowledgeEntry(
        topic="programming",
        patterns=("python", "javascript", "react", "what is coding", "programming language"),
        answer=(
            "Programming is writing step-by-step instructions a computer can execute. "
            "Python is popular for AI and backend APIs like SignAI's FastAPI server, while React and TypeScript power interactive web interfaces."
        ),
        plain_answer="Coding means writing clear instructions so computers can build apps, websites, or AI models.",
        example="In SignAI, Python trains the hand-sign neural networks while React + Three.js render the 3D signing avatar.",
    ),
    KnowledgeEntry(
        topic="health_water_sleep",
        patterns=("drink water", "sleep", "healthy habits", "i am tired", "hungry", "food", "water"),
        answer=(
            "Staying hydrated with clean water, eating balanced food, and getting 7–9 hours of sleep helps your focus and energy. "
            "If you need something right now, tell me and I can help phrase or sign it clearly."
        ),
        plain_answer="Drinking water, eating good food, and resting well keep your body healthy and strong.",
        example="You can also sign WATER, EAT, or NEED to practice everyday communication words.",
    ),
    KnowledgeEntry(
        topic="emotion_support",
        patterns=("i am sad", "sorry", "feel lonely", "stressed", "nervous", "happy", "love"),
        answer=(
            "Thank you for sharing how you feel. Taking slow breaths or talking things through one step at a time can really help—and I am right here to chat with you."
        ),
        plain_answer="I hear you. Thank you for telling me. Take your time—I am here to help.",
        example="If you are feeling happy or want to share encouragement, try signing LOVE, HAPPY, or FRIEND!",
        hindi_answer="अपनी बात साझा करने के लिए धन्यवाद। मैं आपकी बात सुनने और मदद करने के लिए यहाँ हूँ।",
    ),
    KnowledgeEntry(
        topic="emergency_help",
        patterns=("hospital", "doctor", "emergency", "hurt", "pain", "need help"),
        answer=(
            "If this is a medical or safety emergency, please contact local emergency services right away or ask someone nearby for immediate assistance. "
            "I can display or speak clear text like 'I need medical help' if you need to show someone."
        ),
        plain_answer="If there is an emergency, call emergency services or show someone nearby for fast help.",
        example="You can type 'Need doctor please' and click Speak Sentence so anyone nearby hears it clearly.",
    ),
)


def _tokenize(text: str) -> list[str]:
    words = [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in _STOP_WORDS]
    if not words:
        words = re.findall(r"[a-z0-9]+", text.lower())
    bigrams = [f"{words[i]}_{words[i + 1]}" for i in range(len(words) - 1)]
    return words + bigrams


class _TfIdfRetriever:
    """In-memory NumPy TF-IDF cosine-similarity index built once over KNOWLEDGE_CORPUS."""

    def __init__(self, entries: tuple[KnowledgeEntry, ...]) -> None:
        self.entries = entries
        docs = [
            _tokenize(" ".join(entry.patterns) + " " + entry.topic.replace("_", " ") + " " + entry.answer)
            for entry in entries
        ]
        df: dict[str, int] = {}
        for doc in docs:
            for term in set(doc):
                df[term] = df.get(term, 0) + 1

        self.vocab = {term: idx for idx, term in enumerate(sorted(df))}
        n_docs = len(docs)
        self.idf = np.zeros(len(self.vocab), dtype=np.float32)
        for term, idx in self.vocab.items():
            self.idf[idx] = math.log((1.0 + n_docs) / (1.0 + df[term])) + 1.0

        matrix = np.zeros((n_docs, len(self.vocab)), dtype=np.float32)
        for row_idx, doc in enumerate(docs):
            for term in doc:
                col_idx = self.vocab.get(term)
                if col_idx is not None:
                    matrix[row_idx, col_idx] += 1.0
        matrix *= self.idf
        norms = np.linalg.norm(matrix, axis=1, keepdims=True)
        norms[norms == 0] = 1.0
        self.doc_matrix = matrix / norms

    def search(self, query: str) -> tuple[KnowledgeEntry, float]:
        tokens = _tokenize(query)
        vec = np.zeros(len(self.vocab), dtype=np.float32)
        for term in tokens:
            idx = self.vocab.get(term)
            if idx is not None:
                vec[idx] += 1.0
        vec *= self.idf
        norm = float(np.linalg.norm(vec))
        if norm == 0.0:
            return self.entries[0], 0.0
        vec /= norm
        scores = self.doc_matrix @ vec
        best_idx = int(np.argmax(scores))
        return self.entries[best_idx], float(scores[best_idx])


_RETRIEVER = _TfIdfRetriever(KNOWLEDGE_CORPUS)


def _safe_eval_math(expression: str) -> float | None:
    cleaned = expression.strip().lower()
    cleaned = re.sub(r"\b(what is|calculate|compute|solve|equals?)\b", "", cleaned)
    cleaned = cleaned.replace("×", "*").replace("÷", "/").replace("^", "**").strip(" ?.")
    if not cleaned or not re.fullmatch(r"[0-9\s+\-*/().%]+", cleaned):
        return None
    try:
        tree = ast.parse(cleaned, mode="eval")
    except SyntaxError:
        return None

    def _eval(node: ast.AST) -> float:
        if isinstance(node, ast.Expression):
            return _eval(node.body)
        if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
            return float(node.value)
        if isinstance(node, ast.BinOp) and type(node.op) in _BINARY_OPS:
            right = _eval(node.right)
            if isinstance(node.op, ast.Div) and abs(right) < 1e-12:
                raise ZeroDivisionError("division by zero")
            return float(_BINARY_OPS[type(node.op)](_eval(node.left), right))
        if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY_OPS:
            return float(_UNARY_OPS[type(node.op)](_eval(node.operand)))
        raise ValueError("Unsupported math expression")

    try:
        result = _eval(tree)
        return result if math.isfinite(result) else None
    except Exception:
        return None


def _extract_user_name(history: list[dict[str, str]], message: str) -> str | None:
    combined = [*[h.get("content", "") for h in history if h.get("role") == "user"], message]
    for text in reversed(combined):
        m = re.search(r"\bmy name is\s+([A-Za-z][A-Za-z'\-]{1,24})\b", text, re.IGNORECASE)
        if m:
            return m.group(1).capitalize()
    return None


def generate_local_assistant_reply(
    message: str,
    history: list[dict[str, str]] | None = None,
    response_language: str = "English",
    plain_english: bool = False,
) -> str:
    """Generate a fast, context-aware reply using the built-in SignAI Mini local model."""
    cleaned = message.strip()
    if not cleaned:
        return "Please sign, speak, or type a question so I can help."

    hist = history or []
    lower = cleaned.lower()

    # 1. Explicit ASL fingerspelling request ("spell Bridge")
    spell_match = re.search(r"\bspell\s+([a-z]{2,18})\b", lower)
    if spell_match:
        target = spell_match.group(1).upper()
        return f"Here is how you fingerspell {target} in ASL: {' - '.join(target)}."

    # 2. Safe numeric math evaluation
    math_res = _safe_eval_math(cleaned)
    if math_res is not None:
        formatted = str(int(math_res)) if math_res.is_integer() else f"{math_res:.4f}".rstrip("0").rstrip(".")
        return f"The answer is {formatted}." if plain_english else f"That calculates to {formatted}."

    # 3. Current date/time query
    if re.search(r"\bwhat (time|day|date) is it\b|\bcurrent time\b|\btoday'?s date\b", lower):
        now = datetime.now()
        return f"It is currently {now.strftime('%I:%M %p').lstrip('0')} on {now.strftime('%A, %B %d, %Y')}."

    # 4. Name memory across conversation turns
    user_name = _extract_user_name(hist, cleaned)
    if re.search(r"\bwhat is my name\b|\bwho am i\b", lower):
        if user_name:
            return f"Your name is {user_name}!"
        return "You have not told me your name yet. Say 'My name is ...' and I will remember it."
    if re.match(r"^(hi|hello)?\s*,?\s*my name is\s+[a-z]", lower) and user_name:
        return f"Nice to meet you, {user_name}! I am SignAI. How can I help you today?"

    # 5. Follow-up intent ("give me an example", "explain simpler", "tell me more")
    is_followup = bool(
        re.search(r"\b(example|for instance|tell me more|explain simpler|simpler|elaborate|why|how so)\b", lower)
    )
    if is_followup and hist:
        last_user_turns = [h.get("content", "") for h in hist if h.get("role") == "user"]
        if last_user_turns:
            prev_entry, prev_score = _RETRIEVER.search(last_user_turns[-1])
            if prev_score >= 0.14:
                if "simpler" in lower:
                    return prev_entry.plain_answer
                return prev_entry.example

    # 6. TF-IDF retrieval over SignAI Mini knowledge base
    entry, score = _RETRIEVER.search(cleaned)
    if score >= 0.15:
        if response_language == "Hindi" and entry.hindi_answer:
            return entry.hindi_answer
        if plain_english:
            return entry.plain_answer
        return entry.answer

    # 7. Honest conversational fallback referencing previous context if available
    if user_name:
        intro = f"{user_name}, I understood your message: \"{cleaned}\"."
    else:
        intro = f"I received your message: \"{cleaned}\"."

    if plain_english:
        return (
            f"{intro} I am running on SignAI Mini (offline mode), so I can help best with everyday chat, "
            "ASL questions, science basics, or math. Add OpenAI billing credits anytime for full cloud knowledge."
        )
    return (
        f"{intro} I am answering with the built-in SignAI Mini offline model, which covers everyday conversation, "
        "ASL communication, math, and core science/tech topics. For open-ended world knowledge, add OpenAI billing credits when ready."
    )


async def stream_local_assistant_reply(
    message: str,
    cancel_key: str | None = None,
    history: list[dict[str, str]] | None = None,
    response_language: str = "English",
    plain_english: bool = False,
    cancel_events: dict[str, asyncio.Event] | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """Stream local SignAI Mini tokens smoothly over SSE so the UI feels responsive."""
    reply = generate_local_assistant_reply(
        message=message,
        history=history,
        response_language=response_language,
        plain_english=plain_english,
    )

    tokens = reply.split(" ")
    assembled: list[str] = []
    cancel_event = cancel_events.get(cancel_key) if cancel_key and cancel_events else None

    for idx, word in enumerate(tokens):
        if cancel_event and cancel_event.is_set():
            yield {
                "type": "stopped",
                "content": " ".join(assembled),
                "model": LOCAL_MODEL_ID,
                "response_id": None,
            }
            return
        piece = word if idx == 0 else " " + word
        assembled.append(word)
        yield {"type": "delta", "delta": piece}
        await asyncio.sleep(0.018)

    yield {
        "type": "done",
        "content": reply,
        "model": LOCAL_MODEL_ID,
        "response_id": None,
    }
