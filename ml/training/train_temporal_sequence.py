"""Resample and prepare temporal landmark sequences for J/Z and Word Mode models.

Expects JSONL sequences: {"signer_id": "s1", "label": "HELLO", "handedness": "Right", "frames": [[[x,y,z], ...], ...]}
Resamples every clip to a fixed T=30 frame window of 63 normalized features per frame.
"""

import argparse
import json
from pathlib import Path

from landmark_utils import normalize_landmarks


def resample_sequence(
    frames: list[list[list[float]]],
    handedness: str,
    target_len: int = 30,
) -> list[list[float]]:
    if not frames:
        raise ValueError("Sequence has no frames")

    norm_frames = [normalize_landmarks(frame, handedness) for frame in frames]
    if len(norm_frames) == target_len:
        return norm_frames

    resampled: list[list[float]] = []
    last_idx = len(norm_frames) - 1
    for step in range(target_len):
        src_idx = round((step / max(1, target_len - 1)) * last_idx)
        resampled.append(norm_frames[src_idx])
    return resampled


def main() -> None:
    parser = argparse.ArgumentParser(description="Prepare fixed-length ASL temporal sequences.")
    parser.add_argument("--data", type=Path, required=True, help="Input JSONL sequence file.")
    parser.add_argument("--out", type=Path, required=True, help="Output processed JSONL file.")
    parser.add_argument("--frames", type=int, default=30, help="Target sequence length.")
    args = parser.parse_args()

    processed: list[str] = []
    with args.data.open("r", encoding="utf-8") as handle:
        for line in handle:
            if not line.strip():
                continue
            item = json.loads(line)
            seq = resample_sequence(
                item["frames"],
                item.get("handedness", "Right"),
                target_len=args.frames,
            )
            processed.append(
                json.dumps(
                    {
                        "signer_id": item["signer_id"],
                        "label": item["label"].strip().upper(),
                        "sequence": seq,
                    }
                )
            )

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text("\n".join(processed) + ("\n" if processed else ""), encoding="utf-8")
    print(f"Wrote {len(processed)} resampled sequences to {args.out}")


if __name__ == "__main__":
    main()
