"""Preprocess collected JSONL landmark samples into normalized signer-disjoint NumPy datasets."""

from __future__ import annotations

import argparse
from collections import defaultdict
import json
from pathlib import Path
import random

import numpy as np

from feature_engineering import (
    DEFAULT_SEQ_LEN,
    DYNAMIC_FEATURE_DIM,
    STATIC_FEATURE_DIM,
    extract_sequence_features,
    extract_static_features,
)

DATASET_ROOT = Path(__file__).resolve().parents[1] / "dataset"


def load_category_records(categories: list[str]) -> list[dict]:
    records: list[dict] = []
    for cat in categories:
        cat_dir = DATASET_ROOT / cat
        if not cat_dir.exists():
            continue
        for file_path in sorted(cat_dir.glob("*.jsonl")):
            for line in file_path.read_text(encoding="utf-8").splitlines():
                if not line.strip():
                    continue
                records.append(json.loads(line))
    return records


def _augment_static_vector(vec: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """Apply subtle Gaussian landmark jitter and scale perturbation to static features."""
    aug = vec.copy()
    # Perturb left (2:65) and right (65:128) coordinates when present
    if aug[0] > 0.5:
        aug[2:65] += rng.normal(0.0, 0.015, size=63).astype(np.float32)
    if aug[1] > 0.5:
        aug[65:128] += rng.normal(0.0, 0.015, size=63).astype(np.float32)
    return aug


def _split_train_test_records(records: list[dict], test_ratio: float = 0.2, seed: int = 42) -> tuple[list[dict], list[dict]]:
    """Use signer-disjoint splitting whenever multiple signers exist; otherwise stratified per-label split."""
    signers = sorted({str(r.get("signer_id", "default")) for r in records})
    rng = random.Random(seed)

    if len(signers) >= 2:
        shuffled = list(signers)
        rng.shuffle(shuffled)
        test_count = max(1, int(round(len(shuffled) * test_ratio)))
        test_signers = set(shuffled[:test_count])
        train_recs = [r for r in records if str(r.get("signer_id", "default")) not in test_signers]
        test_recs = [r for r in records if str(r.get("signer_id", "default")) in test_signers]
        if train_recs and test_recs:
            return train_recs, test_recs

    # Single-signer fallback: stratified per-label split
    by_label: dict[str, list[dict]] = defaultdict(list)
    for rec in records:
        by_label[str(rec["label"])].append(rec)

    train_recs, test_recs = [], []
    for lbl_recs in by_label.values():
        items = list(lbl_recs)
        rng.shuffle(items)
        if len(items) == 1:
            train_recs.extend(items)
        else:
            split_idx = max(1, int(round(len(items) * (1.0 - test_ratio))))
            split_idx = min(split_idx, len(items) - 1)
            train_recs.extend(items[:split_idx])
            test_recs.extend(items[split_idx:])
    return train_recs, test_recs


def build_static_dataset(include_numbers: bool = True, augment_copies: int = 2) -> dict:
    categories = ["alphabet", "numbers"] if include_numbers else ["alphabet"]
    records = load_category_records(categories)
    if not records:
        raise ValueError("No static samples found in dataset/alphabet or dataset/numbers.")

    labels = sorted({str(r["label"]) for r in records})
    if len(labels) < 2:
        raise ValueError(
            f"Found only {len(labels)} gesture class ({labels[0]}). "
            "Collect samples for at least 2 distinct gestures before training."
        )

    label_to_idx = {lbl: idx for idx, lbl in enumerate(labels)}
    train_recs, test_recs = _split_train_test_records(records)

    rng = np.random.default_rng(42)
    x_train_list, y_train_list = [], []
    for rec in train_recs:
        f = rec["frames"][0] if rec.get("frames") else {}
        left_raw = f.get("left")
        right_raw = f.get("right")
        idx = label_to_idx[str(rec["label"])]

        vec = extract_static_features(left_raw, right_raw)
        x_train_list.append(vec)
        y_train_list.append(idx)
        for _ in range(augment_copies):
            x_train_list.append(_augment_static_vector(vec, rng))
            y_train_list.append(idx)

        # Single-hand handedness symmetry: teach the opposite hand slot automatically
        has_l = bool(left_raw and len(left_raw) >= 21)
        has_r = bool(right_raw and len(right_raw) >= 21)
        if has_l != has_r:
            swapped_vec = extract_static_features(right_raw if has_r else None, left_raw if has_l else None)
            x_train_list.append(swapped_vec)
            y_train_list.append(idx)
            for _ in range(max(1, augment_copies // 2)):
                x_train_list.append(_augment_static_vector(swapped_vec, rng))
                y_train_list.append(idx)

    x_test_list, y_test_list = [], []
    for rec in test_recs:
        f = rec["frames"][0] if rec.get("frames") else {}
        x_test_list.append(extract_static_features(f.get("left"), f.get("right")))
        y_test_list.append(label_to_idx[str(rec["label"])])

    x_train = np.stack(x_train_list).astype(np.float32) if x_train_list else np.zeros((0, STATIC_FEATURE_DIM), dtype=np.float32)
    y_train = np.asarray(y_train_list, dtype=np.int64)
    x_test = np.stack(x_test_list).astype(np.float32) if x_test_list else np.zeros((0, STATIC_FEATURE_DIM), dtype=np.float32)
    y_test = np.asarray(y_test_list, dtype=np.int64)

    out_path = DATASET_ROOT / "processed" / "alphabet_dataset.npz"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        out_path,
        x_train=x_train,
        y_train=y_train,
        x_test=x_test,
        y_test=y_test,
        labels=np.asarray(labels),
    )
    return {
        "path": str(out_path),
        "labels": labels,
        "train_samples": int(len(y_train)),
        "test_samples": int(len(y_test)),
    }


def build_dynamic_dataset(seq_len: int = DEFAULT_SEQ_LEN, augment_copies: int = 2) -> dict:
    records = load_category_records(["dynamic_signs"])
    if not records:
        raise ValueError("No dynamic gesture samples found in dataset/dynamic_signs.")

    labels = sorted({str(r["label"]) for r in records})
    if len(labels) < 2:
        raise ValueError(
            f"Found only {len(labels)} dynamic gesture class ({labels[0]}). "
            "Collect sequences for at least 2 distinct dynamic signs before training."
        )
    label_to_idx = {lbl: idx for idx, lbl in enumerate(labels)}
    train_recs, test_recs = _split_train_test_records(records)

    rng = np.random.default_rng(42)
    x_train_list, y_train_list = [], []
    for rec in train_recs:
        seq = extract_sequence_features(rec.get("frames", []), seq_len=seq_len)
        idx = label_to_idx[str(rec["label"])]
        x_train_list.append(seq)
        y_train_list.append(idx)
        for _ in range(augment_copies):
            aug = seq.copy()
            aug[:, :128] += rng.normal(0.0, 0.012, size=(seq_len, 128)).astype(np.float32)
            x_train_list.append(aug)
            y_train_list.append(idx)

    x_test_list, y_test_list = [], []
    for rec in test_recs:
        x_test_list.append(extract_sequence_features(rec.get("frames", []), seq_len=seq_len))
        y_test_list.append(label_to_idx[str(rec["label"])])

    x_train = np.stack(x_train_list).astype(np.float32) if x_train_list else np.zeros((0, seq_len, DYNAMIC_FEATURE_DIM), dtype=np.float32)
    y_train = np.asarray(y_train_list, dtype=np.int64)
    x_test = np.stack(x_test_list).astype(np.float32) if x_test_list else np.zeros((0, seq_len, DYNAMIC_FEATURE_DIM), dtype=np.float32)
    y_test = np.asarray(y_test_list, dtype=np.int64)

    out_path = DATASET_ROOT / "processed" / "dynamic_dataset.npz"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        out_path,
        x_train=x_train,
        y_train=y_train,
        x_test=x_test,
        y_test=y_test,
        labels=np.asarray(labels),
    )
    return {
        "path": str(out_path),
        "labels": labels,
        "train_samples": int(len(y_train)),
        "test_samples": int(len(y_test)),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Preprocess static and dynamic SignAI datasets.")
    parser.add_argument("--mode", choices=["static", "dynamic", "all"], default="all")
    args = parser.parse_args()
    if args.mode in ("static", "all"):
        print("Static dataset:", build_static_dataset())
    if args.mode in ("dynamic", "all"):
        print("Dynamic dataset:", build_dynamic_dataset())
