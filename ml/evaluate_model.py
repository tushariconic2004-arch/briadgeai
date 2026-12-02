"""Evaluate trained alphabet and dynamic SignAI models on independent held-out test splits."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np

from nn_engine import (
    compute_confusion_and_metrics,
    load_model_json,
    predict_dynamic_gru,
    predict_static_mlp,
)

REPO_ROOT = Path(__file__).resolve().parents[1]
PROCESSED_DIR = REPO_ROOT / "dataset" / "processed"
MODELS_DIR = REPO_ROOT / "ml" / "models"


def evaluate_static() -> dict:
    model_path = MODELS_DIR / "alphabet_model.json"
    data_path = PROCESSED_DIR / "alphabet_dataset.npz"
    if not model_path.exists() or not data_path.exists():
        return {"status": "missing", "detail": "Train alphabet model first."}

    model = load_model_json(model_path)
    data = np.load(data_path, allow_pickle=False)
    x_test = data["x_test"]
    y_test = data["y_test"]
    labels = model["labels"]

    if len(y_test) == 0:
        return {"status": "no_test_data", "labels": labels}

    preds = np.asarray(
        [labels.index(predict_static_mlp(model, x_test[i])[0]) for i in range(len(y_test))],
        dtype=np.int64,
    )
    return compute_confusion_and_metrics(y_test, preds, labels)


def evaluate_dynamic() -> dict:
    model_path = MODELS_DIR / "dynamic_model.json"
    data_path = PROCESSED_DIR / "dynamic_dataset.npz"
    if not model_path.exists() or not data_path.exists():
        return {"status": "missing", "detail": "Train dynamic model first."}

    model = load_model_json(model_path)
    data = np.load(data_path, allow_pickle=False)
    x_test = data["x_test"]
    y_test = data["y_test"]
    labels = model["labels"]

    if len(y_test) == 0:
        return {"status": "no_test_data", "labels": labels}

    preds = np.asarray(
        [labels.index(predict_dynamic_gru(model, x_test[i])[0]) for i in range(len(y_test))],
        dtype=np.int64,
    )
    return compute_confusion_and_metrics(y_test, preds, labels)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Evaluate SignAI models on independent test splits.")
    parser.add_argument("--mode", choices=["static", "dynamic", "all"], default="all")
    args = parser.parse_args()
    out = {}
    if args.mode in ("static", "all"):
        out["static"] = evaluate_static()
    if args.mode in ("dynamic", "all"):
        out["dynamic"] = evaluate_dynamic()
    print(json.dumps(out, indent=2))
