import { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { Chat } from './pages/Chat';
import { Home } from './pages/Home';
import { Settings } from './pages/Settings';
import { startWebcam, stopWebcam } from './services/camera';
import type { AccessibilitySettings, AppPage, CameraStatus, ChatMessage } from './types/signai';

const SETTINGS_STORAGE_KEY = 'signai.settings.v1';
const MESSAGES_STORAGE_KEY = 'signai.messages.v1';

const DEFAULT_SETTINGS: AccessibilitySettings = {
  outputMode: 'combined',
  plainEnglish: false,
  highContrast: false,
  textScale: 'normal',
  autoSpeakConfirmed: false,
  avatarSpeed: 1,
};

function loadSavedSettings(): AccessibilitySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AccessibilitySettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadSavedMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(MESSAGES_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as ChatMessage[];
  } catch {
    return [];
  }
}

export function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [settings, setSettings] = useState<AccessibilitySettings>(loadSavedSettings);
  const [messages, setMessages] = useState<ChatMessage[]>(loadSavedMessages);

  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | undefined>();

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(MESSAGES_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  useEffect(() => {
    return () => {
      stopWebcam(cameraStream);
    };
  }, [cameraStream]);

  const handleStartCamera = async () => {
    setCameraStatus('requesting');
    setCameraError(undefined);
    const result = await startWebcam();
    setCameraStream(result.stream);
    setCameraStatus(result.status);
    setCameraError(result.errorMessage);
  };

  const handleStopCamera = () => {
    stopWebcam(cameraStream);
    setCameraStream(null);
    setCameraStatus('idle');
    setCameraError(undefined);
  };

  const handleUpdateSettings = (patch: Partial<AccessibilitySettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleAddMessages = (newMessages: ChatMessage[]) => {
    setMessages((prev) => [...prev, ...newMessages]);
  };

  return (
    <div className={`min-h-screen ${settings.highContrast ? 'high-contrast' : 'bg-slate-50 text-slate-900'}`}>
      <Navbar
        currentPage={page}
        onNavigate={setPage}
        cameraActive={cameraStatus === 'active'}
        highContrast={settings.highContrast}
      />

      {page === 'home' && (
        <Home
          onStartChat={() => setPage('chat')}
          onNavigate={setPage}
          highContrast={settings.highContrast}
        />
      )}

      {page === 'chat' && (
        <Chat
          messages={messages}
          onAddMessages={handleAddMessages}
          onClearHistory={() => setMessages([])}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          cameraStream={cameraStream}
          cameraStatus={cameraStatus}
          cameraError={cameraError}
          onStartCamera={() => void handleStartCamera()}
          onStopCamera={handleStopCamera}
        />
      )}

      {page === 'settings' && (
        <Settings
          settings={settings}
          onUpdate={handleUpdateSettings}
          onReset={() => setSettings(DEFAULT_SETTINGS)}
        />
      )}
    </div>
  );
}

export default App;
