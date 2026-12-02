"""Unified inference engine combining static MLP + dynamic GRU models with UNKNOWN threshold rejection."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from feature_engineering import extract_sequence_features, extract_static_features
from nn_engine import load_model_json, predict_dynamic_gru, predict_static_mlp

MODELS_DIR = Path(__file__).resolve().parents[1] / "ml" / "models"
DEFAULT_CONFIDENCE_THRESHOLD = 0.72


class SignPredictor:
    def __init__(self, confidence_threshold: float = DEFAULT_CONFIDENCE_THRESHOLD) -> None:
        self.confidence_threshold = confidence_threshold
        self.alphabet_model: dict[str, Any] | None = None
        self.dynamic_model: dict[str, Any] | None = None
        self.reload()

    def reload(self) -> None:
        alpha_path = MODELS_DIR / "alphabet_model.json"
        dyn_path = MODELS_DIR / "dynamic_model.json"
        self.alphabet_model = load_model_json(alpha_path) if alpha_path.exists() else None
        self.dynamic_model = load_model_json(dyn_path) if dyn_path.exists() else None

    def predict_static(self, left_landmarks: list | None, right_landmarks: list | None) -> dict[str, Any]:
        if not self.alphabet_model:
            return {
                "token": "UNKNOWN",
                "confidence": 0.0,
                "status": "model_not_trained",
                "hands": _describe_hands(left_landmarks, right_landmarks),
            }
        vec = extract_static_features(left_landmarks, right_landmarks)
        label, conf, _ = predict_static_mlp(self.alphabet_model, vec)
        accepted = label != "UNKNOWN" and conf >= self.confidence_threshold
        return {
            "token": label if accepted else "UNKNOWN",
            "raw_token": label,
            "confidence": round(conf, 4),
            "status": "Recognized" if accepted else "Low Confidence",
            "hands": _describe_hands(left_landmarks, right_landmarks),
        }

    def predict_dynamic(self, frames: list[dict]) -> dict[str, Any]:
        if not self.dynamic_model:
            return {
                "token": "UNKNOWN",
                "confidence": 0.0,
                "status": "model_not_trained",
                "hands": "None",
            }
        seq_len = int(self.dynamic_model.get("seq_len", 30))
        seq = extract_sequence_features(frames, seq_len=seq_len)
        label, conf, _ = predict_dynamic_gru(self.dynamic_model, seq)
        accepted = label != "UNKNOWN" and conf >= self.confidence_threshold
        last = frames[-1] if frames else {}
        return {
            "token": label if accepted else "UNKNOWN",
            "raw_token": label,
            "confidence": round(conf, 4),
            "status": "Recognized" if accepted else "Low Confidence",
            "hands": _describe_hands(last.get("left"), last.get("right")),
        }


def _describe_hands(left_landmarks: list | None, right_landmarks: list | None) -> str:
    has_l = bool(left_landmarks and len(left_landmarks) >= 21)
    has_r = bool(right_landmarks and len(right_landmarks) >= 21)
    if has_l and has_r:
        return "Both"
    if has_l:
        return "Left"
    if has_r:
        return "Right"
    return "None"
