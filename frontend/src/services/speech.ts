/**
 * Browser Text-to-Speech helper delegating to `speechController` so manual draft reads
 * share the active Calm/Normal/Loud profile, volume, pitch, voice, and live avatar lip-sync.
 */
import { speechController, type SpeechOptions } from './speechService';

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakText(text: string, optionsOrRate: number | SpeechOptions = 0.9): boolean {
  if (!text.trim()) {
    return false;
  }
  const opts: SpeechOptions =
    typeof optionsOrRate === 'number' ? { rate: optionsOrRate } : optionsOrRate;
  void speechController.speak(text, opts);
  return true;
}

export function repeatLastSpeech(optionsOrRate: number | SpeechOptions = 0.9): boolean {
  const opts: SpeechOptions =
    typeof optionsOrRate === 'number' ? { rate: optionsOrRate } : optionsOrRate;
  void speechController.replay(opts);
  return true;
}

export function stopSpeaking(): void {
  speechController.stop();
}
