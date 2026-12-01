import type { SignMode } from '../types/signai';

interface SignModeSelectorProps {
  mode: SignMode;
  onChange: (mode: SignMode) => void;
  highContrast: boolean;
}

export function SignModeSelector({ mode, onChange, highContrast }: SignModeSelectorProps) {
  const options: Array<{ id: SignMode; label: string; hint: string }> = [
    { id: 'letter', label: 'ASL Letter Mode', hint: 'Fingerspelling A–Z' },
    { id: 'word', label: 'ASL Word Mode', hint: 'Whole signs & sequences' },
  ];

  return (
    <div role="group" aria-label="Sign recognition mode" className="grid grid-cols-2 gap-2">
      {options.map((opt) => {
        const selected = mode === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(opt.id)}
            className={`rounded-xl border px-3 py-2 text-left transition ${
              selected
                ? 'border-blue-600 bg-blue-600 text-white'
                : highContrast
                  ? 'border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
            }`}
          >
            <span className="block text-sm font-semibold">{opt.label}</span>
            <span
              className={`block text-xs ${
                selected ? 'text-blue-100' : highContrast ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {opt.hint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
