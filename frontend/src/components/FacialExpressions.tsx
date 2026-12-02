import { Smile } from 'lucide-react';
import type { FacialExpressionName } from '../services/aslPoses';

export const EXPRESSION_OPTIONS: Array<{ id: FacialExpressionName; label: string }> = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'happy', label: 'Happy' },
  { id: 'excited', label: 'Excited' },
  { id: 'questioning', label: 'Questioning' },
  { id: 'surprised', label: 'Surprised' },
  { id: 'confused', label: 'Confused' },
  { id: 'sad', label: 'Sad' },
  { id: 'angry', label: 'Angry' },
  { id: 'serious', label: 'Serious' },
];

interface FacialExpressionsProps {
  activeExpression: FacialExpressionName | 'auto';
  currentInferredExpression?: FacialExpressionName;
  onSelect: (expr: FacialExpressionName | 'auto') => void;
  highContrast: boolean;
}

export function FacialExpressions({
  activeExpression,
  currentInferredExpression,
  onSelect,
  highContrast,
}: FacialExpressionsProps) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
      <span className="inline-flex items-center gap-1 font-medium opacity-80">
        <Smile className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
        Expression:
      </span>

      <button
        type="button"
        aria-pressed={activeExpression === 'auto'}
        onClick={() => onSelect('auto')}
        className={`rounded-md border px-2 py-0.5 font-semibold transition ${
          activeExpression === 'auto'
            ? 'border-blue-600 bg-blue-600 text-white'
            : highContrast
              ? 'border-slate-700 bg-slate-800 text-slate-300'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
        }`}
      >
        Auto ({currentInferredExpression ?? 'neutral'})
      </button>

      {EXPRESSION_OPTIONS.map((opt) => {
        const selected = activeExpression === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onSelect(opt.id)}
            className={`rounded-md border px-2 py-0.5 font-medium transition ${
              selected
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : highContrast
                  ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
