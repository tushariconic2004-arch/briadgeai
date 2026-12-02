"""Unit and API tests for SignAI FastAPI backend."""

import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.ai.asl_translation import build_asl_plan
from app.main import app
from app.services.animation_service import get_supported_sign_ids


class BackendTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(app)

    def test_sign_library_loads(self) -> None:
        ids = get_supported_sign_ids()
        self.assertGreaterEqual(len(ids), 30)
        self.assertIn("HELLO", ids)
        self.assertIn("THANK_YOU", ids)
        self.assertIn("HELP", ids)
        self.assertIn("FRIEND", ids)

    def test_spell_request_triggers_fingerspelling(self) -> None:
        with patch("app.ai.chatbot.get_openai_api_key", return_value=""):
            response = self.client.post(
                "/api/chat",
                json={
                    "message": "spell Bridge",
                    "plain_english": True,
                    "history": [],
                },
            )
        self.assertEqual(response.status_code, 200)
        gloss_ids = [item["id"] for item in response.json()["asl_plan"]["glosses"]]
        self.assertIn("FS:BRIDGE", gloss_ids)

    def test_asl_plan_matches_phrases_fingerspelling_and_question_nmm(self) -> None:
        plan = build_asl_plan("Hello Alex! Thank you, how can I help?")
        gloss_ids = [item["id"] for item in plan["glosses"]]
        self.assertIn("HELLO", gloss_ids)
        self.assertIn("FS:ALEX", gloss_ids)
        self.assertIn("THANK_YOU", gloss_ids)
        self.assertIn("HOW", gloss_ids)
        self.assertIn("HELP", gloss_ids)
        self.assertIn("NMM_WH_Q", gloss_ids)
        self.assertIn(plan["coverage"], ("full", "partial"))

    def test_asl_plan_handles_unmatched_text_honestly(self) -> None:
        plan = build_asl_plan("Photosynthesis converts electromagnetic radiation.")
        self.assertEqual(plan["coverage"], "none")
        self.assertEqual(plan["glosses"], [])

    def test_chat_endpoint_returns_reply_and_plan(self) -> None:
        with patch("app.ai.chatbot.get_openai_api_key", return_value=""):
            response = self.client.post(
                "/api/chat",
                json={
                    "message": "Hello, can you help?",
                    "plain_english": True,
                    "history": [],
                },
            )
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("Hello!", body["reply"])
        self.assertIn("asl_plan", body)
        self.assertGreater(len(body["asl_plan"]["glosses"]), 0)


if __name__ == "__main__":
    unittest.main()
