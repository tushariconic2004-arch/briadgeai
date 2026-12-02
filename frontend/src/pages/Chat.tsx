import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CameraView } from '../components/CameraView';
import { ChatInterface } from '../components/ChatInterface';
import { RecognizedText } from '../components/RecognizedText';
import { DEFAULT_AVATAR_CUSTOMIZATION, SignAvatar } from '../components/SignAvatar';
import { SignModeSelector } from '../components/SignModeSelector';
import { useConversation } from '../hooks/useConversation';
import type { CameraDeviceOption } from '../services/camera';
import { recognizedTokenToAvatarPlan } from '../services/mlRecognitionAdapter';
import type { RecognitionPrediction } from '../services/recognition';
import { isSpeechSupported, repeatLastSpeech, speakText } from '../services/speech';
import {
  formatSpokenSignText,
  primeSpeechEngine,
  speechController,
  speechOptionsFromSettings,
  VOICE_PRESETS,
} from '../services/speechService';
import type {
  AccessibilitySettings,
  AslPlan,
  CameraStatus,
  CommunicationMode,
  InputMethod,
  SignMode,
} from '../types/signai';

interface ChatProps {
  settings: AccessibilitySettings;
  onUpdateSettings: (patch: Partial<AccessibilitySettings>) => void;
  cameraStream: MediaStream | null;
  cameraStatus: CameraStatus;
  cameraError?: string;
  cameraDevices: CameraDeviceOption[];
  selectedDeviceId: string;
  onSelectDevice: (deviceId: string) => void;
  onStartCamera: () => void;
  onStopCamera: () => void;
}

export function Chat({
  settings,
  onUpdateSettings,
  cameraStream,
  cameraStatus,
  cameraError,
  cameraDevices,
  selectedDeviceId,
  onSelectDevice,
  onStartCamera,
  onStopCamera,
}: ChatProps) {
  const [commMode, setCommMode] = useState<CommunicationMode>('sign');
  const [signMode, setSignMode] = useState<SignMode>('auto');
  const [draft, setDraft] = useState('');
  const [historyTokens, setHistoryTokens] = useState<string[]>([]);
  const [livePrediction, setLivePrediction] = useState<RecognitionPrediction | null>(null);
  const [autoSendSigned, setAutoSendSigned] = useState(false);
  const [showCameraPanel, setShowCameraPanel] = useState(true);
  const [isAvatarPlaying, setIsAvatarPlaying] = useState(false);
  const [playbackRunId, setPlaybackRunId] = useState(0);
  const [previewState, setPreviewState] = useState<{ plan: AslPlan; subtitle: string } | null>(null);

  const {
    aiConfig,
    backendOnline,
    aiEngine,
    setAiEngine,
    lastUsedModel,
    conversations,
    activeConversationId,
    messages,
    streamingText,
    isStreaming,
    error,
    selectConversation,
    newChat,
    removeConversation,
    clearCurrentChat,
    sendMessage,
    stopGenerating,
    configureOpenAiKey,
  } = useConversation();

  const speechSupported = isSpeechSupported();
  const lastSpokenWordOrDraftRef = useRef('');
  const spokenWordCountRef = useRef(0);

  const latestAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant');
  const activePlan = previewState?.plan ?? latestAssistantMsg?.aslPlan;
  const activeSubtitle = previewState?.subtitle ?? latestAssistantMsg?.text;

  const handleTokenCommitted = useCallback(
    (token: string, mode: SignMode) => {
      setHistoryTokens((prev) => [...prev.slice(-24), token]);
      const isCompleteWordSign = mode === 'word' || (mode === 'auto' && token.length > 1);
      const nextDraftPreview = (() => {
        if (!isCompleteWordSign) return draft + token;
        const cleanWord = token.replace(/_/g, ' ').toLowerCase();
        const needsSpace = draft.length > 0 && !draft.endsWith(' ');
        return draft + (needsSpace ? ' ' : '') + cleanWord + ' ';
      })();

      setDraft((prev) => {
        if (!isCompleteWordSign) {
          return prev + token;
        }
        const cleanWord = token.replace(/_/g, ' ').toLowerCase();
        const needsSpace = prev.length > 0 && !prev.endsWith(' ');
        return prev + (needsSpace ? ' ' : '') + cleanWord + ' ';
      });

      if (isCompleteWordSign && settings.autoSpeakConfirmed && speechSupported) {
        const spoken = formatSpokenSignText(token);
        if (spoken) {
          const completedWords = nextDraftPreview.trim().split(/\s+/).filter(Boolean).length;
          spokenWordCountRef.current = Math.max(spokenWordCountRef.current + 1, completedWords);
          lastSpokenWordOrDraftRef.current = nextDraftPreview.trim();
          void speechController.speak(spoken, speechOptionsFromSettings(settings));
        }
      }

      // Mirror committed sign gesture visually on the 3D avatar when not already streaming a reply
      if (!isStreaming) {
        const spokenHint = formatSpokenSignText(token) || token;
        setPreviewState({
          plan: recognizedTokenToAvatarPlan(token, spokenHint),
          subtitle: `Recognized: ${spokenHint}`,
        });
        setPlaybackRunId((id) => id + 1);
        setIsAvatarPlaying(true);
      }
    },
    [draft, isStreaming, settings, speechSupported],
  );

  // Speak newly completed words in Recognised Sentence (e.g. after Space or 950ms pause while signing/editing)
  useEffect(() => {
    const trimmed = draft.trim();
    if (!trimmed) {
      spokenWordCountRef.current = 0;
      lastSpokenWordOrDraftRef.current = '';
      return;
    }
    if (!settings.autoSpeakConfirmed || !speechSupported) return;

    const words = trimmed.split(/\s+/).filter(Boolean);
    if (draft.endsWith(' ') && words.length > spokenWordCountRef.current) {
      const newestWord = words[words.length - 1];
      spokenWordCountRef.current = words.length;
      lastSpokenWordOrDraftRef.current = trimmed;
      void speechController.speak(
        formatSpokenSignText(newestWord),
        speechOptionsFromSettings(settings),
      );
      return;
    }

    if (trimmed.length < 2 || words.length <= spokenWordCountRef.current) return;

    const timer = window.setTimeout(() => {
      const newestWord = words[words.length - 1];
      spokenWordCountRef.current = words.length;
      lastSpokenWordOrDraftRef.current = trimmed;
      void speechController.speak(
        formatSpokenSignText(newestWord),
        speechOptionsFromSettings(settings),
      );
    }, 950);
    return () => window.clearTimeout(timer);
  }, [draft, settings, speechSupported]);

  const handleAssistantDone = useCallback(
    (reply: string, aslPlan?: AslPlan) => {
      setPreviewState(null);
      if (aslPlan && aslPlan.glosses.length > 0) {
        setPlaybackRunId((id) => id + 1);
        setIsAvatarPlaying(true);
      } else {
        setIsAvatarPlaying(false);
      }

      if (settings.autoSpeakResponses && reply.trim()) {
        void speechController.speak(reply, speechOptionsFromSettings(settings));
      }
    },
    [settings],
  );

  const dispatchTurn = useCallback(
    (text: string, inputMethod: InputMethod, tokens?: string[], conf?: number) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      if (
        settings.autoSpeakConfirmed &&
        inputMethod === 'sign' &&
        speechSupported &&
        lastSpokenWordOrDraftRef.current !== trimmed
      ) {
        lastSpokenWordOrDraftRef.current = trimmed;
        speakText(formatSpokenSignText(trimmed), speechOptionsFromSettings(settings));
      }

      void sendMessage({
        message: trimmed,
        inputMethod,
        responseLanguage: settings.responseLanguage,
        plainEnglish: settings.plainEnglish,
        recognizedTokens: tokens,
        confidence: conf,
        onAssistantDone: handleAssistantDone,
      });
    },
    [handleAssistantDone, isStreaming, sendMessage, settings, speechSupported],
  );

  // Optional automatic submission after 2.6s pause when a signed sentence is ready
  useEffect(() => {
    if (!autoSendSigned || !draft.trim() || isStreaming) return;
    const timer = window.setTimeout(() => {
      const toSend = draft.trim();
      const tokens = [...historyTokens];
      setDraft('');
      dispatchTurn(toSend, 'sign', tokens, livePrediction?.confidence);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [autoSendSigned, dispatchTurn, draft, historyTokens, isStreaming, livePrediction?.confidence]);

  const handleSendDraft = () => {
    const text = draft.trim();
    if (!text) return;
    const tokens = [...historyTokens];
    setDraft('');
    dispatchTurn(text, 'sign', tokens, livePrediction?.confidence);
  };

  const handleReplay = () => {
    setPlaybackRunId((id) => id + 1);
    setIsAvatarPlaying(true);
  };

  const handlePreviewPlan = (plan: AslPlan, subtitle: string) => {
    setPreviewState({ plan, subtitle });
    setPlaybackRunId((id) => id + 1);
    setIsAvatarPlaying(true);
    if (settings.autoSpeakResponses && subtitle.trim()) {
      void speechController.speak(subtitle, speechOptionsFromSettings(settings));
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Communication Workspace</h1>
          <p className={`text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
            Sign via camera, speak via microphone, or type — all sharing one SignAI Assistant conversation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            cameraDevices={cameraDevices}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={onSelectDevice}
            signMode={signMode}
            onStart={() => {
              primeSpeechEngine();
              onStartCamera();
            }}
            onStop={onStopCamera}
            onPredictionUpdate={setLivePrediction}
            onTokenCommitted={handleTokenCommitted}
            highContrast={settings.highContrast}
          />

          <div className="flex items-center justify-between px-1 text-xs">
            <label className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={autoSendSigned}
                onChange={(e) => setAutoSendSigned(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              <span>Auto-send signed sentence after 2.6s pause</span>
            </label>
          </div>

          <RecognizedText
            draft={draft}
            historyTokens={historyTokens}
            signMode={signMode}
            livePrediction={livePrediction}
            autoSpeakWords={settings.autoSpeakConfirmed}
            onToggleAutoSpeakWords={() =>
              onUpdateSettings({ autoSpeakConfirmed: !settings.autoSpeakConfirmed })
            }
            voicePreset={settings.voicePreset}
            onVoicePresetChange={(preset) => {
              const cfg = VOICE_PRESETS[preset];
              onUpdateSettings({
                voicePreset: preset,
                speechVolume: cfg.volume,
                speechRate: cfg.rate,
                speechPitch: cfg.pitch,
              });
            }}
            speechVolume={settings.speechVolume}
            onSpeechVolumeChange={(speechVolume) =>
              onUpdateSettings({ voicePreset: 'custom', speechVolume })
            }
            speechRate={settings.speechRate}
            onSpeechRateChange={(speechRate) =>
              onUpdateSettings({ voicePreset: 'custom', speechRate })
            }
            onChange={setDraft}
            onSend={handleSendDraft}
            onClear={() => {
              setDraft('');
              setHistoryTokens([]);
              spokenWordCountRef.current = 0;
              lastSpokenWordOrDraftRef.current = '';
            }}
            onSpeak={() =>
              speakText(formatSpokenSignText(draft), speechOptionsFromSettings(settings))
            }
            onRepeatSpeech={() => repeatLastSpeech(speechOptionsFromSettings(settings))}
            speechSupported={speechSupported}
            disabled={isStreaming}
            highContrast={settings.highContrast}
          />
        </div>

        <div className="space-y-4 lg:col-span-7">
          <SignAvatar
            latestPlan={activePlan}
            latestSubtitle={activeSubtitle}
            outputMode={settings.outputMode}
            isPlaying={isAvatarPlaying}
            playbackRunId={playbackRunId}
            speed={settings.avatarSpeed}
            customization={settings.avatarCustomization ?? DEFAULT_AVATAR_CUSTOMIZATION}
            onCustomizationChange={(avatarCustomization) => onUpdateSettings({ avatarCustomization })}
            onTogglePlay={() => setIsAvatarPlaying((p) => !p)}
            onReplay={handleReplay}
            onPreviewPlan={handlePreviewPlan}
            onPlaybackFinished={() => setIsAvatarPlaying(false)}
            onSpeedChange={(avatarSpeed) => onUpdateSettings({ avatarSpeed })}
            highContrast={settings.highContrast}
          />

          <ChatInterface
            aiConfig={aiConfig}
            backendOnline={backendOnline}
            aiEngine={aiEngine}
            onChangeEngine={setAiEngine}
            lastUsedModel={lastUsedModel}
            onConfigureKey={configureOpenAiKey}
            conversations={conversations}
            activeConversationId={activeConversationId}
            messages={messages}
            streamingText={streamingText}
            isStreaming={isStreaming}
            error={error}
            activeCommMode={commMode}
            onChangeCommMode={setCommMode}
            settings={settings}
            onUpdateSettings={onUpdateSettings}
            onSelectConversation={(id) => void selectConversation(id)}
            onNewChat={() => void newChat(settings.responseLanguage)}
            onClearChat={() => void clearCurrentChat()}
            onDeleteConversation={(id) => void removeConversation(id)}
            onSendText={(text) => dispatchTurn(text, 'text')}
            onSendVoice={(transcript) => dispatchTurn(transcript, 'voice')}
            onStopGenerating={() => void stopGenerating()}
            onSignOnAvatar={handlePreviewPlan}
          />
        </div>
      </div>
    </main>
  );
}
