"""Constrained English-to-ASL gloss planning backed by starter_signs.json."""

import re
from typing import Any

from app.services.animation_service import load_sign_library

_WH_WORDS = {"what", "where", "who", "when", "why", "how"}
_STOP_PROPER = {
    "I", "The", "A", "An", "It", "Yes", "No", "You", "We", "They",
    "Hello", "Please", "SignAI", "Let", "Here", "Sure", "My", "How", "What",
}


def _tokenize_english(text: str) -> list[str]:
    return re.findall(r"[a-zA-Z0-9']+|[.!?]", text)


def _extract_spell_targets(raw_words: list[str]) -> list[str]:
    """Extract explicit 'spell X' targets or short mid-sentence capitalized terms."""
    targets: list[str] = []
    at_sentence_start = True
    for idx, word in enumerate(raw_words):
        if word in {".", "!", "?"}:
            at_sentence_start = True
            continue
        clean = re.sub(r"[^a-zA-Z]", "", word)
        if not clean:
            continue
        prev = raw_words[idx - 1].lower() if idx > 0 else ""
        if prev in {"spell", "fingerspell"} and 1 <= len(clean) <= 14:
            targets.append(clean.upper())
        elif not at_sentence_start and clean[0].isupper() and clean not in _STOP_PROPER and 2 <= len(clean) <= 10:
            targets.append(clean.upper())
        at_sentence_start = False
    return targets[:2]


def build_asl_plan(english_text: str) -> dict[str, Any]:
    """Map an English reply strictly to validated sign IDs or explicit fingerspelling/fallback.

    Important: This deterministic v1 mapper does not claim full English-to-ASL grammar
    translation; it matches validated starter vocabulary, adds fingerspelling tokens
    for explicit spelling/proper nouns, adds question NMM markers where appropriate,
    and explicitly reports full, partial, or none coverage.
    """
    signs = load_sign_library()
    if not signs:
        return {
            "coverage": "none",
            "note": "Validated ASL sign library not found; showing English text only.",
            "glosses": [],
        }

    synonym_to_sign: dict[str, dict[str, Any]] = {}
    for sign in signs:
        for syn in sign.get("synonyms", []):
            synonym_to_sign[str(syn).lower()] = sign

    raw_words = [w for w in _tokenize_english(english_text) if w not in {".", "!", "?"}]
    if not raw_words:
        return {
            "coverage": "none",
            "note": "Empty text; no ASL sequence generated.",
            "glosses": [],
        }

    words = [w.lower() for w in raw_words]
    spell_targets = set(_extract_spell_targets(_tokenize_english(english_text)))
    glosses: list[dict[str, Any]] = []
    matched_word_count = 0
    idx = 0

    while idx < len(words):
        two_word = f"{words[idx]} {words[idx + 1]}" if idx + 1 < len(words) else ""
        matched_sign = synonym_to_sign.get(two_word)
        if matched_sign:
            matched_word_count += 2
            idx += 2
        else:
            matched_sign = synonym_to_sign.get(words[idx])
            if matched_sign:
                matched_word_count += 1
            else:
                upper_clean = re.sub(r"[^A-Z]", "", raw_words[idx].upper())
                if upper_clean in spell_targets:
                    glosses.append(
                        {
                            "id": f"FS:{upper_clean}",
                            "label": f"FS:{upper_clean}",
                            "kind": "fingerspell",
                            "durationMs": max(650, len(upper_clean) * 340),
                        }
                    )
                    matched_word_count += 1
                    spell_targets.discard(upper_clean)
            idx += 1

        if matched_sign:
            if not glosses or glosses[-1]["id"] != matched_sign["id"]:
                glosses.append(
                    {
                        "id": matched_sign["id"],
                        "label": matched_sign["gloss"],
                        "kind": "sign",
                        "durationMs": int(matched_sign.get("durationMs", 900)),
                    }
                )

    if "?" in english_text:
        is_wh = any(w in _WH_WORDS for w in words)
        glosses.append(
            {
                "id": "NMM_WH_Q" if is_wh else "NMM_YN_Q",
                "label": "[NMM:WH-Question]" if is_wh else "[NMM:Yes/No-Question]",
                "kind": "nmm",
                "durationMs": 500,
            }
        )

    if not glosses or (len(glosses) == 1 and glosses[0]["kind"] == "nmm"):
        return {
            "coverage": "none",
            "note": (
                "No validated starter signs matched this answer — showing full English text. "
                "Expand avatar/sign_library to sign more concepts."
            ),
            "glosses": [],
        }

    coverage = "full" if matched_word_count >= max(1, len(words) // 2) else "partial"
    note = (
        "Validated starter ASL gloss sequence."
        if coverage == "full"
        else f"Partial ASL coverage ({matched_word_count}/{len(words)} words matched starter signs); read full English text alongside the avatar."
    )

    return {
        "coverage": coverage,
        "note": note,
        "glosses": glosses[:10],
    }
