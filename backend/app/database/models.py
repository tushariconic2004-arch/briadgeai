"""Database CRUD helpers for users, preferences, conversations, and messages."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
from typing import Any
import uuid

from app.database.database import get_connection


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def ensure_user(user_id: str, display_name: str = "SignAI User", db_path: Path | None = None) -> dict[str, Any]:
    now = _utc_now()
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            conn.execute(
                "INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)",
                (user_id, display_name, now),
            )
            conn.execute(
                """
                INSERT INTO user_preferences
                (user_id, auto_speak, speech_rate, voice_name, response_language, plain_english, updated_at)
                VALUES (?, 1, 1.0, 'alloy', 'English', 0, ?)
                """,
                (user_id, now),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return dict(row)  # type: ignore[arg-type]


def get_preferences(user_id: str, db_path: Path | None = None) -> dict[str, Any]:
    ensure_user(user_id, db_path=db_path)
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM user_preferences WHERE user_id = ?", (user_id,)
        ).fetchone()
        data = dict(row)  # type: ignore[arg-type]
        data["auto_speak"] = bool(data["auto_speak"])
        data["plain_english"] = bool(data["plain_english"])
        return data


def update_preferences(
    user_id: str,
    patch: dict[str, Any],
    db_path: Path | None = None,
) -> dict[str, Any]:
    current = get_preferences(user_id, db_path=db_path)
    now = _utc_now()
    merged = {
        "auto_speak": 1 if patch.get("auto_speak", current["auto_speak"]) else 0,
        "speech_rate": float(patch.get("speech_rate", current["speech_rate"])),
        "voice_name": str(patch.get("voice_name", current["voice_name"])),
        "response_language": str(patch.get("response_language", current["response_language"])),
        "plain_english": 1 if patch.get("plain_english", current["plain_english"]) else 0,
    }
    with get_connection(db_path) as conn:
        conn.execute(
            """
            UPDATE user_preferences
            SET auto_speak = ?, speech_rate = ?, voice_name = ?, response_language = ?, plain_english = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (
                merged["auto_speak"],
                merged["speech_rate"],
                merged["voice_name"],
                merged["response_language"],
                merged["plain_english"],
                now,
                user_id,
            ),
        )
    return get_preferences(user_id, db_path=db_path)


def create_conversation(
    user_id: str,
    title: str = "New Conversation",
    response_language: str = "English",
    db_path: Path | None = None,
) -> dict[str, Any]:
    ensure_user(user_id, db_path=db_path)
    conv_id = str(uuid.uuid4())
    now = _utc_now()
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO conversations (id, user_id, title, openai_previous_response_id, response_language, created_at, updated_at)
            VALUES (?, ?, ?, NULL, ?, ?, ?)
            """,
            (conv_id, user_id, title.strip() or "New Conversation", response_language, now, now),
        )
        row = conn.execute("SELECT * FROM conversations WHERE id = ?", (conv_id,)).fetchone()
        return dict(row)  # type: ignore[arg-type]


def list_conversations(user_id: str, db_path: Path | None = None) -> list[dict[str, Any]]:
    ensure_user(user_id, db_path=db_path)
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT c.*, COUNT(m.id) AS message_count
            FROM conversations c
            LEFT JOIN messages m ON m.conversation_id = c.id
            WHERE c.user_id = ?
            GROUP BY c.id
            ORDER BY c.updated_at DESC
            """,
            (user_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def get_conversation(
    conversation_id: str,
    user_id: str,
    db_path: Path | None = None,
) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        conv = conn.execute(
            "SELECT * FROM conversations WHERE id = ? AND user_id = ?",
            (conversation_id, user_id),
        ).fetchone()
        if conv is None:
            return None
        msg_rows = conn.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
            (conversation_id,),
        ).fetchall()

        messages = []
        for r in msg_rows:
            item = dict(r)
            raw_plan = item.pop("asl_plan_json", None)
            item["asl_plan"] = json.loads(raw_plan) if raw_plan else None
            messages.append(item)

        data = dict(conv)
        data["messages"] = messages
        return data


def update_conversation_state(
    conversation_id: str,
    user_id: str,
    previous_response_id: str | None = None,
    title: str | None = None,
    response_language: str | None = None,
    db_path: Path | None = None,
) -> None:
    now = _utc_now()
    with get_connection(db_path) as conn:
        if previous_response_id is not None:
            conn.execute(
                "UPDATE conversations SET openai_previous_response_id = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (previous_response_id, now, conversation_id, user_id),
            )
        if title is not None:
            conn.execute(
                "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (title[:80], now, conversation_id, user_id),
            )
        if response_language is not None:
            conn.execute(
                "UPDATE conversations SET response_language = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (response_language, now, conversation_id, user_id),
            )


def add_message(
    conversation_id: str,
    role: str,
    content: str,
    input_method: str,
    response_language: str = "English",
    asl_plan: dict[str, Any] | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    msg_id = str(uuid.uuid4())
    now = _utc_now()
    plan_json = json.dumps(asl_plan) if asl_plan is not None else None
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO messages (id, conversation_id, role, content, input_method, response_language, asl_plan_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (msg_id, conversation_id, role, content, input_method, response_language, plan_json, now),
        )
        conn.execute(
            "UPDATE conversations SET updated_at = ? WHERE id = ?",
            (now, conversation_id),
        )
        row = conn.execute("SELECT * FROM messages WHERE id = ?", (msg_id,)).fetchone()
        data = dict(row)  # type: ignore[arg-type]
        raw_plan = data.pop("asl_plan_json", None)
        data["asl_plan"] = json.loads(raw_plan) if raw_plan else None
        return data


def delete_conversation(
    conversation_id: str,
    user_id: str,
    db_path: Path | None = None,
) -> bool:
    with get_connection(db_path) as conn:
        cur = conn.execute(
            "DELETE FROM conversations WHERE id = ? AND user_id = ?",
            (conversation_id, user_id),
        )
        return cur.rowcount > 0
