import type { AccessibilitySettings, TtsEngine, VoicePreset } from '../types/signai';
import { synthesizeOpenAiSpeech } from './aiService';

export type SpeechPlaybackState = 'idle' | 'loading' | 'playing' | 'paused';
export type SpeechEngineSource = 'web-speech' | 'cloud-openai';

export interface LipSyncSample {
  isSpeaking: boolean;
  openness: number; // 0..1 jaw/lip opening
  width: number; // -0.2..0.6 horizontal mouth spread
  syllablePulse: number; // 0..1 expressive head/chin cadence
}

export interface SpeechOptions {
  engine?: TtsEngine;
  preset?: VoicePreset;
  language?: string;
  browserVoiceURI?: string;
  cloudVoice?: string;
  volume?: number; // 0-100 percentage
  rate?: number; // 0.6-1.5
  pitch?: number; // 0.75-1.35
}

export interface BrowserVoiceOption {
  voiceURI: string;
  name: string;
  lang: string;
  genderHint: 'female' | 'male' | 'neutral';
  isNatural: boolean;
}

export const VOICE_PRESETS: Record<
  Exclude<VoicePreset, 'custom'>,
  { label: string; description: string; volume: number; rate: number; pitch: number }
> = {
  calm: {
    label: 'Calm Voice',
    description: 'Soft, friendly tone at relaxed conversational speed (default)',
    volume: 75,
    rate: 0.9,
    pitch: 1.0,
  },
  normal: {
    label: 'Normal Voice',
    description: 'Standard conversational volume and natural pace',
    volume: 85,
    rate: 1.0,
    pitch: 1.02,
  },
  loud: {
    label: 'Loud Voice',
    description: 'Higher clarity and volume without harshness',
    volume: 100,
    rate: 1.05,
    pitch: 1.06,
  },
};

const LANGUAGE_BCP47: Record<string, string> = {
  English: 'en-US',
  Hindi: 'hi-IN',
  Spanish: 'es-ES',
  French: 'fr-FR',
  Tamil: 'ta-IN',
  Telugu: 'te-IN',
  Bengali: 'bn-IN',
  Marathi: 'mr-IN',
};

const NATURAL_FRIENDLY_HINTS: Record<string, string> = {
  HELLO: 'Hello!',
  GOODBYE: 'Goodbye!',
  THANK_YOU: 'Thank you!',
  PLEASE: 'Please',
  SORRY: 'Sorry.',
  YES: 'Yes!',
  NO: 'No.',
  HELP: 'Help!',
  STOP: 'Stop!',
  LOVE: 'Love!',
  HOW: 'How',
  YOU: 'you',
  ME: 'I',
};

export function resolveLanguageCode(language = 'English'): string {
  return LANGUAGE_BCP47[language] ?? 'en-US';
}

/**
 * Formats an uppercase sign token or phrase into warm, naturally pronounced speech text.
 */
export function formatSpokenSignText(rawText: string): string {
  const cleaned = rawText.trim();
  if (!cleaned) return '';
  const upperKey = cleaned.toUpperCase().replace(/\s+/g, '_');
  if (NATURAL_FRIENDLY_HINTS[upperKey]) {
    return NATURAL_FRIENDLY_HINTS[upperKey];
  }
  const normalized = cleaned.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (normalized === normalized.toUpperCase() && normalized.length > 1) {
    const lower = normalized.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }
  return normalized;
}

export function inferVoiceGenderHint(name: string): 'female' | 'male' | 'neutral' {
  const lower = name.toLowerCase();
  if (
    /\b(female|woman|aria|jenny|zira|samantha|victoria|karen|swara|heera|neerja|kalpana|lekha|veena|aditi|raveena|salli|joanna|alloy|nova|coral)\b/.test(
      lower,
    )
  ) {
    return 'female';
  }
  if (
    /\b(male|man|guy|david|mark|george|daniel|ravi|madhur|prabhat|hemant|alex|matthew|joey|echo|verse)\b/.test(
      lower,
    )
  ) {
    return 'male';
  }
  return 'neutral';
}

export function listAvailableBrowserVoices(language?: string): BrowserVoiceOption[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  const all = window.speechSynthesis.getVoices();
  const targetPrefix = language ? resolveLanguageCode(language).slice(0, 2).toLowerCase() : '';

  const mapped: BrowserVoiceOption[] = all.map((v) => {
    const isNatural = /natural|neural|online|google|wavenet|studio/i.test(v.name);
    return {
      voiceURI: v.voiceURI,
      name: v.name,
      lang: v.lang,
      genderHint: inferVoiceGenderHint(v.name),
      isNatural,
    };
  });

  mapped.sort((a, b) => {
    const aMatch = targetPrefix && a.lang.toLowerCase().startsWith(targetPrefix) ? 1 : 0;
    const bMatch = targetPrefix && b.lang.toLowerCase().startsWith(targetPrefix) ? 1 : 0;
    if (aMatch !== bMatch) return bMatch - aMatch;
    if (a.isNatural !== b.isNatural) return a.isNatural ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return mapped;
}

export function selectPreferredBrowserVoice(
  voices: SpeechSynthesisVoice[],
  language = 'English',
  preferredUri?: string,
): SpeechSynthesisVoice | undefined {
  if (voices.length === 0) return undefined;
  if (preferredUri) {
    const exact = voices.find((v) => v.voiceURI === preferredUri);
    if (exact) return exact;
  }

  const targetCode = resolveLanguageCode(language).toLowerCase();
  const langPrefix = targetCode.slice(0, 2);

  const ranked = [...voices].sort((a, b) => {
    const aExact = a.lang.toLowerCase() === targetCode ? 2 : a.lang.toLowerCase().startsWith(langPrefix) ? 1 : 0;
    const bExact = b.lang.toLowerCase() === targetCode ? 2 : b.lang.toLowerCase().startsWith(langPrefix) ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;

    const aNat = /natural|neural|online|google/i.test(a.name) ? 1 : 0;
    const bNat = /natural|neural|online|google/i.test(b.name) ? 1 : 0;
    if (aNat !== bNat) return bNat - aNat;

    // Avoid noticeably robotic compact voices if better ones exist
    const aEspeak = /espeak/i.test(a.name) ? 1 : 0;
    const bEspeak = /espeak/i.test(b.name) ? 1 : 0;
    return aEspeak - bEspeak;
  });

  return ranked[0];
}

export interface TtsProvider {
  readonly id: SpeechEngineSource;
  speak(text: string, options: Required<SpeechOptions>): Promise<void>;
}

class SpeechController {
  private audio: HTMLAudioElement | null = null;
  private objectUrl: string | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBins: Uint8Array<ArrayBuffer> | null = null;
  private lastBoundaryAt = 0;
  private smoothedEnergy = 0;
  private lastText = '';
  private lastOptions: Required<SpeechOptions> = {
    engine: 'web-speech',
    preset: 'calm',
    language: 'English',
    browserVoiceURI: '',
    cloudVoice: 'alloy',
    volume: VOICE_PRESETS.calm.volume,
    rate: VOICE_PRESETS.calm.rate,
    pitch: VOICE_PRESETS.calm.pitch,
  };
  private state: SpeechPlaybackState = 'idle';
  private source: SpeechEngineSource = 'web-speech';
  private listeners = new Set<() => void>();
  private voiceListListeners = new Set<() => void>();

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', () => {
          for (const cb of this.voiceListListeners) cb();
        });
      } catch {
        // Ignore browsers without EventTarget support on speechSynthesis
      }
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeVoices(listener: () => void): () => void {
    this.voiceListListeners.add(listener);
    return () => {
      this.voiceListListeners.delete(listener);
    };
  }

  private emit() {
    for (const cb of this.listeners) cb();
  }

  getSnapshot() {
    return {
      state: this.state,
      source: this.source,
      hasLastSpoken: Boolean(this.lastText),
      lastText: this.lastText,
    };
  }

  /**
   * Returns lightweight real-time lip-sync mouth telemetry for Three.js `useFrame` loops.
   */
  getLipSyncSample(clockSec: number): LipSyncSample {
    const speaking = this.state === 'playing';
    if (!speaking) {
      this.smoothedEnergy *= 0.82;
      return {
        isSpeaking: false,
        openness: this.smoothedEnergy,
        width: 0,
        syllablePulse: 0,
      };
    }

    let targetEnergy = 0;
    if (this.analyser && this.freqBins && this.audio && !this.audio.paused) {
      this.analyser.getByteFrequencyData(this.freqBins);
      let sum = 0;
      const count = Math.min(28, this.freqBins.length);
      for (let i = 1; i < count; i++) {
        sum += this.freqBins[i];
      }
      const avg = count > 1 ? sum / ((count - 1) * 255) : 0;
      targetEnergy = Math.min(1, avg * 2.4);
    } else {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const sinceBoundary = Math.max(0, (nowMs - this.lastBoundaryAt) / 1000);
      const boundaryBoost =
        sinceBoundary < 0.24 ? Math.sin((1 - sinceBoundary / 0.24) * Math.PI) * 0.45 : 0;
      const rate = Math.max(0.6, this.lastOptions.rate);
      const waveA = Math.abs(Math.sin(clockSec * 11.5 * rate));
      const waveB = Math.abs(Math.sin(clockSec * 5.2 * rate + 0.9));
      targetEnergy = Math.min(1, 0.16 + waveA * 0.46 + waveB * 0.24 + boundaryBoost);
    }

    this.smoothedEnergy = this.smoothedEnergy * 0.55 + targetEnergy * 0.45;
    const width = 0.22 + 0.35 * Math.sin(clockSec * 6.8 + this.smoothedEnergy * 2.2);
    return {
      isSpeaking: true,
      openness: Math.min(1, Math.max(0.04, this.smoothedEnergy)),
      width: Math.max(-0.2, Math.min(0.6, width)),
      syllablePulse: this.smoothedEnergy * 0.65,
    };
  }

  private attachAudioAnalyser(audio: HTMLAudioElement): void {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const src = this.audioCtx.createMediaElementSource(audio);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      analyser.connect(this.audioCtx.destination);
      this.analyser = analyser;
      this.freqBins = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    } catch {
      this.analyser = null;
      this.freqBins = null;
    }
  }

  stop(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio = null;
    }
    this.analyser = null;
    this.freqBins = null;
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.state = 'idle';
    this.emit();
  }

  pause(): void {
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
      this.state = 'paused';
      this.emit();
      return;
    }
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis.speaking
    ) {
      window.speechSynthesis.pause();
      this.state = 'paused';
      this.emit();
    }
  }

  resume(): void {
    if (this.audio && this.audio.paused) {
      void this.audio.play();
      this.state = 'playing';
      this.emit();
      return;
    }
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis.paused
    ) {
      window.speechSynthesis.resume();
      this.state = 'playing';
      this.emit();
    }
  }

  /**
   * Speaks text via the selected TTS provider (`web-speech` Web Speech API default,
   * or `cloud-openai` Cloud TTS with clean automatic fallback to Web Speech API).
   */
  async speak(
    text: string,
    voiceOrOptions: string | SpeechOptions = 'alloy',
    legacySpeed?: number,
  ): Promise<void> {
    const cleaned = text.trim();
    if (!cleaned) return;

    const opts: SpeechOptions =
      typeof voiceOrOptions === 'string'
        ? { cloudVoice: voiceOrOptions, rate: legacySpeed }
        : voiceOrOptions;

    const merged: Required<SpeechOptions> = {
      engine: opts.engine ?? this.lastOptions.engine,
      preset: opts.preset ?? this.lastOptions.preset,
      language: opts.language ?? this.lastOptions.language,
      browserVoiceURI: opts.browserVoiceURI ?? this.lastOptions.browserVoiceURI,
      cloudVoice: opts.cloudVoice ?? this.lastOptions.cloudVoice,
      volume: Math.max(0, Math.min(100, opts.volume ?? this.lastOptions.volume)),
      rate: Math.max(0.5, Math.min(1.6, opts.rate ?? this.lastOptions.rate)),
      pitch: Math.max(0.75, Math.min(1.35, opts.pitch ?? this.lastOptions.pitch)),
    };

    this.stop();
    this.lastText = cleaned;
    this.lastOptions = merged;

    if (merged.engine === 'cloud-openai') {
      try {
        await this.speakViaCloudOpenAi(cleaned, merged);
        return;
      } catch {
        // Fall through cleanly to Web Speech API
      }
    }

    this.speakViaWebSpeech(cleaned, merged);
  }

  private async speakViaCloudOpenAi(
    text: string,
    opts: Required<SpeechOptions>,
  ): Promise<void> {
    this.source = 'cloud-openai';
    this.state = 'loading';
    this.emit();

    const audioBlob = await synthesizeOpenAiSpeech(text, opts.cloudVoice, opts.rate);
    const url = URL.createObjectURL(audioBlob);
    this.objectUrl = url;
    const audio = new Audio(url);
    audio.volume = Math.max(0, Math.min(1, opts.volume / 100));
    this.audio = audio;
    this.attachAudioAnalyser(audio);

    audio.onended = () => {
      this.stop();
    };
    audio.onerror = () => {
      this.speakViaWebSpeech(text, opts);
    };

    this.state = 'playing';
    this.emit();
    await audio.play();
  }

  private speakViaWebSpeech(text: string, opts: Required<SpeechOptions>): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.state = 'idle';
      this.emit();
      return;
    }

    this.source = 'web-speech';
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const picked = selectPreferredBrowserVoice(voices, opts.language, opts.browserVoiceURI);

    utterance.lang = picked?.lang || resolveLanguageCode(opts.language);
    if (picked) {
      utterance.voice = picked;
    }
    utterance.volume = Math.max(0, Math.min(1, opts.volume / 100));
    utterance.rate = Math.max(0.5, Math.min(1.6, opts.rate));
    utterance.pitch = Math.max(0.75, Math.min(1.35, opts.pitch));

    utterance.onboundary = () => {
      this.lastBoundaryAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    };
    utterance.onend = () => {
      this.state = 'idle';
      this.emit();
    };
    utterance.onerror = () => {
      this.state = 'idle';
      this.emit();
    };

    this.state = 'playing';
    this.emit();
    try {
      window.speechSynthesis.resume?.();
    } catch {
      // Ignore if resume is unsupported
    }
    window.speechSynthesis.speak(utterance);
  }

  async replay(
    speedOrOptions?: number | SpeechOptions,
    cloudVoice?: string,
  ): Promise<void> {
    if (!this.lastText) return;
    if (typeof speedOrOptions === 'object') {
      await this.speak(this.lastText, speedOrOptions);
      return;
    }
    await this.speak(this.lastText, {
      ...this.lastOptions,
      rate: speedOrOptions ?? this.lastOptions.rate,
      cloudVoice: cloudVoice ?? this.lastOptions.cloudVoice,
    });
  }
}

export function primeSpeechEngine(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.resume?.();
  } catch {
    // Ignore browser speech priming errors
  }
}

export function speechOptionsFromSettings(settings: AccessibilitySettings): SpeechOptions {
  return {
    engine: settings.ttsEngine,
    preset: settings.voicePreset,
    language: settings.responseLanguage,
    browserVoiceURI: settings.browserVoiceURI,
    cloudVoice: settings.voiceName,
    volume: settings.speechVolume,
    rate: settings.speechRate,
    pitch: settings.speechPitch,
  };
}

export const speechController = new SpeechController();
