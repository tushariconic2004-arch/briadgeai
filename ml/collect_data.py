"""Dataset catalog and webcam landmark collection script (supports OpenCV/MediaPipe CLI & JSONL storage)."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import time

ALPHABET_LABELS = [chr(c) for c in range(ord("A"), ord("Z") + 1)]
NUMBER_LABELS = [str(n) for n in range(10)]
DYNAMIC_WORD_LABELS = [
    "HELLO", "GOODBYE", "THANK_YOU", "PLEASE", "SORRY", "YES", "NO", "HELP",
    "STOP", "EAT", "DRINK", "WATER", "FOOD", "LOVE", "HAPPY", "SAD", "NAME",
    "FRIEND", "HOME", "SCHOOL", "WORK", "FAMILY", "UNDERSTAND", "WANT",
    "NEED", "MORE", "FINISHED", "UNKNOWN",
]

DATASET_ROOT = Path(__file__).resolve().parents[1] / "dataset"


def ensure_dataset_dirs() -> None:
    for category in ("alphabet", "numbers", "dynamic_signs", "processed"):
        (DATASET_ROOT / category).mkdir(parents=True, exist_ok=True)


def save_sample(
    category: str,
    label: str,
    frames: list[dict],
    signer_id: str = "user_1",
    handedness: str = "Right",
    metadata: dict | None = None,
) -> Path:
    """Append a single static or dynamic landmark sample to dataset/<category>/<label>.jsonl."""
    ensure_dataset_dirs()
    safe_label = label.strip().upper().replace(" ", "_")
    target_dir = DATASET_ROOT / category
    target_dir.mkdir(parents=True, exist_ok=True)
    out_file = target_dir / f"{safe_label}.jsonl"

    record = {
        "label": safe_label,
        "category": category,
        "signer_id": signer_id,
        "handedness": handedness,
        "timestamp": time.time(),
        "frames": frames,
        "metadata": metadata or {},
    }
    with out_file.open("a", encoding="utf-8") as handle:
        handle.write(json.dumps(record) + "\n")
    return out_file


def collect_from_webcam(category: str, label: str, samples: int, seq_len: int, signer_id: str) -> None:
    """Interactive OpenCV + MediaPipe collector when cv2 and mediapipe are installed."""
    try:
        import cv2  # type: ignore
        import mediapipe as mp  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "OpenCV (cv2) and MediaPipe Python packages are required for CLI webcam capture. "
            "Alternatively, record samples directly in the SignAI browser Training Lab UI."
        ) from exc

    mp_hands = mp.solutions.hands
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        raise RuntimeError("Could not open webcam index 0.")

    collected = 0
    is_dynamic = category == "dynamic_signs"
    print(f"Collecting {samples} samples for {category}/{label}. Press SPACE to capture, Q to quit.")

    with mp_hands.Hands(
        static_image_mode=False,
        max_num_hands=2,
        min_detection_confidence=0.6,
        min_tracking_confidence=0.55,
    ) as hands:
        while collected < samples:
            ok, frame = cap.read()
            if not ok:
                continue
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            res = hands.process(rgb)

            cv2.putText(
                frame,
                f"{label} ({collected}/{samples}) - SPACE to record",
                (16, 36),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                (0, 255, 160),
                2,
            )
            cv2.imshow("SignAI Dataset Collector", frame)
            key = cv2.waitKey(1) & 0xFF
            if key == ord("q"):
                break
            if key == ord(" "):
                frames_buffer: list[dict] = []
                target_frames = seq_len if is_dynamic else 1
                while len(frames_buffer) < target_frames:
                    ok2, f2 = cap.read()
                    if not ok2:
                        continue
                    r2 = hands.process(cv2.cvtColor(f2, cv2.COLOR_BGR2RGB))
                    left_pts = None
                    right_pts = None
                    if r2.multi_hand_landmarks and r2.multi_handedness:
                        for lm, hd in zip(r2.multi_hand_landmarks, r2.multi_handedness):
                            pts = [[p.x, p.y, p.z] for p in lm.landmark]
                            if hd.classification[0].label == "Left":
                                left_pts = pts
                            else:
                                right_pts = pts
                    frames_buffer.append({"left": left_pts, "right": right_pts})
                save_sample(category, label, frames_buffer, signer_id=signer_id)
                collected += 1
                print(f"Saved sample {collected}/{samples}")

    cap.release()
    cv2.destroyAllWindows()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Collect ASL landmark samples into dataset/.")
    parser.add_argument("--category", choices=["alphabet", "numbers", "dynamic_signs"], required=True)
    parser.add_argument("--label", required=True)
    parser.add_argument("--samples", type=int, default=20)
    parser.add_argument("--seq-len", type=int, default=30)
    parser.add_argument("--signer", default="signer_1")
    args = parser.parse_args()
    collect_from_webcam(args.category, args.label, args.samples, args.seq_len, args.signer)
