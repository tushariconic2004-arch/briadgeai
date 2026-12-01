# SignAI End-to-End Workflows

## 1. Sign-to-AI-to-Sign Query

1. User opens the Chat workspace and chooses **Letter Mode** or **Word Mode**.
2. User clicks **Start Camera**; the browser requests webcam access and shows a persistent **Camera Active** indicator.
3. Landmarks and predicted tokens build an editable draft in the **Recognised Text** panel.
4. User reviews or edits the draft and presses **Send**.
5. Frontend calls `POST /api/chat` on the FastAPI backend.
6. Backend returns:
   - `reply`: English text (standard or Plain English).
   - `asl_plan`: `{ coverage: "full" | "partial" | "none", glosses: [...] }`.
7. Frontend renders the text reply immediately and plays the avatar sign sequence (or shows a clear fallback notice when coverage is partial/none).

## 2. Hearing-Partner Communication Mode

1. Signing user signs or types a message and confirms it.
2. User clicks **Read Aloud** (Web Speech API) so a hearing partner can hear the message.
3. Hearing partner reads/hears the message and types a reply in the chat box.
4. SignAI displays the reply as text and queues supported ASL output on the avatar.
