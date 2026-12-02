import type {
  AiConfigStatus,
  AslPlan,
  ConversationSummary,
  InputMethod,
} from '../types/signai';

const API_BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000';
const CLIENT_USER_KEY = 'signai.client_user_id.v1';

export function getClientUserId(): string {
  try {
    let existing = localStorage.getItem(CLIENT_USER_KEY);
    if (!existing) {
      existing = `user_${crypto.randomUUID?.() ?? Date.now()}`;
      localStorage.setItem(CLIENT_USER_KEY, existing);
    }
    return existing;
  } catch {
    return 'default_user';
  }
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'X-SignAI-User': getClientUserId(),
    ...extra,
  };
}

export interface BackendMessageRecord {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  input_method: InputMethod;
  response_language: string;
  asl_plan: AslPlan | null;
  created_at: string;
}

export async function fetchAiConfig(): Promise<AiConfigStatus> {
  const resp = await fetch(`${API_BASE_URL}/api/ai/config`);
  if (!resp.ok) throw new Error('Unable to load AI configuration.');
  return (await resp.json()) as AiConfigStatus;
}

export async function saveOpenAiKey(
  apiKey: string,
  model?: string,
  baseUrl?: string,
  verify = true,
): Promise<AiConfigStatus & { verified?: boolean; detail?: string }> {
  const resp = await fetch(`${API_BASE_URL}/api/ai/config/key`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey.trim(),
      model,
      base_url: baseUrl?.trim() || undefined,
      verify,
    }),
  });
  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(errBody?.detail || `Failed to save OpenAI API key (${resp.status}).`);
  }
  return (await resp.json()) as AiConfigStatus & { verified?: boolean; detail?: string };
}

export async function listConversations(): Promise<ConversationSummary[]> {
  const resp = await fetch(`${API_BASE_URL}/api/ai/conversations`, {
    headers: authHeaders(),
  });
  if (!resp.ok) throw new Error('Unable to load conversation history.');
  const data = (await resp.json()) as { conversations: ConversationSummary[] };
  return data.conversations;
}

export async function createConversation(
  title = 'New Conversation',
  responseLanguage = 'English',
): Promise<ConversationSummary> {
  const resp = await fetch(`${API_BASE_URL}/api/ai/conversation`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ title, response_language: responseLanguage }),
  });
  if (!resp.ok) throw new Error('Unable to create a new conversation.');
  return (await resp.json()) as ConversationSummary;
}

export async function getConversation(conversationId: string): Promise<{
  id: string;
  title: string;
  response_language: string;
  messages: BackendMessageRecord[];
}> {
  const resp = await fetch(`${API_BASE_URL}/api/ai/conversation/${conversationId}`, {
    headers: authHeaders(),
  });
  if (!resp.ok) throw new Error('Conversation not found.');
  return resp.json();
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const resp = await fetch(`${API_BASE_URL}/api/ai/conversation/${conversationId}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!resp.ok) throw new Error('Unable to delete conversation.');
}

export async function stopAiGeneration(params: {
  requestId?: string;
  conversationId?: string;
}): Promise<void> {
  await fetch(`${API_BASE_URL}/api/ai/stop`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      request_id: params.requestId,
      conversation_id: params.conversationId,
    }),
  }).catch(() => {});
}

export interface StreamTurnCallbacks {
  onMeta?: (data: {
    conversation_id: string;
    request_id: string;
    user_message: BackendMessageRecord;
  }) => void;
  onDelta?: (delta: string) => void;
  onDone?: (data: {
    conversation_id: string;
    assistant_message: BackendMessageRecord;
    reply: string;
    asl_plan: AslPlan;
    model: string;
  }) => void;
  onStopped?: (data: {
    conversation_id: string;
    assistant_message: BackendMessageRecord;
    reply: string;
  }) => void;
}

export async function streamAiTurn(
  params: {
    message: string;
    inputMethod: InputMethod;
    conversationId?: string | null;
    responseLanguage: string;
    plainEnglish: boolean;
    model?: string;
    recognizedTokens?: string[];
    confidence?: number;
    requestId: string;
    signal?: AbortSignal;
  },
  callbacks: StreamTurnCallbacks,
): Promise<void> {
  const endpoint =
    params.inputMethod === 'sign' ? `${API_BASE_URL}/api/ai/sign-message` : `${API_BASE_URL}/api/ai/chat`;

  const bodyPayload: Record<string, unknown> = {
    message: params.message,
    conversation_id: params.conversationId || null,
    response_language: params.responseLanguage,
    plain_english: params.plainEnglish,
    model: params.model || undefined,
    stream: true,
    request_id: params.requestId,
  };

  if (params.inputMethod === 'sign') {
    bodyPayload.recognized_tokens = params.recognizedTokens ?? [];
    if (params.confidence !== undefined) {
      bodyPayload.confidence = params.confidence;
    }
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(bodyPayload),
    signal: params.signal,
  });

  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(errBody?.detail || `Assistant request failed (${resp.status}).`);
  }

  if (!resp.body) {
    throw new Error('Streaming response body unavailable.');
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';

    for (const block of blocks) {
      const lines = block.split('\n');
      let eventName = 'message';
      let dataStr = '';
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }
      if (!dataStr) continue;

      const parsed = JSON.parse(dataStr);
      if (eventName === 'meta') callbacks.onMeta?.(parsed);
      else if (eventName === 'delta') callbacks.onDelta?.(parsed.delta ?? '');
      else if (eventName === 'done') callbacks.onDone?.(parsed);
      else if (eventName === 'stopped') callbacks.onStopped?.(parsed);
      else if (eventName === 'error') {
        throw new Error(parsed.message || 'OpenAI streaming error.');
      }
    }
  }
}

export async function transcribeVoiceAudio(
  audioBlob: Blob,
  responseLanguage: string,
): Promise<string> {
  const form = new FormData();
  form.append('audio', audioBlob, 'recording.webm');
  form.append('response_language', responseLanguage);
  form.append('transcribe_only', 'true');

  const resp = await fetch(`${API_BASE_URL}/api/ai/voice-message`, {
    method: 'POST',
    headers: authHeaders(),
    body: form,
  });

  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(errBody?.detail || `Voice transcription failed (${resp.status}).`);
  }

  const data = (await resp.json()) as { transcript: string };
  return data.transcript;
}

export async function synthesizeOpenAiSpeech(
  text: string,
  voice = 'alloy',
  speed = 1.0,
): Promise<Blob> {
  const resp = await fetch(`${API_BASE_URL}/api/ai/speech`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ text, voice, speed }),
  });

  if (!resp.ok) {
    const errBody = (await resp.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(errBody?.detail || `Speech synthesis failed (${resp.status}).`);
  }
  return resp.blob();
}
