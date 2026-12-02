import { BrainCircuit, Hand, Home, MessageSquare, Settings } from 'lucide-react';
import type { AppPage } from '../types/signai';

interface NavbarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  cameraActive: boolean;
  highContrast: boolean;
}

export function Navbar({ currentPage, onNavigate, cameraActive, highContrast }: NavbarProps) {
  const navItems: Array<{ id: AppPage; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'chat', label: 'Communication', icon: MessageSquare },
    { id: 'training', label: 'Training Lab', icon: BrainCircuit },
    { id: 'settings', label: 'Accessibility', icon: Settings },
  ];

  return (
    <header
      className={`border-b ${
        highContrast ? 'border-slate-700 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-900'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 rounded-lg text-left"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Hand className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-base font-bold leading-tight">SignAI</span>
            <span className={`block text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
              Two-Hand AI ASL Platform
            </span>
          </span>
        </button>

        <div className="flex items-center gap-2">
          {cameraActive && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
            >
              <span className="h-2 w-2 rounded-full bg-white" aria-hidden="true" />
              Camera Active (Local Only)
            </span>
          )}

          <nav aria-label="Primary navigation" className="flex flex-wrap items-center gap-1">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = currentPage === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onNavigate(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-blue-600 text-white'
                      : highContrast
                        ? 'text-slate-200 hover:bg-slate-800'
                        : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>
    </header>
  );
}
