"""End-to-end tests for two-hand feature engineering, MLP/GRU training, evaluation, and FastAPI ML routes."""

from pathlib import Path
import sys
import tempfile
import unittest

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[2]
ML_DIR = REPO_ROOT / "ml"
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from feature_engineering import (  # noqa: E402
    DYNAMIC_FEATURE_DIM,
    STATIC_FEATURE_DIM,
    extract_sequence_features,
    extract_static_features,
)
from nn_engine import (  # noqa: E402
    compute_confusion_and_metrics,
    predict_dynamic_gru,
    predict_static_mlp,
    train_dynamic_gru,
    train_static_mlp,
)


def _make_hand(tip_y: float = -1.8) -> list[list[float]]:
    pts = [[0.0, 0.0, 0.0] for _ in range(21)]
    pts[9] = [0.0, -1.0, 0.0]
    pts[5] = [0.25, -0.95, 0.0]
    pts[17] = [-0.25, -0.95, 0.0]
    pts[8] = [0.25, tip_y, 0.0]
    return pts


class MlPipelineTests(unittest.TestCase):
    def test_two_hand_static_and_dynamic_feature_shapes(self) -> None:
        vec = extract_static_features(_make_hand(-1.8), _make_hand(-1.8))
        self.assertEqual(vec.shape, (STATIC_FEATURE_DIM,))
        self.assertEqual(vec[0], 1.0)
        self.assertEqual(vec[1], 1.0)

        seq = extract_sequence_features(
            [
                {"left": _make_hand(-1.2), "right": _make_hand(-1.2)},
                {"left": _make_hand(-1.8), "right": _make_hand(-1.8)},
            ],
            seq_len=30,
        )
        self.assertEqual(seq.shape, (30, DYNAMIC_FEATURE_DIM))

    def test_static_mlp_learns_and_evaluates_honestly(self) -> None:
        rng = np.random.default_rng(7)
        x_a = np.tile(extract_static_features(None, _make_hand(-1.9)), (12, 1)) + rng.normal(0, 0.02, (12, STATIC_FEATURE_DIM)).astype(np.float32)
        x_b = np.tile(extract_static_features(None, _make_hand(-0.4)), (12, 1)) + rng.normal(0, 0.02, (12, STATIC_FEATURE_DIM)).astype(np.float32)
        x = np.vstack([x_a, x_b])
        y = np.asarray([0] * 12 + [1] * 12, dtype=np.int64)
        labels = ["D", "S"]

        model = train_static_mlp(x[:20], y[:20], labels, epochs=60)
        preds = np.asarray(
            [labels.index(predict_static_mlp(model, x[i])[0]) for i in range(len(y))],
            dtype=np.int64,
        )
        metrics = compute_confusion_and_metrics(y, preds, labels)
        self.assertGreaterEqual(metrics["accuracy"], 0.85)
        self.assertEqual(len(metrics["confusion_matrix"]), 2)

    def test_single_hand_letter_training_generalizes_to_opposite_hand(self) -> None:
        # Train ONLY on right-hand landmarks for D and S, then test on left-hand landmarks
        right_d = _make_hand(-1.9)
        right_s = _make_hand(-0.4)
        left_d = [[-pt[0], pt[1], pt[2]] for pt in right_d]
        left_s = [[-pt[0], pt[1], pt[2]] for pt in right_s]

        x_train = np.stack(
            [extract_static_features(None, right_d), extract_static_features(right_d, None)] * 4
            + [extract_static_features(None, right_s), extract_static_features(right_s, None)] * 4,
            axis=0,
        )
        y_train = np.asarray([0] * 8 + [1] * 8, dtype=np.int64)
        model = train_static_mlp(x_train, y_train, ["D", "S"], epochs=70)

        pred_d, conf_d, _ = predict_static_mlp(model, extract_static_features(left_d, None))
        pred_s, conf_s, _ = predict_static_mlp(model, extract_static_features(left_s, None))
        self.assertEqual(pred_d, "D")
        self.assertEqual(pred_s, "S")
        self.assertGreater(conf_d, 0.75)
        self.assertGreater(conf_s, 0.75)

    def test_26_class_alphabet_mlp_converges(self) -> None:
        rng = np.random.default_rng(99)
        labels = [chr(c) for c in range(ord("A"), ord("Z") + 1)]
        prototypes = rng.normal(0.0, 1.0, size=(26, STATIC_FEATURE_DIM)).astype(np.float32)
        x_train = np.vstack([prototypes[i] + rng.normal(0, 0.08, (6, STATIC_FEATURE_DIM)).astype(np.float32) for i in range(26)])
        y_train = np.repeat(np.arange(26, dtype=np.int64), 6)
        x_test = np.vstack([prototypes[i] + rng.normal(0, 0.08, (2, STATIC_FEATURE_DIM)).astype(np.float32) for i in range(26)])
        y_test = np.repeat(np.arange(26, dtype=np.int64), 2)

        model = train_static_mlp(x_train, y_train, labels, epochs=120)
        preds = np.asarray(
            [labels.index(predict_static_mlp(model, x_test[i])[0]) for i in range(len(y_test))],
            dtype=np.int64,
        )
        metrics = compute_confusion_and_metrics(y_test, preds, labels)
        self.assertGreaterEqual(metrics["accuracy"], 0.9)
        self.assertEqual(len(metrics["confusion_matrix"]), 26)

    def test_dynamic_gru_learns_temporal_sequences(self) -> None:
        seq_eat = extract_sequence_features(
            [{"left": None, "right": _make_hand(-0.5 - 0.1 * t)} for t in range(10)],
            seq_len=15,
        )
        seq_wave = extract_sequence_features(
            [{"left": _make_hand(-1.8), "right": _make_hand(-1.8 + 0.1 * t)} for t in range(10)],
            seq_len=15,
        )
        x = np.stack([seq_eat] * 6 + [seq_wave] * 6, axis=0)
        y = np.asarray([0] * 6 + [1] * 6, dtype=np.int64)
        labels = ["EAT", "HELLO"]

        model = train_dynamic_gru(x, y, labels, hidden_size=16, epochs=50)
        pred_eat, conf_eat, _ = predict_dynamic_gru(model, seq_eat)
        pred_wave, conf_wave, _ = predict_dynamic_gru(model, seq_wave)
        self.assertEqual(pred_eat, "EAT")
        self.assertEqual(pred_wave, "HELLO")
        self.assertGreater(conf_eat, 0.6)
        self.assertGreater(conf_wave, 0.6)

    def test_fastapi_ml_gestures_endpoint(self) -> None:
        from fastapi.testclient import TestClient
        from app.main import app

        _ = tempfile.gettempdir()
        client = TestClient(app)
        resp = client.get("/api/ml/gestures")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertIn("alphabet", body["categories"])
        self.assertIn("dynamic_signs", body["categories"])
        self.assertEqual(len(body["categories"]["alphabet"]), 27)  # A-Z + UNKNOWN


if __name__ == "__main__":
    unittest.main()
