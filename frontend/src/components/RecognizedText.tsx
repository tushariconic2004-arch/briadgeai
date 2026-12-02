import { useEffect, useState } from 'react';
import {
  Check,
  Delete,
  Eraser,
  RotateCcw,
  Send,
  Space,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  CONFIDENCE_THRESHOLD,
  SUPPORTED_NUMBERS,
  SUPPORTED_STARTER_WORDS,
  SUPPORTED_STATIC_LETTERS,
  type RecognitionPrediction,
} from '../services/recognition';
import {
  primeSpeechEngine,
  speechController,
  VOICE_PRESETS,
} from '../services/speechService';
import type { SignMode, VoicePreset } from '../types/signai';

interface RecognizedTextProps {
  draft: string;
  historyTokens: string[];
  signMode: SignMode;
  livePrediction: RecognitionPrediction | null;
  autoSpeakWords: boolean;
  onToggleAutoSpeakWords: () => void;
  voicePreset: VoicePreset;
  onVoicePresetChange: (preset: Exclude<VoicePreset, 'custom'>) => void;
  speechVolume: number;
  onSpeechVolumeChange: (volume: number) => void;
  speechRate: number;
  onSpeechRateChange: (rate: number) => void;
  onChange: (value: string) => void;
  onSend: () => void;
  onClear: () => void;
  onSpeak?: () => void;
  onRepeatSpeech?: () => void;
  speechSupported: boolean;
  disabled?: boolean;
  highContrast: boolean;
}

export function RecognizedText({
  draft,
  historyTokens,
  signMode,
  livePrediction,
  autoSpeakWords,
  onToggleAutoSpeakWords,
  voicePreset,
  onVoicePresetChange,
  speechVolume,
  onSpeechVolumeChange,
  speechRate,
  onSpeechRateChange,
  onChange,
  onSend,
  onClear,
  onSpeak,
  onRepeatSpeech,
  speechSupported,
  disabled,
  highContrast,
}: RecognizedTextProps) {
  const [speechSnap, setSpeechSnap] = useState(speechController.getSnapshot());

  useEffect(() => {
    return speechController.subscribe(() => {
      setSpeechSnap(speechController.getSnapshot());
    });
  }, []);

  const hasText = draft.trim().length > 0;
  const isConfident =
    livePrediction !== null &&
    !livePrediction.isUncertain &&
    livePrediction.confidence >= CONFIDENCE_THRESHOLD;

  const supportedHint =
    signMode === 'letter'
      ? `Letters (${SUPPORTED_STATIC_LETTERS.length}) & Numbers (${SUPPORTED_NUMBERS.length}) · Hold ~0.55s to append · Completed words speak aloud automatically`
      : signMode === 'word'
        ? `Dynamic Words (${SUPPORTED_STARTER_WORDS.length} target signs) · Speaks recognized words aloud immediately`
        : 'Auto Hybrid: speaks recognized words aloud as you sign & edit';

  return (
    <section
      aria-label="Recognised sign sentence builder"
      className={`rounded-2xl border p-4 ${
        highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="recognized-draft" className="text-sm font-semibold">
          Recognised Sentence (Review &amp; Edit)
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          {speechSupported && (
            <button
              type="button"
              aria-pressed={autoSpeakWords}
              onClick={() => {
                primeSpeechEngine();
                onToggleAutoSpeakWords();
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                autoSpeakWords
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : highContrast
                    ? 'bg-slate-800 text-slate-300'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {autoSpeakWords ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
              Speak as Recognized: {autoSpeakWords ? 'ON' : 'OFF'}
            </button>
          )}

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
                ? `${livePrediction.token} (${Math.round(livePrediction.confidence * 100)}%)`
                : 'Uncertain — hold steady'}
          </span>
        </div>
      </div>

      {speechSnap.state === 'playing' && speechSnap.lastText && (
        <div
          aria-live="polite"
          className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-emerald-600/15 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Volume2 className="h-3.5 w-3.5 shrink-0 animate-pulse" />
            <span className="truncate">Speaking: &ldquo;{speechSnap.lastText}&rdquo;</span>
          </span>
          <button
            type="button"
            onClick={() => speechController.stop()}
            className="inline-flex shrink-0 items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white"
          >
            <Square className="h-2.5 w-2.5" />
            Stop
          </button>
        </div>
      )}

      <textarea
        id="recognized-draft"
        rows={3}
        value={draft}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Confirmed signs build your sentence here and speak aloud as recognized. Edit, speak, or send to Kai…"
        className={`w-full rounded-xl border p-3 text-sm ${
          highContrast
            ? 'border-slate-600 bg-slate-950 text-white placeholder:text-slate-400'
            : 'border-slate-300 bg-slate-50 text-slate-900 placeholder:text-slate-400'
        }`}
      />

      <p className={`mt-1.5 text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
        {supportedHint}
      </p>

      {historyTokens.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <span className={`text-[11px] font-medium ${highContrast ? 'text-slate-400' : 'text-slate-500'}`}>
            History:
          </span>
          {historyTokens.slice(-8).map((tok, idx) => (
            <span
              key={`${tok}-${idx}`}
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                highContrast ? 'bg-slate-800 text-slate-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {tok}
            </span>
          ))}
        </div>
      )}

      {/* Voice Tone & Volume Bar directly on Recognised Sentence */}
      {speechSupported && (
        <div
          className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-xs ${
            highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">Voice:</span>
            {(['calm', 'normal', 'loud'] as const).map((preset) => (
              <button
                key={preset}
                type="button"
                title={VOICE_PRESETS[preset].description}
                aria-pressed={voicePreset === preset}
                onClick={() => {
                  primeSpeechEngine();
                  onVoicePresetChange(preset);
                }}
                className={`rounded-md px-2 py-0.5 font-semibold capitalize ${
                  voicePreset === preset
                    ? 'bg-blue-600 text-white'
                    : highContrast
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5">
              <span className="font-medium">Vol</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                aria-label="Recognized voice volume"
                value={speechVolume}
                onChange={(e) => onSpeechVolumeChange(Number(e.target.value))}
                className="w-16 accent-blue-600"
              />
              <span className="w-8 text-right">{speechVolume}%</span>
            </label>

            <label className="flex items-center gap-1">
              <span className="font-medium">Speed</span>
              <select
                value={speechRate}
                onChange={(e) => onSpeechRateChange(Number(e.target.value))}
                aria-label="Speech speed"
                className={`rounded-lg border px-1.5 py-0.5 text-xs ${
                  highContrast ? 'border-slate-600 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900'
                }`}
              >
                <option value={0.75}>0.75x</option>
                <option value={0.9}>0.9x</option>
                <option value={1}>1.0x</option>
                <option value={1.2}>1.2x</option>
                <option value={1.45}>1.45x</option>
              </select>
            </label>
          </div>
        </div>
      )}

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
            Clear Sentence
          </button>

          {speechSupported && onSpeak && (
            <>
              <button
                type="button"
                onClick={() => {
                  primeSpeechEngine();
                  onSpeak();
                }}
                disabled={!hasText}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${
                  highContrast
                    ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                Speak Sentence
              </button>

              {onRepeatSpeech && (
                <button
                  type="button"
                  onClick={() => {
                    primeSpeechEngine();
                    onRepeatSpeech();
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                    highContrast
                      ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Repeat
                </button>
              )}
            </>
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
