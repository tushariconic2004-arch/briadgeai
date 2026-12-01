"""Evaluate a trained landmark centroid model on held-out unseen signers."""

import argparse
import json
import math
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training"))
from landmark_utils import split_by_signer
from train_static_mlp import load_landmark_csv


def _euclidean(a: list[float], b: list[float]) -> float:
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


def evaluate_model(data_path: Path, model_path: Path) -> float:
    rows = load_landmark_csv(data_path)
    _, test_rows = split_by_signer(rows)
    model = json.loads(model_path.read_text(encoding="utf-8"))
    centroids: dict[str, list[float]] = model["centroids"]

    correct = 0
    for row in test_rows:
        predicted = min(
            centroids.keys(),
            key=lambda lbl: _euclidean(row["features"], centroids[lbl]),
        )
        if predicted == row["label"]:
            correct += 1

    accuracy = correct / max(1, len(test_rows))
    print(f"Unseen-signer accuracy: {correct}/{len(test_rows)} ({accuracy * 100:.1f}%)")
    return accuracy


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate SignAI landmark model on unseen signers.")
    parser.add_argument("--data", type=Path, required=True, help="Path to landmark CSV.")
    parser.add_argument("--model", type=Path, required=True, help="Path to exported JSON model.")
    args = parser.parse_args()
    evaluate_model(args.data, args.model)


if __name__ == "__main__":
    main()
