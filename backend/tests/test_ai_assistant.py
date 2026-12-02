"""Unit and API tests for SignAI Assistant (SQLite memory, ownership, OpenAI SDK flows, TTS/STT routes)."""

from __future__ import annotations

from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch

from fastapi.testclient import TestClient

from app.config import settings
from app.database.database import init_db
from app.database import models as db_models
from app.main import app


class AiAssistantTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = Path(self.tmp_dir.name) / "test_signai.db"
        self.orig_db = settings.database_path
        object.__setattr__(settings, "database_path", str(self.db_path))
        init_db(self.db_path)
        self.client = TestClient(app)

    def tearDown(self) -> None:
        object.__setattr__(settings, "database_path", self.orig_db)
        self.tmp_dir.cleanup()

    def test_conversation_persistence_and_ownership(self) -> None:
        conv = db_models.create_conversation("user_alpha", "AI Topic", "English")
        db_models.add_message(conv["id"], "user", "What is AI?", "sign", "English")
        db_models.add_message(conv["id"], "assistant", "AI simulates intelligence.", "sign", "English")

        loaded = db_models.get_conversation(conv["id"], "user_alpha")
        self.assertIsNotNone(loaded)
        self.assertEqual(len(loaded["messages"]), 2)

        # Different user must not see or delete user_alpha's conversation
        self.assertIsNone(db_models.get_conversation(conv["id"], "user_intruder"))
        self.assertFalse(db_models.delete_conversation(conv["id"], "user_intruder"))
        self.assertTrue(db_models.delete_conversation(conv["id"], "user_alpha"))

    def test_ai_config_and_preferences_endpoints(self) -> None:
        cfg = self.client.get("/api/ai/config")
        self.assertEqual(cfg.status_code, 200)
        body = cfg.json()
        self.assertIn("Hindi", body["languages"])
        self.assertIn("alloy", body["voices"])
        self.assertNotIn("openai_api_key", body)

        pref_put = self.client.put(
            "/api/ai/preferences",
            headers={"X-SignAI-User": "u_pref"},
            json={"auto_speak": False, "response_language": "Hindi", "speech_rate": 1.2},
        )
        self.assertEqual(pref_put.status_code, 200)
        self.assertEqual(pref_put.json()["response_language"], "Hindi")
        self.assertFalse(pref_put.json()["auto_speak"])

    def test_missing_openai_key_returns_503_honestly(self) -> None:
        with patch("app.ai.openai_service.get_openai_api_key", return_value=""):
            resp = self.client.post(
                "/api/ai/chat",
                headers={"X-SignAI-User": "u1"},
                json={"message": "Hello", "stream": False},
            )
            self.assertEqual(resp.status_code, 503)
            self.assertIn("OPENAI_API_KEY", resp.json()["detail"])

    def test_key_setup_endpoint_validates_format(self) -> None:
        bad = self.client.post("/api/ai/config/key", json={"api_key": "short bad key", "verify": False})
        self.assertEqual(bad.status_code, 400)

    def test_credit_exhausted_api_error_surfaces_clear_message(self) -> None:
        import httpx
        from openai import APIError
        from app.ai.openai_service import _map_openai_exception

        req = httpx.Request("POST", "https://api.openai.com/v1/responses")
        err = APIError("You have no credits remaining.", request=req, body={"code": "credit_balance_exhausted"})
        err.code = "credit_balance_exhausted"
        mapped = _map_openai_exception(err)
        self.assertEqual(mapped.status_code, 429)
        self.assertIn("credits are exhausted", mapped.message)

    def test_shared_conversation_across_sign_voice_and_text_with_mock_openai(self) -> None:
        mock_resp_1 = SimpleNamespace(id="resp_1", output_text="Artificial intelligence enables machines to learn.")
        mock_resp_2 = SimpleNamespace(id="resp_2", output_text="For example, SignAI translates signs and answers questions.")
        mock_client = SimpleNamespace(
            responses=SimpleNamespace(
                create=AsyncMock(side_effect=[mock_resp_1, mock_resp_2]),
            ),
            audio=SimpleNamespace(
                speech=SimpleNamespace(
                    create=AsyncMock(return_value=SimpleNamespace(aread=AsyncMock(return_value=b"ID3FAKEAUDIO"))),
                ),
                transcriptions=SimpleNamespace(
                    create=AsyncMock(return_value=SimpleNamespace(text="Give me an example.")),
                ),
            ),
        )

        with patch("app.ai.openai_service.get_openai_client", return_value=mock_client):
            # Turn 1: Sign Mode
            r1 = self.client.post(
                "/api/ai/sign-message",
                headers={"X-SignAI-User": "u_shared"},
                json={"message": "What is artificial intelligence?", "recognized_tokens": ["WHAT", "AI"], "confidence": 0.9},
            )
            self.assertEqual(r1.status_code, 200)
            conv_id = r1.json()["conversation_id"]

            # Turn 2: Voice Mode audio transcription + response in SAME conversation
            r2 = self.client.post(
                "/api/ai/voice-message",
                headers={"X-SignAI-User": "u_shared"},
                data={"conversation_id": conv_id, "response_language": "English"},
                files={"audio": ("mic.webm", b"A" * 200, "audio/webm")},
            )
            self.assertEqual(r2.status_code, 200)
            self.assertEqual(r2.json()["conversation_id"], conv_id)
            self.assertEqual(r2.json()["transcript"], "Give me an example.")

            # Verify previous_response_id was chained on Turn 2
            _, kwargs_2 = mock_client.responses.create.call_args_list[1]
            self.assertEqual(kwargs_2["previous_response_id"], "resp_1")

            # Verify TTS audio endpoint returns audio/mpeg
            tts = self.client.post("/api/ai/speech", json={"text": "Hello world", "voice": "alloy", "speed": 1.0})
            self.assertEqual(tts.status_code, 200)
            self.assertEqual(tts.headers["content-type"], "audio/mpeg")
            self.assertEqual(tts.content, b"ID3FAKEAUDIO")

    def test_local_mini_model_answers_questions_math_and_followups(self) -> None:
        r1 = self.client.post(
            "/api/ai/chat",
            headers={"X-SignAI-User": "u_local"},
            json={"message": "What is artificial intelligence?", "model": "signai-mini-local", "stream": False},
        )
        self.assertEqual(r1.status_code, 200)
        b1 = r1.json()
        self.assertEqual(b1["model"], "signai-mini-local")
        self.assertIn("Artificial intelligence", b1["reply"])
        conv_id = b1["conversation_id"]

        r2 = self.client.post(
            "/api/ai/chat",
            headers={"X-SignAI-User": "u_local"},
            json={
                "message": "Give me an example",
                "conversation_id": conv_id,
                "model": "signai-mini-local",
                "stream": False,
            },
        )
        self.assertEqual(r2.status_code, 200)
        self.assertIn("SignAI", r2.json()["reply"])

        r3 = self.client.post(
            "/api/ai/chat",
            headers={"X-SignAI-User": "u_local"},
            json={"message": "What is 15 * 4?", "model": "signai-mini-local", "stream": False},
        )
        self.assertEqual(r3.status_code, 200)
        self.assertIn("60", r3.json()["reply"])

    def test_auto_mode_falls_back_to_local_model_when_openai_credits_exhausted(self) -> None:
        import httpx
        from openai import APIError

        req = httpx.Request("POST", "https://api.openai.com/v1/responses")
        err = APIError("You have no credits remaining.", request=req, body={"code": "credit_balance_exhausted"})
        err.code = "credit_balance_exhausted"
        mock_client = SimpleNamespace(
            responses=SimpleNamespace(create=AsyncMock(side_effect=err))
        )
        with (
            patch("app.ai.openai_service.is_openai_configured", return_value=True),
            patch("app.ai.openai_service.get_openai_client", return_value=mock_client),
        ):
            resp = self.client.post(
                "/api/ai/chat",
                headers={"X-SignAI-User": "u_auto"},
                json={"message": "What is photosynthesis?", "model": "auto", "stream": False},
            )
            self.assertEqual(resp.status_code, 200)
            body = resp.json()
            self.assertEqual(body["model"], "signai-mini-local")
            self.assertIn("sunlight", body["reply"].lower())


if __name__ == "__main__":
    unittest.main()
