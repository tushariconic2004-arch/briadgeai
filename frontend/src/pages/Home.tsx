import { ArrowRight, Camera, MessageSquareText, ShieldCheck, Sparkles } from 'lucide-react';
import type { AppPage } from '../types/signai';

interface HomeProps {
  onStartChat: () => void;
  onNavigate: (page: AppPage) => void;
  highContrast: boolean;
}

export function Home({ onStartChat, onNavigate, highContrast }: HomeProps) {
  const highlights = [
    {
      icon: Camera,
      title: 'Local-First Webcam',
      body: 'Start and stop your camera anytime. Video stays in your browser and is never uploaded by default.',
    },
    {
      icon: Sparkles,
      title: 'AI Knowledge Assistant',
      body: 'Review and edit recognised signs or type directly, then receive clear answers with Plain English support.',
    },
    {
      icon: MessageSquareText,
      title: 'Two-Way Accessibility',
      body: 'Designed for Combined (Text + ASL Avatar), Text Only, or Sign Only output plus optional speech.',
    },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <section
        className={`rounded-3xl border p-8 sm:p-10 ${
          highContrast ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white shadow-sm'
        }`}
      >
        <p className="inline-flex items-center gap-1.5 rounded-full bg-blue-600/10 px-3 py-1 text-xs font-semibold text-blue-600">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Phase 1–2 Foundation Ready
        </p>

        <h1 className="mt-4 max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
          SignAI — Two-Way Sign Language Communication &amp; Knowledge Assistant
        </h1>

        <p
          className={`mt-4 max-w-2xl text-base leading-relaxed ${
            highContrast ? 'text-slate-300' : 'text-slate-600'
          }`}
        >
          Ask questions by signing in front of your camera or typing, edit recognised text before sending,
          and receive answers in readable English alongside an animated 3D ASL avatar.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onStartChat}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Open Communication Workspace
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('training')}
            className={`rounded-xl border px-5 py-3 text-sm font-semibold ${
              highContrast
                ? 'border-slate-600 text-slate-100 hover:bg-slate-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Open Training Lab
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className={`rounded-xl border px-5 py-3 text-sm font-semibold ${
              highContrast
                ? 'border-slate-600 text-slate-100 hover:bg-slate-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Accessibility Settings
          </button>
        </div>
      </section>

      <section aria-label="Core capabilities" className="mt-8 grid gap-4 md:grid-cols-3">
        {highlights.map(({ icon: Icon, title, body }) => (
          <article
            key={title}
            className={`rounded-2xl border p-6 ${
              highContrast ? 'border-slate-700 bg-slate-900' : 'border-slate-200 bg-white shadow-sm'
            }`}
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">{title}</h2>
            <p className={`mt-2 text-sm leading-relaxed ${highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
              {body}
            </p>
          </article>
        ))}
      </section>
    </main>
  );
}
