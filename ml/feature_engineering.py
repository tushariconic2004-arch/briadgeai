"""Two-hand landmark feature engineering shared across dataset collection, training, and inference.

Exact feature layout (166 static dims, 178 dynamic dims per frame):
- [0:2]     Hand presence mask: [has_left, has_right]
- [2:65]    Normalized Left hand coordinates (21 x 3 = 63, zero-padded if absent)
- [65:128]  Normalized Right hand coordinates (21 x 3 = 63, zero-padded if absent)
- [128:138] Finger flexion angles (5 per hand: thumb IP, index/middle/ring/pinky PIP)
- [138:148] Fingertip-to-wrist distances (5 per hand)
- [148:156] Inter-finger key distances (4 per hand: thumb-index, thumb-middle, index-middle, middle-ring)
- [156:162] Palm orientation normal vectors (3 per hand)
- [162:166] Two-hand interaction features: [wrist_dist, palm_dist, rel_palm_dx, rel_palm_dy]
- [166:178] Temporal velocities (dynamic only): [l_wrist_v(3), r_wrist_v(3), l_idx_v(3), r_idx_v(3)]
"""

from __future__ import annotations

import math
from typing import Sequence

import numpy as np

STATIC_FEATURE_DIM = 166
DYNAMIC_FEATURE_DIM = 178
DEFAULT_SEQ_LEN = 30


def _dist(a: Sequence[float], b: Sequence[float]) -> float:
    return math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)


def _angle(a: Sequence[float], b: Sequence[float], c: Sequence[float]) -> float:
    """Angle at vertex b formed by segments b->a and b->c, normalized to [0, 1]."""
    v1 = (a[0] - b[0], a[1] - b[1], a[2] - b[2])
    v2 = (c[0] - b[0], c[1] - b[1], c[2] - b[2])
    n1 = math.sqrt(v1[0] ** 2 + v1[1] ** 2 + v1[2] ** 2)
    n2 = math.sqrt(v2[0] ** 2 + v2[1] ** 2 + v2[2] ** 2)
    if n1 < 1e-6 or n2 < 1e-6:
        return 0.0
    cos_theta = max(-1.0, min(1.0, (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (n1 * n2)))
    return math.acos(cos_theta) / math.pi


def _normalize_single_hand(
    landmarks: Sequence[Sequence[float]] | None,
    mirror_x: bool = False,
) -> tuple[list[list[float]], float]:
    """Translate relative to wrist (0) and scale by palm length (0 -> 9)."""
    if not landmarks or len(landmarks) < 21:
        return [[0.0, 0.0, 0.0] for _ in range(21)], 0.0

    wrist = landmarks[0]
    middle_mcp = landmarks[9]
    palm_scale = max(_dist(wrist, middle_mcp), 1e-4)
    sign_x = -1.0 if mirror_x else 1.0

    norm_pts: list[list[float]] = []
    for pt in landmarks[:21]:
        norm_pts.append(
            [
                ((float(pt[0]) - float(wrist[0])) * sign_x) / palm_scale,
                (float(pt[1]) - float(wrist[1])) / palm_scale,
                (float(pt[2]) - float(wrist[2])) / palm_scale,
            ]
        )
    return norm_pts, palm_scale


def _single_hand_descriptors(norm_pts: list[list[float]], present: bool) -> tuple[list[float], list[float], list[float], list[float]]:
    if not present:
        return [0.0] * 5, [0.0] * 5, [0.0] * 4, [0.0] * 3

    angles = [
        _angle(norm_pts[2], norm_pts[3], norm_pts[4]),
        _angle(norm_pts[5], norm_pts[6], norm_pts[8]),
        _angle(norm_pts[9], norm_pts[10], norm_pts[12]),
        _angle(norm_pts[13], norm_pts[14], norm_pts[16]),
        _angle(norm_pts[17], norm_pts[18], norm_pts[20]),
    ]
    tip_dists = [
        _dist(norm_pts[4], norm_pts[0]),
        _dist(norm_pts[8], norm_pts[0]),
        _dist(norm_pts[12], norm_pts[0]),
        _dist(norm_pts[16], norm_pts[0]),
        _dist(norm_pts[20], norm_pts[0]),
    ]
    inter_dists = [
        _dist(norm_pts[4], norm_pts[8]),
        _dist(norm_pts[4], norm_pts[12]),
        _dist(norm_pts[8], norm_pts[12]),
        _dist(norm_pts[12], norm_pts[16]),
    ]
    # Palm normal via cross(index_mcp - wrist, pinky_mcp - wrist)
    u = norm_pts[5]
    v = norm_pts[17]
    nx = u[1] * v[2] - u[2] * v[1]
    ny = u[2] * v[0] - u[0] * v[2]
    nz = u[0] * v[1] - u[1] * v[0]
    norm_len = max(math.sqrt(nx * nx + ny * ny + nz * nz), 1e-5)
    palm_normal = [nx / norm_len, ny / norm_len, nz / norm_len]

    return angles, tip_dists, inter_dists, palm_normal


def extract_static_features(
    left_landmarks: Sequence[Sequence[float]] | None,
    right_landmarks: Sequence[Sequence[float]] | None,
) -> np.ndarray:
    """Build the 166-dim combined two-hand feature vector for a single frame."""
    has_left = bool(left_landmarks and len(left_landmarks) >= 21)
    has_right = bool(right_landmarks and len(right_landmarks) >= 21)

    # Mirror left hand X when normalizing shape so left/right alphabet shapes align
    left_norm, left_scale = _normalize_single_hand(left_landmarks if has_left else None, mirror_x=True)
    right_norm, right_scale = _normalize_single_hand(right_landmarks if has_right else None, mirror_x=False)

    l_ang, l_tip, l_inter, l_palm = _single_hand_descriptors(left_norm, has_left)
    r_ang, r_tip, r_inter, r_palm = _single_hand_descriptors(right_norm, has_right)

    # Two-hand interaction geometry in camera space normalized by mean palm scale
    interaction = [0.0, 0.0, 0.0, 0.0]
    if has_left and has_right:
        mean_scale = max((left_scale + right_scale) * 0.5, 1e-4)
        lw = left_landmarks[0]  # type: ignore[index]
        rw = right_landmarks[0]  # type: ignore[index]
        lp = left_landmarks[9]  # type: ignore[index]
        rp = right_landmarks[9]  # type: ignore[index]
        interaction = [
            _dist(lw, rw) / mean_scale,
            _dist(lp, rp) / mean_scale,
            (float(lp[0]) - float(rp[0])) / mean_scale,
            (float(lp[1]) - float(rp[1])) / mean_scale,
        ]

    flat_left = [c for pt in left_norm for c in pt]
    flat_right = [c for pt in right_norm for c in pt]

    vec = (
        [1.0 if has_left else 0.0, 1.0 if has_right else 0.0]
        + flat_left
        + flat_right
        + l_ang
        + r_ang
        + l_tip
        + r_tip
        + l_inter
        + r_inter
        + l_palm
        + r_palm
        + interaction
    )
    return np.asarray(vec, dtype=np.float32)


def extract_sequence_features(
    frames: Sequence[dict],
    seq_len: int = DEFAULT_SEQ_LEN,
) -> np.ndarray:
    """Extract a (seq_len, 178) temporal two-hand feature tensor from a sequence of frames.

    Each frame dict may have keys `"left"` and `"right"`, each holding 21x3 landmarks or None.
    """
    if not frames:
        return np.zeros((seq_len, DYNAMIC_FEATURE_DIM), dtype=np.float32)

    # Resample temporally preserving frame order
    src_len = len(frames)
    indices = [round((step / max(1, seq_len - 1)) * (src_len - 1)) for step in range(seq_len)]
    sampled = [frames[idx] for idx in indices]

    static_rows = [
        extract_static_features(f.get("left"), f.get("right"))
        for f in sampled
    ]

    seq_rows: list[np.ndarray] = []
    for t in range(seq_len):
        curr = sampled[t]
        prev = sampled[max(0, t - 1)]

        def _vel(hand_key: str, lm_idx: int) -> list[float]:
            c_hand = curr.get(hand_key)
            p_hand = prev.get(hand_key)
            if not c_hand or not p_hand or len(c_hand) < 21 or len(p_hand) < 21:
                return [0.0, 0.0, 0.0]
            return [
                float(c_hand[lm_idx][0]) - float(p_hand[lm_idx][0]),
                float(c_hand[lm_idx][1]) - float(p_hand[lm_idx][1]),
                float(c_hand[lm_idx][2]) - float(p_hand[lm_idx][2]),
            ]

        vel = _vel("left", 0) + _vel("right", 0) + _vel("left", 8) + _vel("right", 8)
        row = np.concatenate([static_rows[t], np.asarray(vel, dtype=np.float32)])
        seq_rows.append(row)

    return np.stack(seq_rows, axis=0)
