import { Check, Delete, Eraser, Send, Space, Volume2 } from 'lucide-react';
import {
  CONFIDENCE_THRESHOLD,
  SUPPORTED_STARTER_WORDS,
  SUPPORTED_STATIC_LETTERS,
  type RecognitionPrediction,
} from '../services/recognition';
import type { SignMode } from '../types/signai';

interface RecognizedTextProps {
  draft: string;
  signMode: SignMode;
  livePrediction: RecognitionPrediction | null;
  onChange: (value: string) => void;
  onSend: () => void;
  onClear: () => void;
  onSpeak?: () => void;
  speechSupported: boolean;
  disabled?: boolean;
  highContrast: boolean;
}

export function RecognizedText({
  draft,
  signMode,
  livePrediction,
  onChange,
  onSend,
  onClear,
  onSpeak,
  speechSupported,
  disabled,
  highContrast,
}: RecognizedTextProps) {
  const hasText = draft.trim().length > 0;
  const isConfident =
    livePrediction !== null &&
    !livePrediction.isUncertain &&
    livePrediction.confidence >= CONFIDENCE_THRESHOLD;

  const supportedHint =
    signMode === 'letter'
      ? `Starter letters: ${SUPPORTED_STATIC_LETTERS.join(', ')} (hold ~0.55s to add; J/Z need temporal ML)`
      : `Starter words: ${SUPPORTED_STARTER_WORDS.join(', ')} (hold ~0.55s to add)`;

  return (
    <section
      aria-label="Recognised sign draft"
      className={`rounded-2xl border p-4 ${
        highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="recognized-draft" className="text-sm font-semibold">
          Recognised Text Draft (Review &amp; Edit)
        </label>

        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
            !livePrediction
              ? highContrast
                ? 'bg-slate-800 text-slate-300'
                : 'bg-slate-100 text-slate-600'
              : isConfident
                ? 'bg-emerald-600/15 text-emerald-600'
                : 'bg-amber-500/15 text-amber-600'
          }`}
        >
          {!livePrediction
            ? 'No hand detected'
            : isConfident
              ? `Detected: ${livePrediction.token} (${Math.round(livePrediction.confidence * 100)}%)`
              : 'Uncertain — hold steady'}
        </span>
      </div>

      <textarea
        id="recognized-draft"
        rows={3}
        value={draft}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Recognised signs append here after a steady hold. Edit any mistakes before sending…"
        className={`w-full rounded-xl border p-3 text-sm ${
          highContrast
            ? 'border-slate-600 bg-slate-950 text-white placeholder:text-slate-400'
            : 'border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400'
        }`}
      />

      <p className={`mt-1.5 text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
        {supportedHint}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChange(draft + ' ')}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
              highContrast
                ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Space className="h-3.5 w-3.5" aria-hidden="true" />
            Space
          </button>

          <button
            type="button"
            disabled={!draft.length}
            onClick={() => onChange(draft.slice(0, -1))}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${
              highContrast
                ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Delete className="h-3.5 w-3.5" aria-hidden="true" />
            Backspace
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={!hasText}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${
              highContrast
                ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>

          {speechSupported && onSpeak && (
            <button
              type="button"
              onClick={onSpeak}
              disabled={!hasText}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${
                highContrast
                  ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Read Aloud
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onSend}
          disabled={!hasText || disabled}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          Confirm &amp; Send
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
