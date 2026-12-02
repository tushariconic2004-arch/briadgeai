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

    def test_part12_asl_linguistic_checklist_cases(self) -> None:
        # My name is Tushar -> ME NAME FS:TUSHAR
        name_plan = build_asl_plan("My name is Tushar")
        self.assertEqual([g["id"] for g in name_plan["glosses"]], ["ME", "NAME", "FS:TUSHAR"])
        self.assertIn("Fingerspelling", name_plan["asl_structure"])

        # I want water -> Topic-Object-Verb SOV reorder: ME WATER WANT
        want_plan = build_asl_plan("I want water")
        self.assertEqual([g["id"] for g in want_plan["glosses"]], ["ME", "WATER", "WANT"])

        # I am happy -> drops English copula 'am': ME HAPPY
        happy_plan = build_asl_plan("I am happy")
        self.assertEqual([g["id"] for g in happy_plan["glosses"]], ["ME", "HAPPY"])

        # How are you? -> WH-final YOU HOW + NMM_WH_Q
        how_plan = build_asl_plan("How are you?")
        self.assertEqual([g["id"] for g in how_plan["glosses"]], ["YOU", "HOW", "NMM_WH_Q"])

        # I love you -> compound I_LOVE_YOU
        ily_plan = build_asl_plan("I love you")
        self.assertEqual([g["id"] for g in ily_plan["glosses"]], ["I_LOVE_YOU"])

        # Educational phrases ("What is artificial intelligence?", "Explain machine learning")
        ai_plan = build_asl_plan("What is artificial intelligence?")
        self.assertIn("WHAT", [g["id"] for g in ai_plan["glosses"]])
        ml_plan = build_asl_plan("Explain machine learning")
        self.assertEqual([g["id"] for g in ml_plan["glosses"]], ["HOW", "LEARN"])


if __name__ == "__main__":
    unittest.main()
