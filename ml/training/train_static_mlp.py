"""Train a lightweight static ASL handshape prototype classifier from landmark CSV data.

Expected CSV columns: signer_id,label,handedness,x0,y0,z0,...,x20,y20,z20
Uses only Python stdlib by default (nearest-centroid prototype baseline) so it runs
out-of-the-box without heavy ML runtime dependencies, and exports JSON weights
that can be loaded directly in the browser or replaced by a PyTorch/ONNX model.
"""

import argparse
from collections import defaultdict
import csv
import json
from pathlib import Path

from landmark_utils import normalize_landmarks, split_by_signer


def load_landmark_csv(csv_path: Path) -> list[dict]:
    rows: list[dict] = []
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        for raw in reader:
            landmarks = [
                [float(raw[f"x{i}"]), float(raw[f"y{i}"]), float(raw[f"z{i}"])]
                for i in range(21)
            ]
            features = normalize_landmarks(landmarks, raw.get("handedness", "Right"))
            rows.append(
                {
                    "signer_id": raw["signer_id"],
                    "label": raw["label"].strip().upper(),
                    "features": features,
                }
            )
    return rows


def train_centroids(train_rows: list[dict]) -> dict[str, list[float]]:
    sums: dict[str, list[float]] = defaultdict(lambda: [0.0] * 63)
    counts: dict[str, int] = defaultdict(int)
    for row in train_rows:
        label = row["label"]
        counts[label] += 1
        for idx, val in enumerate(row["features"]):
            sums[label][idx] += val

    return {
        label: [val / counts[label] for val in vec]
        for label, vec in sorted(sums.items())
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Train static ASL landmark classifier.")
    parser.add_argument("--data", type=Path, required=True, help="Path to landmark CSV.")
    parser.add_argument("--out", type=Path, required=True, help="Output JSON model path.")
    parser.add_argument("--test-ratio", type=float, default=0.2, help="Unseen signer test split ratio.")
    args = parser.parse_args()

    rows = load_landmark_csv(args.data)
    train_rows, test_rows = split_by_signer(rows, test_ratio=args.test_ratio)
    centroids = train_centroids(train_rows)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "model_type": "normalized_landmark_centroid_v1",
        "feature_dim": 63,
        "labels": list(centroids.keys()),
        "centroids": centroids,
        "train_samples": len(train_rows),
        "heldout_samples": len(test_rows),
    }
    args.out.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Saved {len(centroids)} class prototypes to {args.out}")


if __name__ == "__main__":
    main()
