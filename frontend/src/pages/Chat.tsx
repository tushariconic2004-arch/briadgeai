import { useCallback, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CameraView } from '../components/CameraView';
import { ChatWindow } from '../components/ChatWindow';
import { MessageInput } from '../components/MessageInput';
import { RecognizedText } from '../components/RecognizedText';
import { SignAvatar } from '../components/SignAvatar';
import { SignModeSelector } from '../components/SignModeSelector';
import { sendChatMessage, toHistoryPayload } from '../services/chatbot';
import type { RecognitionPrediction } from '../services/recognition';
import { isSpeechSupported, speakText } from '../services/speech';
import type {
  AccessibilitySettings,
  CameraStatus,
  ChatMessage,
  OutputMode,
  SignMode,
} from '../types/signai';

interface ChatProps {
  messages: ChatMessage[];
  onAddMessages: (newMessages: ChatMessage[]) => void;
  onClearHistory: () => void;
  settings: AccessibilitySettings;
  onUpdateSettings: (patch: Partial<AccessibilitySettings>) => void;
  cameraStream: MediaStream | null;
  cameraStatus: CameraStatus;
  cameraError?: string;
  onStartCamera: () => void;
  onStopCamera: () => void;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function Chat({
  messages,
  onAddMessages,
  onClearHistory,
  settings,
  onUpdateSettings,
  cameraStream,
  cameraStatus,
  cameraError,
  onStartCamera,
  onStopCamera,
}: ChatProps) {
  const [signMode, setSignMode] = useState<SignMode>('letter');
  const [draft, setDraft] = useState('');
  const [livePrediction, setLivePrediction] = useState<RecognitionPrediction | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showCameraPanel, setShowCameraPanel] = useState(true);
  const [isAvatarPlaying, setIsAvatarPlaying] = useState(false);
  const [playbackRunId, setPlaybackRunId] = useState(0);

  const speechSupported = isSpeechSupported();

  const latestAssistantPlan = [...messages]
    .reverse()
    .find((m) => m.role === 'assistant')?.aslPlan;

  const handleTokenCommitted = useCallback((token: string, mode: SignMode) => {
    setDraft((prev) => {
      if (mode === 'letter') {
        return prev + token;
      }
      const needsSpace = prev.length > 0 && !prev.endsWith(' ');
      return prev + (needsSpace ? ' ' : '') + token.toLowerCase() + ' ';
    });
  }, []);

  const submitMessage = async (text: string, inputSource: 'typed' | 'signed') => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      inputSource,
      timestamp: nowTimeLabel(),
    };

    if (settings.autoSpeakConfirmed && speechSupported) {
      speakText(trimmed);
    }

    onAddMessages([userMsg]);
    setIsLoading(true);

    try {
      const result = await sendChatMessage({
        message: trimmed,
        plainEnglish: settings.plainEnglish,
        history: toHistoryPayload([...messages, userMsg]),
      });

      const assistantMsg: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        text: result.reply,
        inputSource: 'typed',
        timestamp: nowTimeLabel(),
        aslPlan: result.aslPlan,
      };

      onAddMessages([assistantMsg]);

      if (result.aslPlan.glosses.length > 0) {
        setPlaybackRunId((id) => id + 1);
        setIsAvatarPlaying(true);
      } else {
        setIsAvatarPlaying(false);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendDraft = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    void submitMessage(text, 'signed');
  };

  const handleReplay = () => {
    setPlaybackRunId((id) => id + 1);
    setIsAvatarPlaying(true);
  };

  const outputModes: Array<{ id: OutputMode; label: string }> = [
    { id: 'combined', label: 'Text + Sign' },
    { id: 'text', label: 'Text Only' },
    { id: 'sign', label: 'Sign Only' },
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Communication Workspace</h1>
          <p className={`text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
            Sign via webcam or type directly. Always review recognised drafts before sending.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Response output mode"
            className={`inline-flex rounded-xl border p-1 ${
              settings.highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white'
            }`}
          >
            {outputModes.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={settings.outputMode === opt.id}
                onClick={() => onUpdateSettings({ outputMode: opt.id })}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  settings.outputMode === opt.id
                    ? 'bg-blue-600 text-white'
                    : settings.highContrast
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            aria-pressed={settings.plainEnglish}
            onClick={() => onUpdateSettings({ plainEnglish: !settings.plainEnglish })}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              settings.plainEnglish
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : settings.highContrast
                  ? 'border-slate-700 bg-slate-900 text-slate-200'
                  : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            Plain English: {settings.plainEnglish ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => setShowCameraPanel((prev) => !prev)}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold lg:hidden ${
              settings.highContrast
                ? 'border-slate-700 bg-slate-900 text-slate-200'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {showCameraPanel ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showCameraPanel ? 'Hide Camera' : 'Show Camera'}
          </button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className={`space-y-4 lg:col-span-5 ${showCameraPanel ? 'block' : 'hidden lg:block'}`}>
          <SignModeSelector
            mode={signMode}
            onChange={setSignMode}
            highContrast={settings.highContrast}
          />

          <CameraView
            stream={cameraStream}
            status={cameraStatus}
            errorMessage={cameraError}
            signMode={signMode}
            onStart={onStartCamera}
            onStop={onStopCamera}
            onPredictionUpdate={setLivePrediction}
            onTokenCommitted={handleTokenCommitted}
            highContrast={settings.highContrast}
          />

          <RecognizedText
            draft={draft}
            signMode={signMode}
            livePrediction={livePrediction}
            onChange={setDraft}
            onSend={handleSendDraft}
            onClear={() => setDraft('')}
            onSpeak={() => speakText(draft)}
            speechSupported={speechSupported}
            disabled={isLoading}
            highContrast={settings.highContrast}
          />
        </div>

        <div className="space-y-4 lg:col-span-7">
          <SignAvatar
            latestPlan={latestAssistantPlan}
            outputMode={settings.outputMode}
            isPlaying={isAvatarPlaying}
            playbackRunId={playbackRunId}
            speed={settings.avatarSpeed}
            onTogglePlay={() => setIsAvatarPlaying((p) => !p)}
            onReplay={handleReplay}
            onPlaybackFinished={() => setIsAvatarPlaying(false)}
            onSpeedChange={(avatarSpeed) => onUpdateSettings({ avatarSpeed })}
            highContrast={settings.highContrast}
          />

          <ChatWindow
            messages={messages}
            isLoading={isLoading}
            outputMode={settings.outputMode}
            onClearHistory={onClearHistory}
            onSpeakMessage={(text) => speakText(text)}
            speechSupported={speechSupported}
            highContrast={settings.highContrast}
            largeText={settings.textScale === 'large'}
          />

          <div
            className={`rounded-2xl border p-3 ${
              settings.highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
            }`}
          >
            <MessageInput
              onSend={(text) => void submitMessage(text, 'typed')}
              disabled={isLoading}
              highContrast={settings.highContrast}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
