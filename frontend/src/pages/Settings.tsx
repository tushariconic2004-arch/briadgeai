import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { fetchAiConfig, saveOpenAiKey } from '../services/aiService';
import { VOICE_PRESETS } from '../services/speechService';
import type { AccessibilitySettings, AiConfigStatus, OutputMode, VoicePreset } from '../types/signai';

interface SettingsProps {
  settings: AccessibilitySettings;
  onUpdate: (patch: Partial<AccessibilitySettings>) => void;
  onReset: () => void;
}

export function Settings({ settings, onUpdate, onReset }: SettingsProps) {
  const [aiStatus, setAiStatus] = useState<AiConfigStatus | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('gpt-4.1-mini');
  const [baseUrl, setBaseUrl] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [keyMessage, setKeyMessage] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  useEffect(() => {
    void fetchAiConfig()
      .then((cfg) => {
        setAiStatus(cfg);
        setModel(cfg.model);
      })
      .catch(() => {});
  }, []);

  const handleSaveApiKey = async (e: FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim()) return;
    setSavingKey(true);
    setKeyMessage(null);
    setKeyError(null);
    try {
      const updated = await saveOpenAiKey(apiKey, model, baseUrl, true);
      setAiStatus(updated);
      setApiKey('');
      setKeyMessage(updated.detail || 'OpenAI API key verified and saved to backend/.env.');
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Unable to save or verify key.');
    } finally {
      setSavingKey(false);
    }
  };

  const cardClass = `rounded-2xl border p-5 ${
    settings.highContrast ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white shadow-sm'
  }`;

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-bold">Accessibility, Voice &amp; AI Settings</h1>
        <p className={`mt-1 text-sm ${settings.highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
          Display preferences are saved locally in your browser; your OpenAI API key is stored only on the backend in <code>backend/.env</code>.
        </p>
      </header>

      <section aria-label="OpenAI API configuration" className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <KeyRound className="h-4 w-4 text-blue-600" />
            OpenAI API Key &amp; Model Configuration
          </h2>
          {aiStatus && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                aiStatus.configured
                  ? 'bg-emerald-600/15 text-emerald-600'
                  : 'bg-amber-500/20 text-amber-700'
              }`}
            >
              {aiStatus.configured ? `Connected (${aiStatus.model})` : 'Not Configured'}
            </span>
          )}
        </div>

        <form onSubmit={(e) => void handleSaveApiKey(e)} className="mt-4 space-y-3 text-sm">
          <div>
            <label htmlFor="settings-openai-key" className="block text-xs font-medium">
              OpenAI API Key
            </label>
            <input
              id="settings-openai-key"
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-..."
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm ${
                settings.highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
              }`}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="settings-openai-model" className="block text-xs font-medium">
                Model
              </label>
              <input
                id="settings-openai-model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="gpt-4.1-mini"
                className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm ${
                  settings.highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
                }`}
              />
            </div>

            <div>
              <label htmlFor="settings-openai-base" className="block text-xs font-medium">
                Custom Base URL (optional)
              </label>
              <input
                id="settings-openai-base"
                type="text"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="Leave blank for official OpenAI"
                className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm ${
                  settings.highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
                }`}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingKey || !apiKey.trim()}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {savingKey ? 'Verifying with OpenAI…' : 'Verify & Save Key to Backend'}
          </button>

          {keyMessage && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {keyMessage}
            </p>
          )}
          {keyError && <p className="text-xs font-medium text-rose-600">{keyError}</p>}
        </form>
      </section>

      <section className={cardClass}>
        <h2 className="text-base font-semibold">Output &amp; Comprehension</h2>

        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="output-mode-select" className="block text-sm font-medium">
              Default Response Mode
            </label>
            <select
              id="output-mode-select"
              value={settings.outputMode}
              onChange={(e) => onUpdate({ outputMode: e.target.value as OutputMode })}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm ${
                settings.highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
              }`}
            >
              <option value="combined">Combined (English Text + ASL Avatar)</option>
              <option value="text">Text Only</option>
              <option value="sign">Sign Only</option>
            </select>
          </div>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.plainEnglish}
              onChange={(e) => onUpdate({ plainEnglish: e.target.checked })}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="block text-sm font-medium">Plain English Assistant Replies</span>
              <span className={`block text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                Ask the AI to use concise, clear phrasing that is easier to read and translate to ASL.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.autoSpeakResponses}
              onChange={(e) => onUpdate({ autoSpeakResponses: e.target.checked })}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="block text-sm font-medium">Auto-Speak AI Assistant Replies</span>
              <span className={`block text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                Automatically speaks completed SignAI Assistant replies aloud using OpenAI TTS (with browser fallback).
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.autoSpeakConfirmed}
              onChange={(e) => onUpdate({ autoSpeakConfirmed: e.target.checked })}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="block text-sm font-medium">Speak Recognized Signs &amp; Words Aloud Automatically</span>
              <span className={`block text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                When the camera recognizes a complete sign (e.g. HELLO) or word, speaks it aloud and animates the avatar&apos;s mouth.
              </span>
            </span>
          </label>
        </div>
      </section>

      <section aria-label="Voice presets and tuning" className={cardClass}>
        <h2 className="text-base font-semibold">Voice Presets &amp; Speech Generation</h2>
        <p className={`mt-1 text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
          Uses the Web Speech API by default (or optional Cloud TTS). Available voices and max volume depend on your OS and browser.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {(['calm', 'normal', 'loud'] as const).map((preset) => {
            const cfg = VOICE_PRESETS[preset];
            const active = settings.voicePreset === preset;
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onUpdate({
                    voicePreset: preset as VoicePreset,
                    speechVolume: cfg.volume,
                    speechRate: cfg.rate,
                    speechPitch: cfg.pitch,
                  })
                }
                className={`rounded-xl border px-3 py-2 text-left text-xs ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : settings.highContrast
                      ? 'border-slate-700 bg-slate-950 text-slate-200'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
                }`}
              >
                <span className="block font-semibold">{cfg.label}</span>
                <span className="opacity-80">
                  {cfg.volume}% vol · {cfg.rate}x speed
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="flex justify-between font-medium">
              <span>Volume</span>
              <span>{settings.speechVolume}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={settings.speechVolume}
              onChange={(e) => onUpdate({ voicePreset: 'custom', speechVolume: Number(e.target.value) })}
              className="accent-blue-600"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between font-medium">
              <span>Speaking Speed</span>
              <span>{settings.speechRate.toFixed(2)}x</span>
            </span>
            <input
              type="range"
              min={0.6}
              max={1.5}
              step={0.05}
              value={settings.speechRate}
              onChange={(e) => onUpdate({ voicePreset: 'custom', speechRate: Number(e.target.value) })}
              className="accent-blue-600"
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="flex justify-between font-medium">
              <span>Pitch</span>
              <span>{settings.speechPitch.toFixed(2)}</span>
            </span>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.03}
              value={settings.speechPitch}
              onChange={(e) => onUpdate({ voicePreset: 'custom', speechPitch: Number(e.target.value) })}
              className="accent-blue-600"
            />
          </label>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-base font-semibold">Visual Contrast &amp; Text Size</h2>

        <div className="mt-4 space-y-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={(e) => onUpdate({ highContrast: e.target.checked })}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="block text-sm font-medium">High Contrast Dark Theme</span>
              <span className={`block text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                Increases visual contrast for text, panels, and focus outlines.
              </span>
            </span>
          </label>

          <div>
            <span className="block text-sm font-medium">Message Text Size</span>
            <div className="mt-2 flex gap-2">
              {(['normal', 'large'] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={settings.textScale === size}
                  onClick={() => onUpdate({ textScale: size })}
                  className={`rounded-xl border px-4 py-2 text-sm font-medium capitalize ${
                    settings.textScale === size
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : settings.highContrast
                        ? 'border-slate-600 text-slate-200'
                        : 'border-slate-300 text-slate-700'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Privacy and camera permissions" className={cardClass}>
        <h2 className="text-base font-semibold">Privacy &amp; Camera Data Notice</h2>
        <ul className={`mt-3 list-disc space-y-1.5 pl-5 text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
          <li>Camera access starts only when you click <strong>Start Camera</strong> and stops immediately when you click <strong>Stop Camera</strong>.</li>
          <li>Webcam video frames and MediaPipe hand landmarks are processed locally in your browser and are never recorded or uploaded by default.</li>
          <li>Confirmed text messages sent to the AI assistant are transmitted over HTTPS/HTTP to your configured backend without raw video.</li>
          <li>Preferences are stored locally in your browser&apos;s <code>localStorage</code> and conversation transcripts can be deleted anytime.</li>
        </ul>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onReset}
          className={`rounded-xl border px-4 py-2 text-sm font-medium ${
            settings.highContrast
              ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
              : 'border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Reset to Defaults
        </button>
      </div>
    </main>
  );
}
