"""Validated ASL sign library loader (shared with avatar/sign_library)."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

_MANIFEST_PATH = (
    Path(__file__).resolve().parents[3]
    / "avatar"
    / "sign_library"
    / "starter_signs.json"
)


@lru_cache(maxsize=1)
def load_sign_library() -> list[dict[str, Any]]:
    """Load validated sign definitions from avatar/sign_library/starter_signs.json."""
    if not _MANIFEST_PATH.exists():
        return []
    data = json.loads(_MANIFEST_PATH.read_text(encoding="utf-8"))
    return list(data.get("signs", []))


def get_supported_sign_ids() -> list[str]:
    """Return validated ASL sign clip IDs available to the 3D avatar."""
    return [str(entry["id"]) for entry in load_sign_library() if "id" in entry]
