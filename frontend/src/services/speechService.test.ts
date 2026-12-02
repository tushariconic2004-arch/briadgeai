import { describe, expect, it } from 'vitest';
import {
  formatSpokenSignText,
  inferVoiceGenderHint,
  resolveLanguageCode,
  selectPreferredBrowserVoice,
  speechOptionsFromSettings,
  VOICE_PRESETS,
} from './speechService';
import type { AccessibilitySettings } from '../types/signai';

describe('Automatic Voice Generation & Speech Presets', () => {
  it('defines Calm (default), Normal, and Loud presets within valid audio bounds', () => {
    expect(VOICE_PRESETS.calm.volume).toBeLessThan(VOICE_PRESETS.loud.volume);
    expect(VOICE_PRESETS.calm.rate).toBeLessThan(VOICE_PRESETS.normal.rate);
    expect(VOICE_PRESETS.loud.volume).toBe(100);
    expect(VOICE_PRESETS.calm.pitch).toBeGreaterThanOrEqual(0.75);
  });

  it('formats recognized ASL sign tokens into natural warm speech phrases', () => {
    expect(formatSpokenSignText('HELLO')).toBe('Hello!');
    expect(formatSpokenSignText('THANK_YOU')).toBe('Thank you!');
    expect(formatSpokenSignText('WATER')).toBe('Water');
    expect(formatSpokenSignText('How are you?')).toBe('How are you?');
  });

  it('resolves English and Hindi BCP-47 language codes', () => {
    expect(resolveLanguageCode('English')).toBe('en-US');
    expect(resolveLanguageCode('Hindi')).toBe('hi-IN');
  });

  it('prefers natural human-sounding voices for requested language over compact robotic voices', () => {
    const mockVoices = [
      { name: 'eSpeak English', lang: 'en-US', voiceURI: 'espeak-en' },
      { name: 'Microsoft Swara Online (Natural) - Hindi', lang: 'hi-IN', voiceURI: 'ms-swara' },
      { name: 'Microsoft Aria Online (Natural) - English', lang: 'en-US', voiceURI: 'ms-aria' },
    ] as unknown as SpeechSynthesisVoice[];

    expect(selectPreferredBrowserVoice(mockVoices, 'English')?.voiceURI).toBe('ms-aria');
    expect(selectPreferredBrowserVoice(mockVoices, 'Hindi')?.voiceURI).toBe('ms-swara');
    expect(inferVoiceGenderHint('Microsoft Swara Online (Natural)')).toBe('female');
    expect(inferVoiceGenderHint('Microsoft Madhur Online (Natural)')).toBe('male');
  });

  it('extracts speech options cleanly from AccessibilitySettings', () => {
    const settings: AccessibilitySettings = {
      outputMode: 'combined',
      plainEnglish: false,
      highContrast: false,
      textScale: 'normal',
      autoSpeakConfirmed: true,
      autoSpeakResponses: true,
      voicePreset: 'calm',
      ttsEngine: 'web-speech',
      speechVolume: 75,
      speechRate: 0.9,
      speechPitch: 1.0,
      voiceName: 'alloy',
      browserVoiceURI: '',
      responseLanguage: 'Hindi',
      avatarSpeed: 1,
    };

    const opts = speechOptionsFromSettings(settings);
    expect(opts.engine).toBe('web-speech');
    expect(opts.language).toBe('Hindi');
    expect(opts.volume).toBe(75);
    expect(opts.rate).toBe(0.9);
    expect(opts.pitch).toBe(1.0);
  });
});
