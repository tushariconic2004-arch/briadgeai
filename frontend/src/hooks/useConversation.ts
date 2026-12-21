import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createConversation,
  deleteConversation,
  fetchAiConfig,
  getConversation,
  listConversations,
  saveOpenAiKey,
  stopAiGeneration,
  streamAiTurn,
  type BackendMessageRecord,
} from '../services/aiService';
import { generateBrowserStandaloneReply } from '../services/localBrowserAssistant';
import type {
  AiConfigStatus,
  AiEnginePreference,
  AslPlan,
  ChatMessage,
  ConversationSummary,
  InputMethod,
} from '../types/signai';

function formatRecord(rec: BackendMessageRecord): ChatMessage {
  const date = new Date(rec.created_at);
  const timestamp = Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return {
    id: rec.id,
    role: rec.role,
    text: rec.content,
    inputSource: rec.input_method,
    responseLanguage: rec.response_language,
    timestamp,
    aslPlan: rec.asl_plan ?? undefined,
  };
}

export function useConversation() {
  const [aiConfig, setAiConfig] = useState<AiConfigStatus | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingText, setStreamingText] = useState<string>('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState(true);
  const [aiEngine, setAiEngine] = useState<AiEnginePreference>('auto');
  const [lastUsedModel, setLastUsedModel] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef<string | null>(null);

  const refreshConversations = useCallback(async () => {
    try {
      const list = await listConversations();
      setConversations(list);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    void fetchAiConfig()
      .then((cfg) => {
        setAiConfig(cfg);
        setBackendOnline(true);
      })
      .catch(() => setBackendOnline(false));
    void refreshConversations();
  }, [refreshConversations]);

  const selectConversation = useCallback(async (conversationId: string) => {
    setError(null);
    try {
      const conv = await getConversation(conversationId);
      setActiveConversationId(conv.id);
      setMessages(conv.messages.map(formatRecord));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open conversation.');
    }
  }, []);

  const newChat = useCallback(async (responseLanguage = 'English') => {
    setError(null);
    try {
      const conv = await createConversation('New Conversation', responseLanguage);
      setActiveConversationId(conv.id);
      setMessages([]);
      await refreshConversations();
    } catch {
      setActiveConversationId(null);
      setMessages([]);
    }
  }, [refreshConversations]);

  const removeConversation = useCallback(
    async (conversationId: string) => {
      try {
        await deleteConversation(conversationId);
        if (activeConversationId === conversationId) {
          setActiveConversationId(null);
          setMessages([]);
        }
        await refreshConversations();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to delete conversation.');
      }
    },
    [activeConversationId, refreshConversations],
  );

  const clearCurrentChat = useCallback(async () => {
    if (activeConversationId) {
      await removeConversation(activeConversationId);
    } else {
      setMessages([]);
    }
  }, [activeConversationId, removeConversation]);

  const stopGenerating = useCallback(async () => {
    if (activeRequestIdRef.current || activeConversationId) {
      await stopAiGeneration({
        requestId: activeRequestIdRef.current ?? undefined,
        conversationId: activeConversationId ?? undefined,
      });
    }
    abortRef.current?.abort();
  }, [activeConversationId]);

  const sendMessage = useCallback(
    async (params: {
      message: string;
      inputMethod: InputMethod;
      responseLanguage: string;
      plainEnglish: boolean;
      recognizedTokens?: string[];
      confidence?: number;
      onAssistantDone?: (reply: string, aslPlan?: AslPlan) => void;
    }) => {
      const trimmed = params.message.trim();
      if (!trimmed || isStreaming) return;

      setError(null);
      setIsStreaming(true);
      setStreamingText('');

      const requestId = `req_${Date.now()}`;
      activeRequestIdRef.current = requestId;
      const controller = new AbortController();
      abortRef.current = controller;

      const optimisticUser: ChatMessage = {
        id: `temp-user-${Date.now()}`,
        role: 'user',
        text: trimmed,
        inputSource: params.inputMethod,
        responseLanguage: params.responseLanguage,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, optimisticUser]);

      const runBrowserFallback = async () => {
        const { reply, aslPlan } = await generateBrowserStandaloneReply({
          message: trimmed,
          history: messages,
          responseLanguage: params.responseLanguage,
          plainEnglish: params.plainEnglish,
        });
        const assistantMsg: ChatMessage = {
          id: `browser-assistant-${Date.now()}`,
          role: 'assistant',
          text: reply,
          inputSource: params.inputMethod,
          responseLanguage: params.responseLanguage,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          aslPlan,
        };
        setBackendOnline(false);
        setLastUsedModel('signai-mini-browser');
        setStreamingText('');
        setMessages((prev) => [...prev, assistantMsg]);
        params.onAssistantDone?.(reply, aslPlan);
      };

      if (!backendOnline) {
        try {
          await runBrowserFallback();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to generate standalone reply.');
          setStreamingText('');
        } finally {
          setIsStreaming(false);
          activeRequestIdRef.current = null;
          abortRef.current = null;
        }
        return;
      }

      const requestedModel =
        aiEngine === 'local'
          ? aiConfig?.local_model || 'signai-mini-local'
          : aiEngine === 'auto'
            ? 'auto'
            : aiConfig?.model;

      try {
        await streamAiTurn(
          {
            message: trimmed,
            inputMethod: params.inputMethod,
            conversationId: activeConversationId,
            responseLanguage: params.responseLanguage,
            plainEnglish: params.plainEnglish,
            model: requestedModel,
            recognizedTokens: params.recognizedTokens,
            confidence: params.confidence,
            requestId,
            signal: controller.signal,
          },
          {
            onMeta: (meta) => {
              setActiveConversationId(meta.conversation_id);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === optimisticUser.id ? formatRecord(meta.user_message) : m,
                ),
              );
            },
            onDelta: (delta) => {
              setStreamingText((prev) => prev + delta);
            },
            onDone: (done) => {
              setStreamingText('');
              setLastUsedModel(done.model);
              setMessages((prev) => [...prev, formatRecord(done.assistant_message)]);
              void refreshConversations();
              params.onAssistantDone?.(done.reply, done.asl_plan);
            },
            onStopped: (stopped) => {
              setStreamingText('');
              setMessages((prev) => [...prev, formatRecord(stopped.assistant_message)]);
              void refreshConversations();
            },
          },
        );
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          const msg = err instanceof Error ? err.message : '';
          const isUnreachable =
            err instanceof TypeError ||
            /failed to fetch|networkerror|load failed|unable to reach|404|502|503|econnrefused/i.test(
              msg,
            );
          if (isUnreachable) {
            await runBrowserFallback();
          } else {
            setError(msg || 'Unable to reach SignAI Assistant.');
          }
        }
        setStreamingText('');
      } finally {
        setIsStreaming(false);
        activeRequestIdRef.current = null;
        abortRef.current = null;
      }
    },
    [
      activeConversationId,
      aiConfig?.local_model,
      aiConfig?.model,
      aiEngine,
      backendOnline,
      isStreaming,
      messages,
      refreshConversations,
    ],
  );

  const configureOpenAiKey = useCallback(
    async (apiKey: string, model?: string, baseUrl?: string) => {
      const updated = await saveOpenAiKey(apiKey, model, baseUrl, true);
      setAiConfig(updated);
      setError(null);
      return updated;
    },
    [],
  );

  return {
    aiConfig,
    backendOnline,
    aiEngine,
    setAiEngine,
    lastUsedModel,
    conversations,
    activeConversationId,
    messages,
    streamingText,
    isStreaming,
    error,
    setError,
    configureOpenAiKey,
    selectConversation,
    newChat,
    removeConversation,
    clearCurrentChat,
    sendMessage,
    stopGenerating,
  };
}
