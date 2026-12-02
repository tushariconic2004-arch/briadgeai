import { Trash2, Volume2 } from 'lucide-react';
import type { ChatMessage, OutputMode } from '../types/signai';

interface ChatWindowProps {
  messages: ChatMessage[];
  isLoading: boolean;
  outputMode: OutputMode;
  onClearHistory: () => void;
  onSpeakMessage?: (text: string) => void;
  speechSupported: boolean;
  highContrast: boolean;
  largeText: boolean;
}

export function ChatWindow({
  messages,
  isLoading,
  outputMode,
  onClearHistory,
  onSpeakMessage,
  speechSupported,
  highContrast,
  largeText,
}: ChatWindowProps) {
  return (
    <section
      aria-label="Conversation history"
      className={`flex flex-col rounded-2xl border p-4 ${
        highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Conversation</h2>
          <p className={`text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
            Output mode: {outputMode === 'combined' ? 'Text + Sign' : outputMode === 'text' ? 'Text Only' : 'Sign Only'}
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
              highContrast ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear Session
          </button>
        )}
      </div>

      <div
        role="log"
        aria-live="polite"
        className="flex max-h-96 min-h-60 flex-col gap-3 overflow-y-auto pr-1"
      >
        {messages.length === 0 ? (
          <div
            className={`flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center ${
              highContrast ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-500'
            }`}
          >
            <p className="text-sm font-medium">No messages yet</p>
            <p className="mt-1 max-w-sm text-xs">
              Type a question below or use the webcam draft editor to start a conversation.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const hideAssistantText = !isUser && outputMode === 'sign';

            return (
              <article
                key={msg.id}
                className={`max-w-[88%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? 'self-end bg-blue-600 text-white'
                    : highContrast
                      ? 'self-start border border-slate-700 bg-slate-950 text-slate-100'
                      : 'self-start bg-slate-100 text-slate-900'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-3 text-xs opacity-80">
                  <span>{isUser ? (msg.inputSource === 'sign' ? 'You (Signed)' : msg.inputSource === 'voice' ? 'You (Voice)' : 'You (Typed)') : 'SignAI'}</span>
                  <span>{msg.timestamp}</span>
                </div>

                <p className={`${largeText ? 'text-base' : 'text-sm'} leading-relaxed`}>
                  {hideAssistantText
                    ? 'Sign-only mode active — switch to Combined or Text Only to read the English reply.'
                    : msg.text}
                </p>

                {!hideAssistantText && speechSupported && onSpeakMessage && (
                  <button
                    type="button"
                    onClick={() => onSpeakMessage(msg.text)}
                    className={`mt-2 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                      isUser
                        ? 'bg-blue-700 text-white hover:bg-blue-800'
                        : highContrast
                          ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                          : 'bg-white text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                    Speak
                  </button>
                )}
              </article>
            );
          })
        )}

        {isLoading && (
          <div
            role="status"
            className={`self-start rounded-xl px-4 py-2 text-sm ${
              highContrast ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-600'
            }`}
          >
            SignAI is preparing an answer…
          </div>
        )}
      </div>
    </section>
  );
}
