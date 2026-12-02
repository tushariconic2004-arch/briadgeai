import { useState } from 'react';
import { Accessibility, Check, Copy, Volume2 } from 'lucide-react';
import type { AslPlan, ChatMessage, OutputMode } from '../types/signai';

interface MessageBubbleProps {
  message: ChatMessage;
  outputMode: OutputMode;
  largeText: boolean;
  highContrast: boolean;
  onSpeak: (text: string) => void;
  onSignOnAvatar?: (plan: AslPlan, text: string) => void;
}

export function MessageBubble({
  message,
  outputMode,
  largeText,
  highContrast,
  onSpeak,
  onSignOnAvatar,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';
  const hideAssistantText = !isUser && outputMode === 'sign';

  const sourceLabel =
    message.inputSource === 'sign'
      ? 'Signed'
      : message.inputSource === 'voice'
        ? 'Voice'
        : 'Text';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <article
      className={`max-w-[90%] rounded-2xl px-4 py-3 ${
        isUser
          ? 'self-end bg-blue-600 text-white'
          : highContrast
            ? 'self-start border border-slate-700 bg-slate-950 text-slate-100'
            : 'self-start bg-slate-100 text-slate-900'
      }`}
    >
      <div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-80">
        <span className="font-semibold">
          {isUser ? `You (${sourceLabel})` : 'SignAI Assistant'}
        </span>
        <span>{message.timestamp}</span>
      </div>

      <p className={`${largeText ? 'text-base' : 'text-sm'} whitespace-pre-wrap leading-relaxed`}>
        {hideAssistantText
          ? 'Sign-only mode active — switch to Combined or Text Only to read the English reply.'
          : message.text}
      </p>

      {!hideAssistantText && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSpeak(message.text)}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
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

          <button
            type="button"
            onClick={() => void handleCopy()}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
              isUser
                ? 'bg-blue-700 text-white hover:bg-blue-800'
                : highContrast
                  ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  : 'bg-white text-slate-700 hover:bg-slate-200'
            }`}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>

          {!isUser && message.aslPlan && message.aslPlan.glosses.length > 0 && onSignOnAvatar && (
            <button
              type="button"
              onClick={() => onSignOnAvatar(message.aslPlan!, message.text)}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                highContrast
                  ? 'bg-indigo-700 text-white hover:bg-indigo-600'
                  : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              <Accessibility className="h-3 w-3" />
              Sign on Kai
            </button>
          )}
        </div>
      )}
    </article>
  );
}
