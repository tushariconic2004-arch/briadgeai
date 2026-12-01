export type AppPage = 'home' | 'chat' | 'settings';

export type SignMode = 'letter' | 'word';

export type OutputMode = 'combined' | 'text' | 'sign';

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
}

export interface AslPlan {
  coverage: AslCoverage;
  note?: string;
  glosses: AslGlossToken[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  inputSource: 'typed' | 'signed';
  timestamp: string;
  aslPlan?: AslPlan;
}

export interface AccessibilitySettings {
  outputMode: OutputMode;
  plainEnglish: boolean;
  highContrast: boolean;
  textScale: 'normal' | 'large';
  autoSpeakConfirmed: boolean;
  avatarSpeed: number;
}
