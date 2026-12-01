# SignAI ML Pipeline (`ml/`)

This directory contains the offline training and signer-disjoint evaluation scripts for Phase 4 (full A–Z fingerspelling, including dynamic `J` and `Z`) and Phase 5 (ASL Word Mode temporal sequences).

## Key Principles

1. **Landmark-first privacy:** Train on normalized 21-point MediaPipe hand landmarks (`63` floats per frame) rather than raw stored user video whenever possible.
2. **Parity with browser normalization:** `training/landmark_utils.py` mirrors `frontend/src/services/recognition.ts` (`normalizeLandmarks`): wrist-centered `(0)`, scaled by palm length `(0 -> 9)`, and X-mirrored for left-handed samples.
3. **Unseen-signer evaluation:** Always split datasets by `signer_id` (`GroupShuffleSplit` / disjoint signer IDs), never randomly by frame, so reported accuracy reflects real generalization to new users.

## Quick Workflow

```powershell
# Train static A-Z classifier from a landmark CSV (signer_id,label,handedness,x0..z20)
python ml/training/train_static_mlp.py --data ml/datasets/asl_letters.csv --out ml/models/asl_letters.json

# Evaluate accuracy on held-out signers
python ml/evaluation/evaluate_unseen_signers.py --data ml/datasets/asl_letters.csv --model ml/models/asl_letters.json
```
