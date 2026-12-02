"""Portable Neural Network Engine (Static MLP + Temporal GRU) with NumPy/Adam training and JSON export.

Supports exact forward/backward passes in pure NumPy (and PyTorch when available)
and exports weights in a clean JSON format so both FastAPI and the React browser
client run identical neural network inference with millisecond latency.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exp_x = np.exp(shifted)
    return exp_x / np.sum(exp_x, axis=-1, keepdims=True)


def _sigmoid(x: np.ndarray) -> np.ndarray:
    clipped = np.clip(x, -20.0, 20.0)
    return 1.0 / (1.0 + np.exp(-clipped))


def compute_confusion_and_metrics(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    labels: list[str],
) -> dict[str, Any]:
    n_classes = len(labels)
    cm = np.zeros((n_classes, n_classes), dtype=int)
    for t, p in zip(y_true.tolist(), y_pred.tolist()):
        if 0 <= t < n_classes and 0 <= p < n_classes:
            cm[t, p] += 1

    total = int(len(y_true))
    correct = int(np.sum(y_true == y_pred)) if total > 0 else 0
    accuracy = float(correct / total) if total > 0 else None

    per_class: dict[str, dict[str, float | int]] = {}
    f1s: list[float] = []
    for i, lbl in enumerate(labels):
        tp = int(cm[i, i])
        fp = int(np.sum(cm[:, i]) - tp)
        fn = int(np.sum(cm[i, :]) - tp)
        support = int(np.sum(cm[i, :]))
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        if support > 0:
            f1s.append(f1)
        per_class[lbl] = {
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
            "support": support,
        }

    return {
        "accuracy": round(accuracy, 4) if accuracy is not None else None,
        "macro_f1": round(float(np.mean(f1s)), 4) if f1s else None,
        "total_samples": total,
        "correct": correct,
        "labels": labels,
        "confusion_matrix": cm.tolist(),
        "per_class": per_class,
    }


def train_static_mlp(
    x_train: np.ndarray,
    y_train: np.ndarray,
    labels: list[str],
    hidden_dims: tuple[int, int] = (128, 64),
    epochs: int = 120,
    lr: float = 3e-3,
    batch_size: int = 32,
    weight_decay: float = 1e-4,
    seed: int = 42,
) -> dict[str, Any]:
    """Train a 3-layer ReLU MLP classifier using Adam optimizer."""
    rng = np.random.default_rng(seed)
    n_samples, in_dim = x_train.shape
    n_classes = len(labels)

    mean = np.mean(x_train, axis=0)
    std = np.where(np.std(x_train, axis=0) < 1e-5, 1.0, np.std(x_train, axis=0))
    xn = (x_train - mean) / std

    dims = [in_dim, hidden_dims[0], hidden_dims[1], n_classes]
    params: list[dict[str, np.ndarray]] = []
    m_state: list[dict[str, np.ndarray]] = []
    v_state: list[dict[str, np.ndarray]] = []

    for i in range(len(dims) - 1):
        scale = math_sqrt_he = np.sqrt(2.0 / dims[i])
        _ = math_sqrt_he
        W = rng.normal(0.0, scale, size=(dims[i], dims[i + 1])).astype(np.float32)
        b = np.zeros((dims[i + 1],), dtype=np.float32)
        params.append({"W": W, "b": b})
        m_state.append({"W": np.zeros_like(W), "b": np.zeros_like(b)})
        v_state.append({"W": np.zeros_like(W), "b": np.zeros_like(b)})

    step = 0
    beta1, beta2, eps = 0.9, 0.999, 1e-8
    final_loss = 0.0

    for _epoch in range(epochs):
        perm = rng.permutation(n_samples)
        for start in range(0, n_samples, batch_size):
            idx = perm[start : start + batch_size]
            xb = xn[idx]
            yb = y_train[idx]
            bs = len(idx)

            # Forward pass
            z1 = xb @ params[0]["W"] + params[0]["b"]
            a1 = np.maximum(0.0, z1)
            z2 = a1 @ params[1]["W"] + params[1]["b"]
            a2 = np.maximum(0.0, z2)
            logits = a2 @ params[2]["W"] + params[2]["b"]
            probs = _softmax(logits)

            one_hot = np.zeros_like(probs)
            one_hot[np.arange(bs), yb] = 1.0
            final_loss = float(-np.mean(np.log(np.clip(probs[np.arange(bs), yb], 1e-7, 1.0))))

            # Backprop
            dlogits = (probs - one_hot) / bs
            dW2 = a2.T @ dlogits + weight_decay * params[2]["W"]
            db2 = np.sum(dlogits, axis=0)

            da2 = dlogits @ params[2]["W"].T
            dz2 = da2 * (z2 > 0)
            dW1 = a1.T @ dz2 + weight_decay * params[1]["W"]
            db1 = np.sum(dz2, axis=0)

            da1 = dz2 @ params[1]["W"].T
            dz1 = da1 * (z1 > 0)
            dW0 = xb.T @ dz1 + weight_decay * params[0]["W"]
            db0 = np.sum(dz1, axis=0)

            grads = [{"W": dW0, "b": db0}, {"W": dW1, "b": db1}, {"W": dW2, "b": db2}]
            step += 1
            for l_idx in range(3):
                for key in ("W", "b"):
                    g = grads[l_idx][key]
                    m_state[l_idx][key] = beta1 * m_state[l_idx][key] + (1 - beta1) * g
                    v_state[l_idx][key] = beta2 * v_state[l_idx][key] + (1 - beta2) * (g * g)
                    m_hat = m_state[l_idx][key] / (1 - beta1 ** step)
                    v_hat = v_state[l_idx][key] / (1 - beta2 ** step)
                    params[l_idx][key] -= lr * m_hat / (np.sqrt(v_hat) + eps)

    return {
        "model_type": "static_mlp_v1",
        "feature_dim": int(in_dim),
        "labels": labels,
        "mean": mean.astype(float).tolist(),
        "std": std.astype(float).tolist(),
        "train_loss": round(final_loss, 5),
        "layers": [
            {"W": layer["W"].astype(float).tolist(), "b": layer["b"].astype(float).tolist()}
            for layer in params
        ],
    }


def predict_static_mlp(model: dict[str, Any], features: np.ndarray) -> tuple[str, float, np.ndarray]:
    x = features.astype(np.float32)
    if x.ndim == 1:
        x = x[None, :]
    mean = np.asarray(model["mean"], dtype=np.float32)
    std = np.asarray(model["std"], dtype=np.float32)
    h = (x - mean) / std

    layers = model["layers"]
    for idx, layer in enumerate(layers):
        W = np.asarray(layer["W"], dtype=np.float32)
        b = np.asarray(layer["b"], dtype=np.float32)
        h = h @ W + b
        if idx < len(layers) - 1:
            h = np.maximum(0.0, h)

    probs = _softmax(h)[0]
    best_idx = int(np.argmax(probs))
    return str(model["labels"][best_idx]), float(probs[best_idx]), probs


def train_dynamic_gru(
    x_train: np.ndarray,
    y_train: np.ndarray,
    labels: list[str],
    hidden_size: int = 48,
    epochs: int = 85,
    lr: float = 4e-3,
    batch_size: int = 16,
    weight_decay: float = 1e-4,
    seed: int = 42,
) -> dict[str, Any]:
    """Train a temporal GRU sequence classifier with BPTT and Adam."""
    rng = np.random.default_rng(seed)
    n_samples, seq_len, in_dim = x_train.shape
    n_classes = len(labels)

    flat = x_train.reshape(-1, in_dim)
    mean = np.mean(flat, axis=0)
    std = np.where(np.std(flat, axis=0) < 1e-5, 1.0, np.std(flat, axis=0))
    xn = ((x_train - mean) / std).astype(np.float32)

    s_in = np.sqrt(1.0 / in_dim)
    s_h = np.sqrt(1.0 / hidden_size)
    p: dict[str, np.ndarray] = {
        "Wz": rng.normal(0, s_in, (in_dim, hidden_size)).astype(np.float32),
        "Uz": rng.normal(0, s_h, (hidden_size, hidden_size)).astype(np.float32),
        "bz": np.zeros((hidden_size,), dtype=np.float32),
        "Wr": rng.normal(0, s_in, (in_dim, hidden_size)).astype(np.float32),
        "Ur": rng.normal(0, s_h, (hidden_size, hidden_size)).astype(np.float32),
        "br": np.zeros((hidden_size,), dtype=np.float32),
        "Wh": rng.normal(0, s_in, (in_dim, hidden_size)).astype(np.float32),
        "Uh": rng.normal(0, s_h, (hidden_size, hidden_size)).astype(np.float32),
        "bh": np.zeros((hidden_size,), dtype=np.float32),
        "Wcls": rng.normal(0, np.sqrt(2.0 / (2 * hidden_size)), (2 * hidden_size, n_classes)).astype(np.float32),
        "bcls": np.zeros((n_classes,), dtype=np.float32),
    }
    m = {k: np.zeros_like(v) for k, v in p.items()}
    v = {k: np.zeros_like(v) for k, v in p.items()}

    step = 0
    beta1, beta2, eps = 0.9, 0.999, 1e-8
    final_loss = 0.0

    for _epoch in range(epochs):
        perm = rng.permutation(n_samples)
        for start in range(0, n_samples, batch_size):
            idx = perm[start : start + batch_size]
            xb = xn[idx]  # (B, T, D)
            yb = y_train[idx]
            bs = len(idx)

            h = np.zeros((bs, hidden_size), dtype=np.float32)
            cache: list[tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]] = []
            h_sum = np.zeros((bs, hidden_size), dtype=np.float32)

            for t in range(seq_len):
                xt = xb[:, t, :]
                z = _sigmoid(xt @ p["Wz"] + h @ p["Uz"] + p["bz"])
                r = _sigmoid(xt @ p["Wr"] + h @ p["Ur"] + p["br"])
                h_tilde = np.tanh(xt @ p["Wh"] + (r * h) @ p["Uh"] + p["bh"])
                h_next = (1.0 - z) * h + z * h_tilde
                cache.append((xt, h, z, r, h_tilde, h_next))
                h = h_next
                h_sum += h_next

            h_mean = h_sum / seq_len
            feat = np.concatenate([h, h_mean], axis=1)  # (B, 2H)
            logits = feat @ p["Wcls"] + p["bcls"]
            probs = _softmax(logits)

            one_hot = np.zeros_like(probs)
            one_hot[np.arange(bs), yb] = 1.0
            final_loss = float(-np.mean(np.log(np.clip(probs[np.arange(bs), yb], 1e-7, 1.0))))

            # BPTT
            grads = {k: np.zeros_like(val) for k, val in p.items()}
            dlogits = (probs - one_hot) / bs
            grads["Wcls"] = feat.T @ dlogits + weight_decay * p["Wcls"]
            grads["bcls"] = np.sum(dlogits, axis=0)
            dfeat = dlogits @ p["Wcls"].T
            dh_last = dfeat[:, :hidden_size]
            dh_mean = dfeat[:, hidden_size:] / seq_len

            dh_next = dh_last
            for t in reversed(range(seq_len)):
                xt, h_prev, z, r, h_tilde, _ = cache[t]
                dh = dh_next + dh_mean
                dh_tilde = dh * z * (1.0 - h_tilde * h_tilde)
                dz = dh * (h_tilde - h_prev) * z * (1.0 - z)
                drh = dh_tilde @ p["Uh"].T
                dr = drh * h_prev * r * (1.0 - r)

                grads["Wh"] += xt.T @ dh_tilde
                grads["Uh"] += (r * h_prev).T @ dh_tilde
                grads["bh"] += np.sum(dh_tilde, axis=0)

                grads["Wz"] += xt.T @ dz
                grads["Uz"] += h_prev.T @ dz
                grads["bz"] += np.sum(dz, axis=0)

                grads["Wr"] += xt.T @ dr
                grads["Ur"] += h_prev.T @ dr
                grads["br"] += np.sum(dr, axis=0)

                dh_next = (
                    dh * (1.0 - z)
                    + dz @ p["Uz"].T
                    + dr @ p["Ur"].T
                    + drh * r
                )

            step += 1
            for k in p:
                g = np.clip(grads[k], -5.0, 5.0)
                if k.startswith(("W", "U")):
                    g = g + weight_decay * p[k]
                m[k] = beta1 * m[k] + (1.0 - beta1) * g
                v[k] = beta2 * v[k] + (1.0 - beta2) * (g * g)
                m_hat = m[k] / (1.0 - beta1 ** step)
                v_hat = v[k] / (1.0 - beta2 ** step)
                p[k] -= lr * m_hat / (np.sqrt(v_hat) + eps)

    return {
        "model_type": "dynamic_gru_v1",
        "feature_dim": int(in_dim),
        "seq_len": int(seq_len),
        "hidden_size": int(hidden_size),
        "labels": labels,
        "mean": mean.astype(float).tolist(),
        "std": std.astype(float).tolist(),
        "train_loss": round(final_loss, 5),
        "weights": {k: val.astype(float).tolist() for k, val in p.items()},
    }


def predict_dynamic_gru(model: dict[str, Any], seq_features: np.ndarray) -> tuple[str, float, np.ndarray]:
    x = seq_features.astype(np.float32)
    mean = np.asarray(model["mean"], dtype=np.float32)
    std = np.asarray(model["std"], dtype=np.float32)
    xn = (x - mean) / std

    w = {k: np.asarray(val, dtype=np.float32) for k, val in model["weights"].items()}
    hidden_size = int(model["hidden_size"])
    seq_len = xn.shape[0]
    h = np.zeros((hidden_size,), dtype=np.float32)
    h_sum = np.zeros((hidden_size,), dtype=np.float32)

    for t in range(seq_len):
        xt = xn[t]
        z = _sigmoid(xt @ w["Wz"] + h @ w["Uz"] + w["bz"])
        r = _sigmoid(xt @ w["Wr"] + h @ w["Ur"] + w["br"])
        h_tilde = np.tanh(xt @ w["Wh"] + (r * h) @ w["Uh"] + w["bh"])
        h = (1.0 - z) * h + z * h_tilde
        h_sum += h

    feat = np.concatenate([h, h_sum / seq_len], axis=0)
    logits = feat @ w["Wcls"] + w["bcls"]
    probs = _softmax(logits)
    best_idx = int(np.argmax(probs))
    return str(model["labels"][best_idx]), float(probs[best_idx]), probs


def save_model_json(model: dict[str, Any], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(model), encoding="utf-8")


def load_model_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))
