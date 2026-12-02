import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Camera,
  Keyboard,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Send,
  Square,
  Trash2,
} from 'lucide-react';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { speechController, speechOptionsFromSettings } from '../services/speechService';
import type {
  AccessibilitySettings,
  AiConfigStatus,
  AiEnginePreference,
  AslPlan,
  ChatMessage,
  CommunicationMode,
  ConversationSummary,
  OutputMode,
} from '../types/signai';
import { AIStatus } from './AIStatus';
import { MessageBubble } from './MessageBubble';
import { VoiceControls } from './VoiceControls';

interface ChatInterfaceProps {
  aiConfig: AiConfigStatus | null;
  backendOnline: boolean;
  aiEngine: AiEnginePreference;
  onChangeEngine: (engine: AiEnginePreference) => void;
  lastUsedModel: string | null;
  onConfigureKey: (
    apiKey: string,
    model?: string,
    baseUrl?: string,
  ) => Promise<AiConfigStatus & { verified?: boolean; detail?: string }>;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  messages: ChatMessage[];
  streamingText: string;
  isStreaming: boolean;
  error: string | null;
  activeCommMode: CommunicationMode;
  onChangeCommMode: (mode: CommunicationMode) => void;
  settings: AccessibilitySettings;
  onUpdateSettings: (patch: Partial<AccessibilitySettings>) => void;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onClearChat: () => void;
  onDeleteConversation: (id: string) => void;
  onSendText: (text: string) => void;
  onSendVoice: (transcript: string) => void;
  onStopGenerating: () => void;
  onSignOnAvatar: (plan: AslPlan, text: string) => void;
}

export function ChatInterface({
  aiConfig,
  backendOnline,
  aiEngine,
  onChangeEngine,
  lastUsedModel,
  onConfigureKey,
  conversations,
  activeConversationId,
  messages,
  streamingText,
  isStreaming,
  error,
  activeCommMode,
  onChangeCommMode,
  settings,
  onUpdateSettings,
  onSelectConversation,
  onNewChat,
  onClearChat,
  onDeleteConversation,
  onSendText,
  onSendVoice,
  onStopGenerating,
  onSignOnAvatar,
}: ChatInterfaceProps) {
  const [textInput, setTextInput] = useState('');
  const [showSidebar, setShowSidebar] = useState(false);
  const logRef = useRef<HTMLDivElement | null>(null);

  const {
    micStatus,
    transcript,
    setTranscript,
    micError,
    elapsedSec,
    startRecording,
    stopRecording,
  } = useVoiceInput(settings.responseLanguage);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [messages, streamingText]);

  const handleTextSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed || isStreaming) return;
    setTextInput('');
    onSendText(trimmed);
  };

  const handleVoiceSend = () => {
    const trimmed = transcript.trim();
    if (!trimmed || isStreaming) return;
    setTranscript('');
    onSendVoice(trimmed);
  };

  const cardClass = `rounded-2xl border p-4 ${
    settings.highContrast
      ? 'border-slate-700 bg-slate-900 text-white'
      : 'border-slate-200 bg-white shadow-sm'
  }`;

  const outputModes: Array<{ id: OutputMode; label: string }> = [
    { id: 'combined', label: 'Text + Sign' },
    { id: 'text', label: 'Text Only' },
    { id: 'sign', label: 'Sign Only' },
  ];

  const commModes: Array<{ id: CommunicationMode; label: string; icon: typeof Camera }> = [
    { id: 'sign', label: 'Sign Mode', icon: Camera },
    { id: 'voice', label: 'Voice Mode', icon: Mic },
    { id: 'text', label: 'Text Mode', icon: Keyboard },
  ];

  return (
    <section aria-label="SignAI ChatGPT-style Assistant" className={`space-y-3 ${cardClass}`}>
      <AIStatus
        aiConfig={aiConfig}
        backendOnline={backendOnline}
        aiEngine={aiEngine}
        onChangeEngine={onChangeEngine}
        lastUsedModel={lastUsedModel}
        onConfigureKey={onConfigureKey}
        onNewChat={onNewChat}
        onClearChat={onClearChat}
        hasMessages={messages.length > 0}
        highContrast={settings.highContrast}
      />

      {/* Mode Switcher + Output Modes + History Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Communication input mode"
          className={`inline-flex rounded-xl border p-1 ${
            settings.highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
          }`}
        >
          {commModes.map(({ id, label, icon: Icon }) => {
            const active = activeCommMode === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeCommMode(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-600 text-white'
                    : settings.highContrast
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-700 hover:bg-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            role="group"
            aria-label="Response display mode"
            className={`inline-flex rounded-xl border p-0.5 ${
              settings.highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
            }`}
          >
            {outputModes.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.outputMode === opt.id}
                onClick={() => onUpdateSettings({ outputMode: opt.id })}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                  settings.outputMode === opt.id
                    ? 'bg-blue-600 text-white'
                    : settings.highContrast
                      ? 'text-slate-300'
                      : 'text-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSidebar((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
              settings.highContrast
                ? 'border-slate-600 text-slate-200'
                : 'border-slate-300 text-slate-700'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            History ({conversations.length})
          </button>
        </div>
      </div>

      {/* Persistent Voice & Language Controls */}
      <VoiceControls
        settings={settings}
        cloudVoices={aiConfig?.voices ?? []}
        languages={aiConfig?.languages ?? []}
        onUpdateSettings={onUpdateSettings}
        highContrast={settings.highContrast}
      />

      {/* Collapsible Conversation History Drawer */}
      {showSidebar && (
        <div
          className={`max-h-44 overflow-y-auto rounded-xl border p-2.5 ${
            settings.highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <p className="mb-1.5 text-xs font-semibold">Saved Conversations</p>
          {conversations.length === 0 ? (
            <p className="text-xs opacity-70">No saved conversations yet.</p>
          ) : (
            <ul className="space-y-1">
              {conversations.map((conv) => {
                const active = conv.id === activeConversationId;
                return (
                  <li key={conv.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        setShowSidebar(false);
                      }}
                      className={`flex-1 truncate rounded-lg px-2.5 py-1.5 text-left text-xs font-medium ${
                        active
                          ? 'bg-blue-600 text-white'
                          : settings.highContrast
                            ? 'hover:bg-slate-800'
                            : 'hover:bg-white'
                      }`}
                    >
                      {conv.title} ({conv.message_count ?? 0})
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete conversation ${conv.title}`}
                      onClick={() => onDeleteConversation(conv.id)}
                      className="rounded-md p-1 text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600">
          {error}
        </div>
      )}

      {/* Message Stream */}
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        className="flex max-h-96 min-h-60 flex-col gap-3 overflow-y-auto pr-1"
      >
        {messages.length === 0 && !streamingText ? (
          <div
            className={`flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center ${
              settings.highContrast ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-500'
            }`}
          >
            <p className="text-sm font-semibold">Ask SignAI Assistant anything</p>
            <p className="mt-1 max-w-md text-xs">
              Sign to the camera, speak into your microphone, or type below. All three modes share this conversation memory.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              outputMode={settings.outputMode}
              largeText={settings.textScale === 'large'}
              highContrast={settings.highContrast}
              onSpeak={(text) =>
                void speechController.speak(text, speechOptionsFromSettings(settings))
              }
              onSignOnAvatar={onSignOnAvatar}
            />
          ))
        )}

        {streamingText && (
          <article
            className={`max-w-[90%] self-start rounded-2xl px-4 py-3 ${
              settings.highContrast
                ? 'border border-slate-700 bg-slate-950 text-slate-100'
                : 'bg-slate-100 text-slate-900'
            }`}
          >
            <div className="mb-1 text-[11px] font-semibold opacity-75">
              SignAI Assistant · Typing…
            </div>
            <p className={`${settings.textScale === 'large' ? 'text-base' : 'text-sm'} whitespace-pre-wrap leading-relaxed`}>
              {streamingText}
            </p>
          </article>
        )}

        {isStreaming && !streamingText && (
          <div className="inline-flex items-center gap-2 self-start rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-600">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            SignAI Assistant is thinking…
          </div>
        )}
      </div>

      {/* Mode-Specific Composer */}
      {activeCommMode === 'voice' && (
        <div
          className={`space-y-2 rounded-xl border p-3 ${
            settings.highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {micStatus === 'recording' ? (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <MicOff className="h-4 w-4" />
                  Stop Recording ({elapsedSec}s)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={micStatus === 'transcribing'}
                  onClick={() => void startRecording()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Mic className="h-4 w-4" />
                  {micStatus === 'transcribing' ? 'Transcribing Audio…' : 'Start Voice Recording'}
                </button>
              )}

              {micStatus === 'recording' && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-500">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                  Listening…
                </span>
              )}
            </div>

            {isStreaming && (
              <button
                type="button"
                onClick={onStopGenerating}
                className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Square className="h-3.5 w-3.5" />
                Stop Generating
              </button>
            )}
          </div>

          {micError && <p className="text-xs font-medium text-rose-500">{micError}</p>}

          <div className="flex gap-2">
            <input
              type="text"
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Voice transcript appears here so you can edit before sending…"
              className={`flex-1 rounded-xl border px-3 py-2 text-sm ${
                settings.highContrast
                  ? 'border-slate-600 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            />
            <button
              type="button"
              disabled={!transcript.trim() || isStreaming}
              onClick={handleVoiceSend}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send Voice
            </button>
          </div>
        </div>
      )}

      {/* Always-available Text Input (and Stop Generating control) */}
      <form onSubmit={handleTextSubmit} className="flex items-center gap-2">
        <label htmlFor="ai-text-composer" className="sr-only">
          Type a message to SignAI Assistant
        </label>
        <input
          id="ai-text-composer"
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          disabled={isStreaming}
          placeholder={
            activeCommMode === 'sign'
              ? 'Or type a message anytime alongside your camera…'
              : 'Ask SignAI Assistant anything…'
          }
          className={`flex-1 rounded-xl border px-4 py-2.5 text-sm ${
            settings.highContrast
              ? 'border-slate-600 bg-slate-950 text-white placeholder:text-slate-400'
              : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
          }`}
        />

        {isStreaming ? (
          <button
            type="button"
            onClick={onStopGenerating}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
          >
            <Square className="h-4 w-4" />
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!textInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        )}
      </form>
    </section>
  );
}
