export type AppPage = 'home' | 'chat' | 'training' | 'settings';

export type SignMode = 'letter' | 'word' | 'auto';

export type CommunicationMode = 'sign' | 'voice' | 'text';

export type InputMethod = 'sign' | 'voice' | 'text';

export type OutputMode = 'combined' | 'text' | 'sign';

export type DetectedHandsLabel = 'Both' | 'Left' | 'Right' | 'None';

export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'permission-denied'
  | 'not-found'
  | 'unsupported'
  | 'error';

export type AslCoverage = 'full' | 'partial' | 'none';

export interface AslGlossToken {
  id: string;
  label: string;
  kind: 'sign' | 'fingerspell' | 'nmm';
  durationMs: number;
  handshape?: string;
  movement?: string;
  expression?: string;
}

export interface AslPlan {
  coverage: AslCoverage;
  translation_meaning?: string;
  asl_structure?: string;
  note?: string;
  glosses: AslGlossToken[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  inputSource: InputMethod;
  timestamp: string;
  responseLanguage?: string;
  aslPlan?: AslPlan;
}

export interface ConversationSummary {
  id: string;
  title: string;
  response_language: string;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export type AiEnginePreference = 'auto' | 'local' | 'openai';

export interface AiConfigStatus {
  configured: boolean;
  model: string;
  local_model?: string;
  tts_model: string;
  stt_model: string;
  default_voice: string;
  voices: string[];
  languages: string[];
}

export type AvatarGender = 'male' | 'female';
export type AvatarMotionStyle = 'mixamo' | 'expressive' | 'calm';
export type VoicePreset = 'calm' | 'normal' | 'loud' | 'custom';
export type TtsEngine = 'web-speech' | 'cloud-openai';

export interface AvatarCustomization {
  gender: AvatarGender;
  skinTone: string;
  hairColor: string;
  hoodieColor: string;
  motionStyle: AvatarMotionStyle;
}

export interface AccessibilitySettings {
  outputMode: OutputMode;
  plainEnglish: boolean;
  highContrast: boolean;
  textScale: 'normal' | 'large';
  autoSpeakConfirmed: boolean;
  autoSpeakResponses: boolean;
  voicePreset: VoicePreset;
  ttsEngine: TtsEngine;
  speechVolume: number; // 0-100
  speechRate: number; // 0.6-1.5
  speechPitch: number; // 0.75-1.35
  voiceName: string; // cloud voice or preferred voice name
  browserVoiceURI: string; // Web Speech API voiceURI (empty = auto natural voice)
  responseLanguage: string;
  avatarSpeed: number;
  avatarCustomization?: AvatarCustomization;
}
