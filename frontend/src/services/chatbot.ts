import type { AslPlan, ChatMessage } from '../types/signai';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';

export interface ChatApiRequest {
  message: string;
  plainEnglish: boolean;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export interface ChatApiResponse {
  reply: string;
  aslPlan: AslPlan;
  source: 'backend' | 'local-fallback';
}

/**
 * Sends a confirmed user message to the FastAPI backend.
 * Falls back cleanly to a local preview response if the backend server is not yet running.
 */
export async function sendChatMessage(req: ChatApiRequest): Promise<ChatApiResponse> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: req.message,
        plain_english: req.plainEnglish,
        history: req.history.slice(-8),
      }),
    });

    if (!response.ok) {
      throw new Error(`Backend responded with status ${response.status}`);
    }

    const data = (await response.json()) as {
      reply: string;
      asl_plan?: AslPlan;
    };

    return {
      reply: data.reply,
      aslPlan: data.asl_plan ?? {
        coverage: 'none',
        note: 'Text reply delivered; ASL avatar library will animate validated signs in Phase 8.',
        glosses: [],
      },
      source: 'backend',
    };
  } catch {
    const reply = req.plainEnglish
      ? `Local preview: I received "${req.message}". Start the FastAPI backend on ${API_BASE_URL} for live AI responses.`
      : `Local preview mode: Your confirmed message "${req.message}" is ready. Start the FastAPI backend on ${API_BASE_URL} (Phase 6) to connect live AI answers and constrained ASL gloss generation.`;

    return {
      reply,
      aslPlan: {
        coverage: 'none',
        note: 'Avatar sign playback is in preview mode until Phase 7–8 GLB clips are loaded.',
        glosses: [],
      },
      source: 'local-fallback',
    };
  }
}

export function toHistoryPayload(messages: ChatMessage[]) {
  return messages.map((m) => ({ role: m.role, text: m.text }));
}
