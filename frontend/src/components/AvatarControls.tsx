import { Maximize2, Minimize2, Pause, Play, RotateCcw, Square } from 'lucide-react';

export type AvatarCameraPreset = 'full' | 'upper' | 'hands';

interface AvatarControlsProps {
  isPlaying: boolean;
  speed: number;
  isFullscreen: boolean;
  cameraPreset: AvatarCameraPreset;
  onCameraPresetChange: (preset: AvatarCameraPreset) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onReplay: () => void;
  onResetAvatar: () => void;
  onSpeedChange: (speed: number) => void;
  onToggleFullscreen: () => void;
  disabled?: boolean;
  highContrast: boolean;
}

const SPEED_OPTIONS = [
  { value: 0.5, label: '0.5x (Slow)' },
  { value: 0.75, label: '0.75x' },
  { value: 1, label: '1.0x (Normal)' },
  { value: 1.25, label: '1.25x' },
  { value: 1.5, label: '1.5x (Fast)' },
];

export function AvatarControls({
  isPlaying,
  speed,
  isFullscreen,
  cameraPreset,
  onCameraPresetChange,
  onTogglePlay,
  onStop,
  onReplay,
  onResetAvatar,
  onSpeedChange,
  onToggleFullscreen,
  disabled,
  highContrast,
}: AvatarControlsProps) {
  const btnSecondary = `inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-50 ${
    highContrast
      ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
      : 'border-slate-300 text-slate-700 hover:bg-slate-100'
  }`;

  return (
    <div className="space-y-2 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={disabled}
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>

          <button type="button" disabled={disabled} onClick={onStop} className={btnSecondary}>
            <Square className="h-3 w-3" aria-hidden="true" />
            Stop
          </button>

          <button type="button" disabled={disabled} onClick={onReplay} className={btnSecondary}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Replay
          </button>

          <button type="button" onClick={onResetAvatar} className={btnSecondary}>
            Reset Pose
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Avatar camera view"
            className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
              highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
            }`}
          >
            {([
              { id: 'full', label: 'Full Body' },
              { id: 'upper', label: 'Upper Body' },
              { id: 'hands', label: 'Hands View' },
            ] as const).map((view) => (
              <button
                key={view.id}
                type="button"
                aria-pressed={cameraPreset === view.id}
                onClick={() => onCameraPresetChange(view.id)}
                className={`rounded-md px-2 py-0.5 font-semibold ${
                  cameraPreset === view.id
                    ? 'bg-indigo-600 text-white'
                    : highContrast
                      ? 'text-slate-300 hover:bg-slate-800'
                      : 'text-slate-600 hover:bg-white'
                }`}
              >
                {view.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 text-xs font-medium">
            <span>Speed</span>
            <select
              value={speed}
              onChange={(e) => onSpeedChange(Number(e.target.value))}
              className={`rounded-lg border px-2 py-1 text-xs ${
                highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white text-slate-900'
              }`}
            >
              {SPEED_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen avatar' : 'Fullscreen avatar'}
            className={btnSecondary}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{isFullscreen ? 'Exit' : 'Expand'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
