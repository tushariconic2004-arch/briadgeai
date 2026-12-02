"""ASL Linguistic Translation Engine backed by starter_signs.json.

Produces structured ASL grammatical representations (Topic-Comment / SOV / WH-final),
validated sign tokens with handshape, movement, timing, facial expressions (NMM),
and explicit fingerspelling/honest fallback when concepts are outside the lexicon.
"""

from __future__ import annotations

import re
from typing import Any

from app.services.animation_service import load_sign_library

_WH_WORDS = {"what", "where", "who", "when", "why", "how"}
_WH_SIGN_IDS = {"WHAT", "WHERE", "WHO", "WHEN", "WHY", "HOW"}
_ENGLISH_FUNCTION_SKIP = {
    "a", "an", "the", "is", "are", "was", "were", "be", "been",
    "to", "of", "for", "with", "do", "does", "did", "can", "could", "would",
}
_STOP_PROPER = {
    "I", "The", "A", "An", "It", "Yes", "No", "You", "We", "They",
    "Hello", "Please", "SignAI", "Let", "Here", "Sure", "My", "How", "What",
    "Where", "Who", "When", "Why", "Artificial", "Machine",
}


def _tokenize_english(text: str) -> list[str]:
    return re.findall(r"[a-zA-Z0-9']+|[.!?]", text)


def _extract_spell_targets(raw_words: list[str]) -> list[str]:
    """Extract explicit 'spell X' targets or short mid-sentence capitalized names."""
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


def _reorder_asl_grammar(glosses: list[dict[str, Any]], has_question: bool) -> tuple[list[dict[str, Any]], str]:
    """Apply core ASL grammatical ordering (Topic-Comment / SOV desire placement / WH-final)."""
    ordered = list(glosses)
    structure_tags: list[str] = []

    # 1. Move WANT/NEED after object noun when pattern is [ME/YOU, WANT/NEED, NOUN] -> [ME/YOU, NOUN, WANT/NEED]
    if (
        len(ordered) >= 3
        and ordered[0]["id"] in {"ME", "YOU", "WE"}
        and ordered[1]["id"] in {"WANT", "NEED"}
        and ordered[2]["id"] not in _WH_SIGN_IDS
    ):
        ordered[1], ordered[2] = ordered[2], ordered[1]
        structure_tags.append("Topic-Object-Verb (SOV)")

    # 2. WH-final movement in questions ("How are you?" -> YOU HOW [NMM:WH-Question])
    if has_question:
        wh_tokens = [g for g in ordered if g["id"] in _WH_SIGN_IDS]
        non_wh = [g for g in ordered if g["id"] not in _WH_SIGN_IDS]
        if wh_tokens and non_wh:
            ordered = non_wh + wh_tokens
            structure_tags.append("WH-Final + Furrowed Brows")
        else:
            structure_tags.append("Question NMM")

    if any(g.get("kind") == "fingerspell" for g in ordered):
        structure_tags.append("Fingerspelling (A-Z)")

    if not structure_tags:
        structure_tags.append("Direct ASL Gloss Sequence")

    return ordered, " · ".join(structure_tags)


def build_asl_plan(english_text: str) -> dict[str, Any]:
    """Translate an English utterance into a structured, validated ASL linguistic plan."""
    signs = load_sign_library()
    if not signs:
        return {
            "coverage": "none",
            "translation_meaning": english_text.strip(),
            "asl_structure": "English text fallback (sign lexicon missing)",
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
            "translation_meaning": "",
            "asl_structure": "Empty input",
            "note": "Empty text; no ASL sequence generated.",
            "glosses": [],
        }

    words = [w.lower() for w in raw_words]
    spell_targets = set(_extract_spell_targets(_tokenize_english(english_text)))
    glosses: list[dict[str, Any]] = []
    matched_word_count = 0
    idx = 0

    while idx < len(words):
        three_word = (
            f"{words[idx]} {words[idx + 1]} {words[idx + 2]}" if idx + 2 < len(words) else ""
        )
        two_word = f"{words[idx]} {words[idx + 1]}" if idx + 1 < len(words) else ""

        matched_sign = synonym_to_sign.get(three_word)
        if matched_sign:
            matched_word_count += 3
            idx += 3
        else:
            matched_sign = synonym_to_sign.get(two_word)
            if matched_sign:
                matched_word_count += 2
                idx += 2
            else:
                word_l = words[idx]
                # Skip English copula/function words unless explicitly requested
                if word_l in _ENGLISH_FUNCTION_SKIP and word_l not in synonym_to_sign:
                    idx += 1
                    continue

                matched_sign = synonym_to_sign.get(word_l)
                if matched_sign:
                    matched_word_count += 1
                elif word_l.isdigit():
                    glosses.append(
                        {
                            "id": f"NUMBER_{word_l}" if len(word_l) == 1 else f"FS:{word_l}",
                            "label": word_l if len(word_l) == 1 else f"#{word_l}",
                            "kind": "fingerspell",
                            "durationMs": max(700, len(word_l) * 340),
                            "handshape": f"ASL Number {word_l}",
                            "movement": "Hold upright number palm outward",
                            "expression": "neutral",
                        }
                    )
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
                                "handshape": f"Fingerspell {'-'.join(upper_clean)}",
                                "movement": "Hold wrist steady at shoulder height",
                                "expression": "neutral",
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
                        "handshape": matched_sign.get("handshape"),
                        "movement": matched_sign.get("movement"),
                        "expression": matched_sign.get("nmm", "neutral"),
                    }
                )

    has_question = "?" in english_text
    if not glosses:
        return {
            "coverage": "none",
            "translation_meaning": english_text.strip(),
            "asl_structure": "English text fallback (unmatched vocabulary)",
            "note": (
                "No validated starter signs matched this answer — showing full English text. "
                "Expand avatar/sign_library to sign more concepts."
            ),
            "glosses": [],
        }

    glosses, asl_structure = _reorder_asl_grammar(glosses, has_question=has_question)

    if has_question:
        is_wh = any(w in _WH_WORDS for w in words)
        glosses.append(
            {
                "id": "NMM_WH_Q" if is_wh else "NMM_YN_Q",
                "label": "[NMM:WH-Question]" if is_wh else "[NMM:Yes/No-Question]",
                "kind": "nmm",
                "durationMs": 500,
                "handshape": "Facial Non-Manual Marker",
                "movement": "Furrow brows and tilt head" if is_wh else "Raise brows and lean slightly forward",
                "expression": "questioning",
            }
        )

    meaningful_words = [w for w in words if w not in _ENGLISH_FUNCTION_SKIP]
    denom = max(1, len(meaningful_words))
    coverage = "full" if matched_word_count >= max(1, denom // 2) else "partial"
    note = (
        f"Validated ASL plan ({asl_structure})."
        if coverage == "full"
        else f"Partial ASL coverage ({matched_word_count}/{len(words)} words matched; {asl_structure}); read full English text alongside the avatar."
    )

    return {
        "coverage": coverage,
        "translation_meaning": english_text.strip(),
        "asl_structure": asl_structure,
        "note": note,
        "glosses": glosses[:12],
    }
