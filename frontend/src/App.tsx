import { useEffect, useRef, useState } from 'react';
import { Navbar } from './components/Navbar';
import { Chat } from './pages/Chat';
import { Home } from './pages/Home';
import { Settings } from './pages/Settings';
import { TrainingDashboard } from './pages/TrainingDashboard';
import {
  listVideoDevices,
  startWebcam,
  stopWebcam,
  type CameraDeviceOption,
} from './services/camera';
import type { AccessibilitySettings, AppPage, CameraStatus } from './types/signai';

const SETTINGS_STORAGE_KEY = 'signai.settings.v3';
const LEGACY_SETTINGS_KEY = 'signai.settings.v2';

const DEFAULT_SETTINGS: AccessibilitySettings = {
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
  responseLanguage: 'English',
  avatarSpeed: 1,
};

function loadSavedSettings(): AccessibilitySettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<AccessibilitySettings>) };
    }
    const legacyRaw = localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as Partial<AccessibilitySettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...legacy,
        // Ensure upgraded auto-speech & calm defaults apply cleanly once during v2 -> v3 migration
        autoSpeakConfirmed: true,
        voicePreset: legacy.voicePreset ?? DEFAULT_SETTINGS.voicePreset,
        speechVolume: legacy.speechVolume ?? DEFAULT_SETTINGS.speechVolume,
        speechPitch: legacy.speechPitch ?? DEFAULT_SETTINGS.speechPitch,
        ttsEngine: legacy.ttsEngine ?? DEFAULT_SETTINGS.ttsEngine,
        browserVoiceURI: legacy.browserVoiceURI ?? DEFAULT_SETTINGS.browserVoiceURI,
      };
    }
    return DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [settings, setSettings] = useState<AccessibilitySettings>(loadSavedSettings);

  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [cameraError, setCameraError] = useState<string | undefined>();
  const [cameraDevices, setCameraDevices] = useState<CameraDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');

  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    void listVideoDevices().then(setCameraDevices);
    return () => {
      stopWebcam(streamRef.current);
      streamRef.current = null;
    };
  }, []);

  const handleStartCamera = async (overrideDeviceId?: string) => {
    const targetDeviceId = overrideDeviceId ?? selectedDeviceId;
    stopWebcam(streamRef.current);
    streamRef.current = null;
    setCameraStream(null);
    setCameraStatus('requesting');
    setCameraError(undefined);

    const result = await startWebcam(targetDeviceId || undefined);
    streamRef.current = result.stream;
    setCameraStream(result.stream);
    setCameraStatus(result.status);
    setCameraError(result.errorMessage);

    if (result.stream) {
      const devices = await listVideoDevices();
      setCameraDevices(devices);
      const activeTrackId = result.stream.getVideoTracks()[0]?.getSettings().deviceId;
      if (activeTrackId) {
        setSelectedDeviceId(activeTrackId);
      }
    }
  };

  const handleStopCamera = () => {
    stopWebcam(streamRef.current);
    streamRef.current = null;
    setCameraStream(null);
    setCameraStatus('idle');
    setCameraError(undefined);
  };

  const handleSelectCameraDevice = (deviceId: string) => {
    setSelectedDeviceId(deviceId);
    if (cameraStatus === 'active') {
      void handleStartCamera(deviceId);
    }
  };

  const handleUpdateSettings = (patch: Partial<AccessibilitySettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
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
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          cameraStream={cameraStream}
          cameraStatus={cameraStatus}
          cameraError={cameraError}
          cameraDevices={cameraDevices}
          selectedDeviceId={selectedDeviceId}
          onSelectDevice={handleSelectCameraDevice}
          onStartCamera={() => void handleStartCamera()}
          onStopCamera={handleStopCamera}
        />
      )}

      {page === 'training' && (
        <TrainingDashboard
          cameraStream={cameraStream}
          cameraStatus={cameraStatus}
          onStartCamera={() => void handleStartCamera()}
          onStopCamera={handleStopCamera}
          highContrast={settings.highContrast}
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
