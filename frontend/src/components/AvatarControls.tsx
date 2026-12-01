import { Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';

interface AvatarControlsProps {
  isPlaying: boolean;
  speed: number;
  isFullscreen: boolean;
  onTogglePlay: () => void;
  onReplay: () => void;
  onSpeedChange: (speed: number) => void;
  onToggleFullscreen: () => void;
  disabled?: boolean;
  highContrast: boolean;
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25];

export function AvatarControls({
  isPlaying,
  speed,
  isFullscreen,
  onTogglePlay,
  onReplay,
  onSpeedChange,
  onToggleFullscreen,
  disabled,
  highContrast,
}: AvatarControlsProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={onTogglePlay}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
          {isPlaying ? 'Pause' : 'Play'}
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={onReplay}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium disabled:opacity-50 ${
            highContrast
              ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
              : 'border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Replay
        </button>
      </div>

      <div className="flex items-center gap-2">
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
              <option key={opt} value={opt}>
                {opt}x
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen avatar' : 'Fullscreen avatar'}
          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
            highContrast
              ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
              : 'border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{isFullscreen ? 'Exit' : 'Expand'}</span>
        </button>
      </div>
    </div>
  );
}
