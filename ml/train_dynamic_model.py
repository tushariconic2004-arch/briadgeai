"""Train the two-hand temporal GRU ASL dynamic word classifier and export to ml/models + frontend."""

from __future__ import annotations

import argparse
from pathlib import Path
import time

import numpy as np

from nn_engine import (
    compute_confusion_and_metrics,
    predict_dynamic_gru,
    save_model_json,
    train_dynamic_gru,
)
from preprocess_data import build_dynamic_dataset

REPO_ROOT = Path(__file__).resolve().parents[1]
ML_MODEL_OUT = REPO_ROOT / "ml" / "models" / "dynamic_model.json"
FRONTEND_MODEL_OUT = REPO_ROOT / "frontend" / "public" / "models" / "dynamic_model.json"


def run_training(epochs: int = 85) -> dict:
    info = build_dynamic_dataset()
    data = np.load(info["path"], allow_pickle=False)
    x_train = data["x_train"]
    y_train = data["y_train"]
    x_test = data["x_test"]
    y_test = data["y_test"]
    labels = [str(lbl) for lbl in data["labels"].tolist()]

    model = train_dynamic_gru(x_train, y_train, labels, epochs=epochs)

    if len(y_test) > 0:
        preds = np.asarray(
            [labels.index(predict_dynamic_gru(model, x_test[i])[0]) for i in range(len(y_test))],
            dtype=np.int64,
        )
        metrics = compute_confusion_and_metrics(y_test, preds, labels)
    else:
        metrics = {
            "accuracy": None,
            "macro_f1": None,
            "total_samples": 0,
            "correct": 0,
            "labels": labels,
            "confusion_matrix": [],
            "per_class": {},
            "note": "No held-out test samples available yet; collect >=2 samples per gesture or >=2 signers.",
        }

    model["trained_at"] = time.time()
    model["train_samples"] = int(len(y_train))
    model["metrics"] = metrics

    save_model_json(model, ML_MODEL_OUT)
    save_model_json(model, FRONTEND_MODEL_OUT)
    return {
        "model_path": str(ML_MODEL_OUT),
        "frontend_model_path": str(FRONTEND_MODEL_OUT),
        "labels": labels,
        "train_samples": int(len(y_train)),
        "metrics": metrics,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train SignAI dynamic ASL GRU word model.")
    parser.add_argument("--epochs", type=int, default=85)
    args = parser.parse_args()
    result = run_training(epochs=args.epochs)
    print("Trained dynamic model:", result["metrics"])
