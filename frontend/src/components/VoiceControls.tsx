import { useEffect, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  listAvailableBrowserVoices,
  speechController,
  speechOptionsFromSettings,
  VOICE_PRESETS,
  type BrowserVoiceOption,
} from '../services/speechService';
import type { AccessibilitySettings, TtsEngine, VoicePreset } from '../types/signai';

interface VoiceControlsProps {
  settings: AccessibilitySettings;
  cloudVoices: string[];
  languages: string[];
  onUpdateSettings: (patch: Partial<AccessibilitySettings>) => void;
  highContrast: boolean;
}

export function VoiceControls({
  settings,
  cloudVoices,
  languages,
  onUpdateSettings,
  highContrast,
}: VoiceControlsProps) {
  const [snap, setSnap] = useState(speechController.getSnapshot());
  const [browserVoices, setBrowserVoices] = useState<BrowserVoiceOption[]>(() =>
    listAvailableBrowserVoices(settings.responseLanguage),
  );
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    const unsubSnap = speechController.subscribe(() => {
      setSnap(speechController.getSnapshot());
    });
    const refreshVoices = () => {
      setBrowserVoices(listAvailableBrowserVoices(settings.responseLanguage));
    };
    refreshVoices();
    const unsubVoices = speechController.subscribeVoices(refreshVoices);
    return () => {
      unsubSnap();
      unsubVoices();
    };
  }, [settings.responseLanguage]);

  const applyPreset = (preset: Exclude<VoicePreset, 'custom'>) => {
    const cfg = VOICE_PRESETS[preset];
    onUpdateSettings({
      voicePreset: preset,
      speechVolume: cfg.volume,
      speechRate: cfg.rate,
      speechPitch: cfg.pitch,
    });
  };

  const buildSpeechOptions = () => speechOptionsFromSettings(settings);

  const handleTestVoice = () => {
    const sampleText =
      settings.responseLanguage === 'Hindi'
        ? 'नमस्ते! SignAI में आपका स्वागत है। मैं आपकी सहायता के लिए तैयार हूँ।'
        : 'Hello! Welcome to SignAI. I am ready to help you communicate clearly.';
    void speechController.speak(sampleText, buildSpeechOptions());
  };

  const selectClass = `rounded-lg border px-2 py-1 text-xs ${
    highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white text-slate-900'
  }`;

  const autoSpeechActive = settings.autoSpeakResponses || settings.autoSpeakConfirmed;

  return (
    <div
      className={`space-y-2.5 rounded-xl border px-3 py-2.5 text-xs ${
        highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
      }`}
    >
      {/* Top Row: Auto-Speak toggle, Presets (Calm / Normal / Loud), Playback */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={autoSpeechActive}
            onClick={() => {
              const next = !autoSpeechActive;
              onUpdateSettings({
                autoSpeakResponses: next,
                autoSpeakConfirmed: next,
              });
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
              autoSpeechActive
                ? 'bg-emerald-600 text-white'
                : highContrast
                  ? 'bg-slate-800 text-slate-300'
                  : 'border border-slate-300 bg-white text-slate-700'
            }`}
          >
            {autoSpeechActive ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Auto Voice: {autoSpeechActive ? 'ON' : 'OFF'}
          </button>

          <div
            role="group"
            aria-label="Voice tone presets"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300/60 bg-white/60 p-0.5 dark:bg-slate-900/40"
          >
            {(['calm', 'normal', 'loud'] as const).map((preset) => {
              const active = settings.voicePreset === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  title={VOICE_PRESETS[preset].description}
                  aria-pressed={active}
                  onClick={() => applyPreset(preset)}
                  className={`rounded-md px-2 py-0.5 font-semibold capitalize transition ${
                    active
                      ? 'bg-blue-600 text-white'
                      : highContrast
                        ? 'text-slate-300 hover:bg-slate-800'
                        : 'text-slate-700 hover:bg-slate-200/70'
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium ${
              highContrast
                ? 'border-slate-700 bg-slate-900 text-slate-200'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Sliders className="h-3 w-3" aria-hidden="true" />
            {expanded ? 'Hide Voice Tuning' : 'Voice Tuning'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleTestVoice}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium ${
              highContrast
                ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Volume2 className="h-3 w-3" />
            Test Voice
          </button>

          {snap.state === 'playing' ? (
            <button
              type="button"
              onClick={() => speechController.pause()}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 font-semibold text-white"
            >
              <Pause className="h-3 w-3" />
              Pause
            </button>
          ) : snap.state === 'paused' ? (
            <button
              type="button"
              onClick={() => speechController.resume()}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 font-semibold text-white"
            >
              <Play className="h-3 w-3" />
              Resume
            </button>
          ) : null}

          {(snap.state === 'playing' || snap.state === 'paused' || snap.state === 'loading') && (
            <button
              type="button"
              onClick={() => speechController.stop()}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 font-semibold text-white"
            >
              <Square className="h-3 w-3" />
              Stop
            </button>
          )}

          <button
            type="button"
            disabled={!snap.hasLastSpoken}
            onClick={() => void speechController.replay(buildSpeechOptions())}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium disabled:opacity-40 ${
              highContrast ? 'border-slate-600 text-slate-200' : 'border-slate-300 bg-white text-slate-700'
            }`}
          >
            <RotateCcw className="h-3 w-3" />
            Replay
          </button>
        </div>
      </div>

      {expanded && (
        <div className="space-y-2 border-t border-slate-300/40 pt-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="font-medium">Language</span>
              <select
                value={settings.responseLanguage}
                onChange={(e) =>
                  onUpdateSettings({
                    responseLanguage: e.target.value,
                    browserVoiceURI: '',
                  })
                }
                className={selectClass}
              >
                {(languages.length ? languages : ['English', 'Hindi', 'Spanish', 'French']).map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-medium">
                Voice ({settings.ttsEngine === 'web-speech' ? 'Browser Natural' : 'Cloud TTS'})
              </span>
              {settings.ttsEngine === 'web-speech' ? (
                <select
                  value={settings.browserVoiceURI}
                  onChange={(e) => onUpdateSettings({ browserVoiceURI: e.target.value })}
                  className={selectClass}
                >
                  <option value="">Auto Best Natural ({settings.responseLanguage})</option>
                  {browserVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} [{v.lang}
                      {v.genderHint !== 'neutral' ? ` · ${v.genderHint}` : ''}]
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={settings.voiceName}
                  onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
                  className={selectClass}
                >
                  {(cloudVoices.length
                    ? cloudVoices
                    : ['alloy', 'coral', 'nova', 'sage', 'verse', 'echo']
                  ).map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              )}
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-medium">TTS Engine</span>
              <select
                value={settings.ttsEngine}
                onChange={(e) => onUpdateSettings({ ttsEngine: e.target.value as TtsEngine })}
                className={selectClass}
              >
                <option value="web-speech">Web Speech API (Default)</option>
                <option value="cloud-openai">Cloud TTS (OpenAI w/ Fallback)</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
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
                onChange={(e) =>
                  onUpdateSettings({
                    voicePreset: 'custom',
                    speechVolume: Number(e.target.value),
                  })
                }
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
                onChange={(e) =>
                  onUpdateSettings({
                    voicePreset: 'custom',
                    speechRate: Number(e.target.value),
                  })
                }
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
                onChange={(e) =>
                  onUpdateSettings({
                    voicePreset: 'custom',
                    speechPitch: Number(e.target.value),
                  })
                }
                className="accent-blue-600"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-80">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={settings.autoSpeakConfirmed}
                onChange={(e) => onUpdateSettings({ autoSpeakConfirmed: e.target.checked })}
                className="h-3.5 w-3.5 accent-emerald-600"
              />
              <span>Speak recognized signs &amp; words aloud automatically</span>
            </label>

            <span>
              Browser TTS voices &amp; max output volume depend on your OS/browser audio settings.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
