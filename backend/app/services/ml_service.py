"""Backend service bridging FastAPI routes with the ml/ dataset, training, and prediction modules."""

from __future__ import annotations

import json
from pathlib import Path
import sys
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
ML_DIR = REPO_ROOT / "ml"
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from collect_data import (  # noqa: E402
    ALPHABET_LABELS,
    DATASET_ROOT,
    DYNAMIC_WORD_LABELS,
    NUMBER_LABELS,
    ensure_dataset_dirs,
    save_sample,
)
from evaluate_model import evaluate_dynamic, evaluate_static  # noqa: E402
from predict import MODELS_DIR, SignPredictor  # noqa: E402
from train_alphabet_model import run_training as run_alphabet_training  # noqa: E402
from train_dynamic_model import run_training as run_dynamic_training  # noqa: E402

CATALOG_PATH = DATASET_ROOT / "gesture_catalog.json"
predictor = SignPredictor()


def _load_custom_catalog() -> dict[str, list[str]]:
    ensure_dataset_dirs()
    if not CATALOG_PATH.exists():
        default = {
            "alphabet": list(ALPHABET_LABELS) + ["UNKNOWN"],
            "numbers": list(NUMBER_LABELS),
            "dynamic_signs": list(DYNAMIC_WORD_LABELS),
        }
        CATALOG_PATH.write_text(json.dumps(default, indent=2), encoding="utf-8")
        return default
    return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))


def _count_samples(category: str, label: str) -> int:
    file_path = DATASET_ROOT / category / f"{label}.jsonl"
    if not file_path.exists():
        return 0
    return sum(1 for line in file_path.read_text(encoding="utf-8").splitlines() if line.strip())


def get_gestures_and_status() -> dict[str, Any]:
    catalog = _load_custom_catalog()
    counts: dict[str, dict[str, int]] = {}
    for cat, labels in catalog.items():
        counts[cat] = {lbl: _count_samples(cat, lbl) for lbl in labels}
        # Include any extra jsonl files manually collected
        cat_dir = DATASET_ROOT / cat
        if cat_dir.exists():
            for file_path in cat_dir.glob("*.jsonl"):
                lbl = file_path.stem
                if lbl not in counts[cat]:
                    counts[cat][lbl] = _count_samples(cat, lbl)

    alpha_model = predictor.alphabet_model
    dyn_model = predictor.dynamic_model

    return {
        "categories": catalog,
        "sample_counts": counts,
        "models": {
            "alphabet": {
                "trained": alpha_model is not None,
                "labels": alpha_model.get("labels", []) if alpha_model else [],
                "train_samples": alpha_model.get("train_samples", 0) if alpha_model else 0,
                "trained_at": alpha_model.get("trained_at") if alpha_model else None,
                "metrics": alpha_model.get("metrics") if alpha_model else None,
            },
            "dynamic": {
                "trained": dyn_model is not None,
                "labels": dyn_model.get("labels", []) if dyn_model else [],
                "train_samples": dyn_model.get("train_samples", 0) if dyn_model else 0,
                "trained_at": dyn_model.get("trained_at") if dyn_model else None,
                "metrics": dyn_model.get("metrics") if dyn_model else None,
            },
        },
    }


def add_custom_gesture(category: str, label: str) -> dict[str, Any]:
    catalog = _load_custom_catalog()
    if category not in catalog:
        raise ValueError(f"Unsupported category: {category}")
    clean_label = label.strip().upper().replace(" ", "_")
    if not clean_label:
        raise ValueError("Gesture label cannot be empty.")
    if clean_label not in catalog[category]:
        catalog[category].append(clean_label)
        CATALOG_PATH.write_text(json.dumps(catalog, indent=2), encoding="utf-8")
    return {"category": category, "label": clean_label, "categories": catalog}


def record_landmark_sample(
    category: str,
    label: str,
    frames: list[dict],
    signer_id: str = "browser_user",
    handedness: str = "Both",
) -> dict[str, Any]:
    if not frames:
        raise ValueError("Sample must contain at least 1 landmark frame.")
    clean_label = label.strip().upper().replace(" ", "_")
    add_custom_gesture(category, clean_label)
    out_path = save_sample(
        category=category,
        label=clean_label,
        frames=frames,
        signer_id=signer_id,
        handedness=handedness,
    )
    return {
        "saved_to": str(out_path),
        "category": category,
        "label": clean_label,
        "sample_count": _count_samples(category, clean_label),
    }


def train_alphabet(epochs: int = 120, include_numbers: bool = True) -> dict[str, Any]:
    result = run_alphabet_training(epochs=epochs, include_numbers=include_numbers)
    predictor.reload()
    return result


def train_dynamic(epochs: int = 85) -> dict[str, Any]:
    result = run_dynamic_training(epochs=epochs)
    predictor.reload()
    return result


def evaluate_models() -> dict[str, Any]:
    return {
        "alphabet": evaluate_static(),
        "dynamic": evaluate_dynamic(),
    }


def export_model_payload(model_kind: str) -> dict[str, Any] | None:
    filename = "alphabet_model.json" if model_kind == "alphabet" else "dynamic_model.json"
    path = MODELS_DIR / filename
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))
