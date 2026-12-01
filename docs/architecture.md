# SignAI Architecture

## Overview

SignAI uses a **client-first recognition** + **backend AI orchestration** split:

1. **Browser (React + TypeScript + Vite + Tailwind CSS)**
   - **Camera & Hand Tracking (Phases 2–3):** `navigator.mediaDevices.getUserMedia` + `@mediapipe/tasks-vision` run entirely locally. Raw video frames never leave the browser in v1.
   - **ASL Recognition & Assembly (Phases 4–5):** Normalised 21-point hand landmarks feed lightweight browser classifiers with hold-duration debouncing to build an editable draft.
   - **3D Avatar Output (Phases 7–8):** Three.js / React Three Fiber renders `frontend/public/models/avatar.glb` and sequences clips from the validated `sign_library` manifest using pose cross-fading.
   - **State & Accessibility:** v1 persists settings and session chat history in `localStorage`. Browser Web Speech API (`window.speechSynthesis`) handles optional spoken output.

2. **Backend (FastAPI + Python)**
   - **`POST /api/chat`:** Receives confirmed English text, conversation context, and response preferences (`plain_english`, `include_asl_gloss`).
   - **AI + Constrained ASL Glossing:** Calls the configured LLM provider with API keys kept strictly in `.env`, returning both English text and a constrained ASL gloss sequence referencing only validated `sign_library` IDs, `[FS:...]` fingerspelling tags, and `[NMM:...]` markers.
   - **`/api/recognition` (Reserved):** Optional server-side endpoint for later-phase temporal model evaluation or consent-based dataset tooling.

## Asset Sync Pipeline (`avatar/` -> `frontend/public/`)

- Author Blender source rigs and sign animations in `avatar/blender/` and `avatar/animations/`.
- Store reviewed sign definitions and clip timing metadata in `avatar/sign_library/`.
- Export runtime `.glb` files and validated manifest JSON into `frontend/public/models/` so the frontend loads static assets directly.
