import { buildSingleSignReplayPlan, formatGlossMetadata } from '../services/signTranslationService';
import type { AslGlossToken, AslPlan } from '../types/signai';

interface GestureTimelineProps {
  plan?: AslPlan;
  activeTokenIndex: number;
  activeSubLabel: string | null;
  onReplayToken: (plan: AslPlan, subtitle: string) => void;
  highContrast: boolean;
}

export function GestureTimeline({
  plan,
  activeTokenIndex,
  activeSubLabel,
  onReplayToken,
  highContrast,
}: GestureTimelineProps) {
  const glosses = plan?.glosses ?? [];
  if (glosses.length === 0) return null;

  const activeToken: AslGlossToken | undefined = glosses[activeTokenIndex] ?? glosses[0];
  const metadata = formatGlossMetadata(activeToken);

  return (
    <div className="mt-2.5 space-y-1.5">
      {plan?.asl_structure && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className={highContrast ? 'text-slate-300' : 'text-slate-600'}>
            <strong>ASL Grammar:</strong> {plan.asl_structure}
          </span>
          {metadata && (
            <span className={highContrast ? 'text-cyan-300' : 'text-blue-700'}>
              {metadata}
            </span>
          )}
        </div>
      )}

      <div
        aria-live="polite"
        aria-label="Interactive sign timeline — click any token to replay"
        className="flex flex-wrap items-center gap-1.5"
      >
        {glosses.map((token, idx) => {
          const active = idx === activeTokenIndex;
          return (
            <button
              key={`${token.id}-${idx}`}
              type="button"
              title={`Click to replay ${token.label}`}
              onClick={() => {
                const single = buildSingleSignReplayPlan(token);
                onReplayToken(single.plan, single.subtitle);
              }}
              className={`rounded-lg px-2 py-0.5 text-xs font-semibold transition ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : highContrast
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-100 text-slate-700 hover:bg-blue-50 hover:text-blue-700'
              }`}
            >
              {active && activeSubLabel ? activeSubLabel : token.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
