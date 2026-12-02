# SignAI 3D Human ASL Avatar Testing Checklist

## Automated Verification Commands

- **Backend Unit & API Suite** (from `backend/`):
  ```powershell
  python -m unittest discover -s tests -v
  ```
- **Frontend Unit Tests & Production Build** (from `frontend/`):
  ```powershell
  npm.cmd test
  npm.cmd run build
  ```

## Manual Interactive Verification (All 12 Benchmark Prompts)

Open `http://localhost:5173/` -> **Communication Workspace** and verify each item:

1. **ASL Alphabet A–Z & Numbers 0–9**: Click `A–Z & 0–9` under Kai/Maya, test `J`, `Z` (dynamic paths), `M/N/T` thumb placement, `3` (thumb+index+middle), and `Play All A–Z` / `Show All Gestures`.
2. **Hello**: Verify `HELLO` handshape touches near temple/brow and arcs outward with `happy` facial expression.
3. **Thank You**: Verify `THANK-YOU` sweeps forward from chin cleanly without intersecting the face.
4. **Please**: Verify `PLEASE` circles chest warmly.
5. **Help Me**: Send `"Help me"` -> verifies two-handed `HELP` lifting together + `ME`, switching cleanly in `GestureTimeline`.
6. **How are you?**: Verify ASL WH-final order (`YOU HOW [NMM:WH-Question]`) with furrowed brows and head tilt.
7. **I love you**: Verify `I-LOVE-YOU` (Thumb + Index + Pinky extended, Middle & Ring folded) with `happy` blendshapes.
8. **My name is Tushar**: Verify `ME NAME FS:TUSHAR` spells `T-U-S-H-A-R` sequentially on the timeline.
9. **I want water**: Verify ASL SOV reordering (`ME WATER WANT`) with claw pull-in on `WANT`.
10. **I am happy**: Verify copula drop (`ME HAPPY`) with two-hand chest lift & `happy` morph smile.
11. **What is artificial intelligence?**: Verify streamed reply from `SignAI Mini (Local)` or OpenAI, speech playback + live mouth lip-sync, and ASL gloss playback.
12. **Explain machine learning**: Verify streamed educational reply (`HOW LEARN`) and individual sign click-to-replay in `GestureTimeline`.
13. **Camera Controls & Presets**: Test `Full Body`, `Upper Body`, `Hands View`, `0.5x (Slow)`, `1.0x (Normal)`, `1.5x (Fast)`, `Pause`, `Stop`, `Replay`, `Reset Pose`, `Expand`, and `Customize` (`Male (Kai)` / `Female (Maya)`).
