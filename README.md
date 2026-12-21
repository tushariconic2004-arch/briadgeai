# SignAI — AI-Powered Sign Language Communication & Knowledge Assistant

> **Permanent Live Demo (GitHub Pages):** https://tushariconic2004-arch.github.io/briadgeai/  
> **GitHub Repository:** https://github.com/tushariconic2004-arch/briadgeai

> **Project vision:** Help people who are non-speaking or prefer sign language communicate with others and access information through a website that understands sign language, displays text, answers questions with AI, and presents its answers in sign language through an animated avatar.

---

## 1. What is SignAI?

SignAI is a web-based communication and knowledge assistant designed to make digital communication more accessible for people who use sign language.

A user can show signs to their camera. The application detects hand movements and, as the system develops, facial expressions and body movements. It converts recognised signing into editable English text. The text can then be sent to an AI assistant, which can answer questions, explain topics, and help with everyday tasks.

The answer is returned in **two forms at the same time**:

1. **Text response:** The AI's answer appears on the screen in readable English (with an optional Plain English mode).
2. **Sign-language response:** A 3D animated human avatar performs the corresponding validated signs.

The goal is not simply to recognise hand gestures. The goal is to create a two-way communication bridge so that people who use sign language can ask questions, understand answers, learn, and communicate more independently.

### The problem we want to address

People who communicate through sign language can face barriers when digital services, information systems, or other people do not understand their preferred communication method. Many applications only convert a small set of gestures into words. SignAI aims to go further by combining:

- Camera-based sign-language input.
- Editable text transcription of recognised signs.
- An AI knowledge assistant.
- Text answers (standard or Plain English).
- Sign-language answers through an animated avatar.
- Optional browser text-to-speech (`window.speechSynthesis`) for communicating with people who do not understand sign language.

SignAI is intended to support communication and accessibility. It is not a replacement for qualified interpreters, and users must always be able to correct or edit any text the system recognises incorrectly.

---

## 2. Main objectives

- Recognise **American Sign Language (ASL)** from a webcam.
- Provide two recognition modes:
  - **Letter Mode:** Recognise ASL fingerspelling from A–Z and combine letters into words.
  - **Word Mode:** Recognise complete signs and, over time, sign sequences and sentences.
- Convert recognised signing into editable English text.
- Allow users to type a message when they do not want to use the camera.
- Send the confirmed message to an AI assistant.
- Display the AI response as text.
- Translate supported responses into ASL gloss sequences and play them using a 3D animated avatar.
- Provide optional spoken output so a hearing person can hear the user's typed or recognised message.
- Make the interface clear, accessible, responsive, and easy to use with visual-only status feedback.

**Language scope:** The first version targets ASL. ASL is a complete language with its own grammar, spatial referencing, and non-manual markers (facial expressions, head tilt, posture). It is not English represented word-for-word by hand gestures. Other sign languages, including Indian Sign Language (ISL), require separate language data, translation rules, and validation.

---

## 3. Who can use it?

- People who are non-speaking and use sign language.
- Deaf and Hard-of-Hearing users who prefer signing to typing.
- People learning ASL.
- Hearing people who want to communicate with someone who signs.
- Educators, accessibility teams, and organisations exploring inclusive communication tools.

Not every non-speaking person uses sign language. Therefore, SignAI always provides a first-class text-input option and never assumes every user communicates the same way.

---

## 4. Core features

| Feature | What it does |
| --- | --- |
| Live camera | Requests permission, displays webcam feed, handles permission denial/missing devices |
| ASL Letter Mode | Recognises fingerspelled letters and assembles words with hold/motion debouncing |
| ASL Word Mode | Recognises supported signs and sign sequences |
| Recognition preview | Shows detected text draft and confidence state before sending |
| Text editing | Lets the user correct recognition mistakes before confirming |
| AI assistant | Answers questions and explains topics (with optional Plain English mode) |
| Text answer | Displays the assistant's answer |
| ASL avatar | Performs validated signs with blended transitions |
| Avatar controls | Play, pause, replay, speed (`0.5x`–`1.25x`), size, and fullscreen |
| Output modes | Combined (text + sign), text only, or sign only |
| Optional speech | Reads a confirmed message aloud via browser Web Speech API |
| Session chat history | Keeps the conversation visible during a session (stored locally in v1) |
| Accessibility settings | High contrast, adjustable text scale, keyboard navigation, ARIA live updates |

---

## 5. Complete application workflow

### A. User asks a question using sign language

1. The user opens SignAI.
2. The user selects **ASL Letter Mode** or **ASL Word Mode**.
3. The user allows camera access.
4. The browser captures webcam frames locally. MediaPipe tracks 21 hand landmarks per hand (and, in later versions, facial expressions and body posture).
5. Client-side recognition predicts letters, words, or sign sequences.
6. A text assembly layer applies hold-duration debouncing and builds an editable English text draft.
7. The user reviews/edits the draft and presses **Send**.
8. The confirmed text is sent over HTTPS to the FastAPI backend.
9. The AI generates an English answer (and, when enabled, a constrained ASL gloss sequence).
10. The English text is displayed immediately.
11. Validated ASL sign sequences and non-manual markers are queued in the avatar animation controller.
12. The 3D avatar performs the response with smooth pose blending and synchronised captions.
13. The user can replay, adjust speed, or switch output modes (`combined`, `text`, `sign`).

### B. User types a question

1. The user types a question in the chat composer.
2. The application sends it to the FastAPI backend.
3. The AI generates an answer.
4. The answer appears as text and, when supported, as ASL avatar animation.

### C. User communicates with a hearing person

1. The user signs in front of the camera or types a message.
2. SignAI shows the editable draft; the user checks and confirms it.
3. The text is displayed and can optionally be read aloud using browser `window.speechSynthesis`.
4. The other person reads or hears the message and can type a reply.
5. SignAI displays that reply as text and translates supported content into ASL avatar animation.

### Workflow diagram

```mermaid
flowchart TD
    A["Open SignAI"] --> B{"Choose input method"}
    B --> C["Camera: ASL Letter Mode"]
    B --> D["Camera: ASL Word Mode"]
    B --> E["Type a message"]
    C --> F["Client-side MediaPipe + recognition"]
    D --> F
    F --> G["Debounce & build English text draft"]
    G --> H["User reviews and corrects text"]
    E --> I["Prepare typed message"]
    H --> J["Send confirmed message"]
    I --> J
    J --> K["FastAPI AI knowledge assistant"]
    K --> L["Generate answer"]
    L --> M["Display English text"]
    L --> N["Constrained English-to-ASL gloss layer"]
    N --> O["Validated ASL sign sequence + NMM markers"]
    O --> P["3D avatar animation with pose blending"]
    M --> Q["Combined text and sign response"]
    P --> Q
    Q --> R["User watches, replays, or changes output mode"]
```

---

## 6. Components and technologies required

SignAI is primarily a **software project**. A laptop, webcam, and internet connection are enough for the first prototype.

### A. Hardware

| Component | Purpose | Required for v1? |
| --- | --- | --- |
| Laptop or desktop | Runs the website and development tools | Yes |
| Webcam | Captures hand signs | Yes (built-in webcam is sufficient) |
| Microphone | Optional voice input for hearing partners in v2 | No |
| Speakers / headphones | Plays optional spoken output | No |
| Internet connection | Connects to hosted AI APIs | Recommended |
| GPU | Speeds up offline ML training | No for initial browser prototype |

### B. Software and development tools

| Tool / technology | Purpose |
| --- | --- |
| Visual Studio Code | Main development environment |
| Git and GitHub | Version control and project backup |
| Node.js (v20/v22+) and npm | Run and manage the frontend |
| React + TypeScript | Build the accessible website interface |
| Vite | Frontend development and build tool |
| Tailwind CSS | Responsive styling and high-contrast utilities |
| Python (3.11+) | Backend API, ML training, and evaluation |
| FastAPI + Uvicorn | Backend REST API with `CORSMiddleware` |
| MediaPipe Tasks Vision | Client-side browser hand landmark detection |
| TensorFlow / PyTorch / ONNX | Train sign models and export lightweight browser models |
| Three.js + React Three Fiber | Render the 3D avatar (match R3F major version to React version) |
| Blender | Create, rig, and export the 3D avatar (`.glb`) and sign clips |
| AI model / API | Generate answers and constrained ASL gloss plans |
| Web Speech API | Zero-backend optional text-to-speech (`window.speechSynthesis`) |
| Browser `localStorage` (v1) / Database (v2) | Persist preferences and session history in v1; accounts/cloud sync in v2 |

### C. Client-first sign recognition pipeline

To protect privacy and minimize latency, video frames never leave the browser in v1:

1. **Local frame capture:** `navigator.mediaDevices.getUserMedia` feeds a local `<video>` element.
2. **Landmark extraction:** MediaPipe Hand Landmarker detects 21 3D landmarks per hand in the browser.
3. **Landmark normalization:** Translate landmarks relative to the wrist, scale by palm size, and normalize handedness (so left- and right-handed signers map consistently).
4. **Classification:**
   - **Static handshapes (A–Z minus J/Z):** Lightweight MLP or cosine/landmark classifier exported to ONNX/TF.js.
   - **Dynamic letters (J, Z) and Word Mode signs:** Sliding-window temporal model (e.g., 1D-CNN, GRU/LSTM, or Transformer over 20–45 landmark frames).
5. **Text assembly & debouncing:**
   - Hold-duration threshold (e.g., stable prediction for `~400–600 ms`) before appending a letter.
   - Motion-settling filter to ignore transition frames between signs.
   - Explicit handling for repeated letters (e.g., `LL`), space/backspace gestures or UI buttons, and confidence thresholds (`Uncertain — please repeat`).

*Note:* The `backend/app/routes/recognition.py` route is reserved for optional server-side temporal evaluation or consent-based dataset tooling in later phases—not raw webcam streaming in v1.

### D. AI assistant components

- Accessible chat interface with visual loading/error states.
- FastAPI backend (`POST /api/chat`) keeping API keys strictly in `.env` on the server.
- Conversation context manager + rate limiting + safe fallback errors.
- Optional **Plain English** system prompt mode for concise, clear answers.

### E. Constrained English-to-ASL translation & avatar pipeline

An AI-generated English paragraph cannot be naively mapped word-for-word to hand gestures. For v1:

- **Constrained Gloss Generation:** The translation layer asks the AI (or deterministic mapper) to output a gloss sequence drawn *strictly* from `sign_library` IDs, plus explicit fingerspelling tags (`[FS:NAME]`) and non-manual markers (`[NMM:WH_Q]`, `[NMM:YN_Q]`, `[NMM:NEG]`).
- **Explicit Coverage Reporting:** Each response includes a coverage status (`full`, `partial`, or `text-only`). When a concept is unsupported, the UI shows the English text and clearly states that sign output is unavailable or partial.
- **Smooth Avatar Playback:**
  - Every Blender animation clip starts and ends in a shared **neutral ready pose**.
  - The Three.js controller uses `AnimationAction.crossFadeTo(...)` for smooth transitions and scales playback cleanly (`0.5x`–`1.25x`).
  - Framing covers waist-up with generous headroom so forehead/cheek signs are never cropped, using high-contrast lighting and attire distinct from skin tones.
  - Each sign clip exports timing metadata so subtitles/gloss highlights stay synchronised with the avatar.

---

## 7. System architecture

```text
                 SIGN LANGUAGE USER
                         |
             +-----------+-----------+
             |                       |
     Webcam (Local)             Text input
             |                       |
   MediaPipe (Browser)               |
             |                       |
 Client-side ASL model               |
             |                       |
  Debounced text draft <-------------+
             |
   User reviews & confirms
             |
   HTTPS POST /api/chat
             |
   Python FastAPI backend
             |
   AI knowledge assistant
             |
     +-------+-----------------------+
     |                               |
 English text               Constrained ASL gloss plan
 (Standard / Plain)                  |
     |                      Validated sign_library + [FS]
     |                               |
     |                      Three.js Animation Controller
     |                               |
     +-------------> Combined UI <---+
              (Text + 3D Avatar + Synced Captions)
```

---

## 8. Project folder structure

```text
bridgeai/ (SignAI)
│
├── frontend/
│   ├── public/
│   │   └── models/                  # Exported signai_avatar.glb + sign manifest JSON
│   ├── scripts/
│   │   └── copy-mediapipe-wasm.mjs  # Copies MediaPipe WASM assets on npm install
│   └── src/
│       ├── components/
│       │   ├── Navbar.tsx
│       │   ├── ChatWindow.tsx
│       │   ├── CameraView.tsx
│       │   ├── SignModeSelector.tsx
│       │   ├── RecognizedText.tsx
│       │   ├── MessageInput.tsx
│       │   ├── SignAvatar.tsx
│       │   └── AvatarControls.tsx
│       ├── pages/
│       │   ├── Home.tsx
│       │   ├── Chat.tsx
│       │   └── Settings.tsx
│       ├── services/
│       │   ├── camera.ts
│       │   ├── handTracking.ts
│       │   ├── recognition.ts
│       │   ├── chatbot.ts
│       │   ├── speech.ts
│       │   ├── aslPoses.ts
│       │   └── avatar.ts
│       ├── types/
│       │   └── signai.ts
│       ├── App.tsx
│       └── main.tsx
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── routes/
│   │   │   ├── chat.py
│   │   │   └── recognition.py
│   │   ├── ai/
│   │   │   ├── chatbot.py
│   │   │   └── asl_translation.py
│   │   └── services/
│   │       └── animation_service.py
│   ├── requirements.txt
│   └── .env.example
│
├── ml/
│   ├── datasets/
│   ├── notebooks/
│   ├── training/
│   ├── models/
│   └── evaluation/
│
├── avatar/
│   ├── blender/                     # export_avatar_glb.mjs & blender_rig_spec.py
│   ├── animations/
│   └── sign_library/                # Validated sign manifests synced to frontend/public/
│
├── docs/
│   ├── workflow.md
│   ├── architecture.md
│   └── testing.md
│
├── .gitignore
└── README.md
```

---

## 9. Development roadmap

Build in small working stages and verify each stage before starting the next.

- **Phase 1 — Website foundation:** React + TypeScript + Tailwind UI, accessible Home/Chat/Settings views, text input, session history, output mode & Plain English toggles, Web Speech TTS.
- **Phase 2 — Webcam integration:** `getUserMedia` service, live mirrored preview, start/stop controls, camera-on indicator, permission-denied & missing-device recovery states, responsive layout docking.
- **Phase 3 — Hand tracking:** Client-side MediaPipe Hand Landmarker overlay, 1- and 2-hand detection, lighting/distance testing.
- **Phase 4 — ASL Letter Mode:** Normalized A–Z landmark classifier, dynamic J/Z temporal sequence handling, hold debouncing, word assembly, edit-before-send preview.
- **Phase 5 — ASL Word Mode:** Starter vocabulary of 20–50 core signs, temporal sequence model, unseen-signer validation, low-confidence fallback.
- **Phase 6 — AI knowledge assistant:** Connect FastAPI `/api/chat` to hosted LLM API, rate limiting, Plain English toggle, robust error messages.
- **Phase 7 — 3D avatar:** Rigged upper-body Blender GLB model with clear fingers + facial blendshapes, loaded in React Three Fiber with test idle/sign playback.
- **Phase 8 — English-to-ASL response:** Constrained gloss generator + validated `sign_library` manifest + `crossFadeTo` sequencer + fingerspelling fallback + synced subtitles.
- **Phase 9 — Combined experience & testing:** End-to-end testing with ASL signers, layout polish, speed/fullscreen controls, latency profiling.
- **Phase 10 — Deployment:** Static frontend hosting (e.g., Vercel), HTTPS Python backend hosting, privacy policy, and consent-based telemetry.

---

## 10. Recommended v1 scope

1. Accessible chat website with text input and session persistence (`localStorage`).
2. Live webcam integration with clear privacy/camera-active indicators.
3. Hand landmark detection in the browser.
4. A small, well-tested ASL fingerspelling + starter word vocabulary.
5. Editable recognition preview with confidence indicator.
6. FastAPI AI assistant with Standard and Plain English output.
7. 3D avatar performing validated starter signs + explicit unsupported-sign notice.
8. Zero user accounts or server-side video storage in v1 (deferred to v2).

---

## 11. Privacy, safety, and accessibility

- Request camera access only on explicit user action; show a persistent visual **Camera Active** badge and instant **Stop Camera** control.
- Never record, upload, or store raw webcam video by default.
- Keep API keys strictly on the backend in `.env`.
- Always allow users to inspect and edit recognised text before sending.
- Display uncertainty visually instead of guessing silently.
- Use visual-only status indicators (no audio-only alerts), high contrast options, keyboard shortcuts, and screen-reader ARIA live regions.
- Validate ASL glosses and avatar animations with qualified ASL signers/interpreters.

---

## 12. Quantitative success targets (v1)

| Area | Target metric |
| --- | --- |
| Hand tracking | `>= 90%` hand detection across well-lit frontal signing at `>= 15–24 FPS` |
| Letter recognition | `>= 85%` accuracy on unseen signers (excluding J/Z until temporal model) |
| Word recognition | `>= 80%` top-1 accuracy on starter 20–50 sign vocabulary on unseen signers |
| AI response latency | `< 2.5 s` time-to-first-response from `POST /api/chat` |
| Avatar playback | Smooth `30–60 FPS` WebGL rendering with `<= 150 ms` clip cross-fade transitions |
| ASL output quality | Reviewed and approved by qualified ASL users before public release |
| Privacy | `0` video frames transmitted or persisted without explicit opt-in |

---

## 13. Setup & run commands (Windows PowerShell)

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

*Note on future Phase 3 & Phase 7 packages:* When adding `@react-three/fiber` and `@react-three/drei`, match their major version to your installed React version (e.g., `@react-three/fiber@^9` for React 19, or `^8` for React 18).

### Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

> **Note:** If PowerShell blocks `npm` or `Activate.ps1` due to execution policy, run `npm.cmd` instead of `npm`, or run `.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000`.

---

## 14. Permanent GitHub Pages Hosting

SignAI includes an automated GitHub Actions workflow ([`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)) that builds the standalone React + MediaPipe + Three.js + browser ML + Web Speech frontend (`--base=/briadgeai/`) on every push to `main`.

- **Permanent URL:** `https://tushariconic2004-arch.github.io/briadgeai/`
- **One-time repository setup (if not already active):** Open **GitHub Repository -> Settings -> Pages -> Build and deployment -> Source** and select **GitHub Actions**.
- When hosted statically on GitHub Pages without a local backend running, SignAI automatically uses its **Browser Offline Mini** assistant so typed questions, webcam ASL recognition, 3D ASL avatar signing, and Web Speech voice output all work directly in the browser. For OpenAI Responses API & SQLite history, run the local `backend/` server alongside the app.
