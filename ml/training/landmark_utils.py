"""Shared landmark normalization and signer-disjoint splitting utilities."""

from collections import defaultdict
import math
import random
from typing import Sequence


def normalize_landmarks(
    landmarks: Sequence[Sequence[float]],
    handedness: str = "Right",
) -> list[float]:
    """Normalize 21x3 hand landmarks with exact parity to frontend/src/services/recognition.ts.

    Returns a flat 63-element feature vector [x0, y0, z0, ..., x20, y20, z20].
    """
    if len(landmarks) < 21:
        raise ValueError(f"Expected 21 landmarks, got {len(landmarks)}")

    wx, wy, wz = landmarks[0][:3]
    mx, my, mz = landmarks[9][:3]
    palm_scale = max(math.sqrt((mx - wx) ** 2 + (my - wy) ** 2 + (mz - wz) ** 2), 1e-4)
    mirror_x = -1.0 if handedness.lower() == "left" else 1.0

    features: list[float] = []
    for pt in landmarks[:21]:
        x, y, z = pt[:3]
        features.append(((x - wx) * mirror_x) / palm_scale)
        features.append((y - wy) / palm_scale)
        features.append((z - wz) / palm_scale)
    return features


def split_by_signer(
    rows: Sequence[dict],
    test_ratio: float = 0.2,
    seed: int = 42,
) -> tuple[list[dict], list[dict]]:
    """Split rows so no signer_id appears in both train and test sets."""
    by_signer: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        by_signer[str(row["signer_id"])].append(row)

    signers = sorted(by_signer.keys())
    if len(signers) < 2:
        raise ValueError("At least 2 distinct signer_id values are required for unseen-signer splitting.")

    rng = random.Random(seed)
    rng.shuffle(signers)
    test_count = max(1, int(round(len(signers) * test_ratio)))
    test_signers = set(signers[:test_count])

    train_rows: list[dict] = []
    test_rows: list[dict] = []
    for signer_id, signer_rows in by_signer.items():
        if signer_id in test_signers:
            test_rows.extend(signer_rows)
        else:
            train_rows.extend(signer_rows)
    return train_rows, test_rows
