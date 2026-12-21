import { useState, type FormEvent } from 'react';
import { Bot, CheckCircle2, Cpu, KeyRound, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { AiConfigStatus, AiEnginePreference } from '../types/signai';

interface AIStatusProps {
  aiConfig: AiConfigStatus | null;
  backendOnline: boolean;
  aiEngine: AiEnginePreference;
  onChangeEngine: (engine: AiEnginePreference) => void;
  lastUsedModel: string | null;
  onConfigureKey: (
    apiKey: string,
    model?: string,
    baseUrl?: string,
  ) => Promise<AiConfigStatus & { verified?: boolean; detail?: string }>;
  onNewChat: () => void;
  onClearChat: () => void;
  hasMessages: boolean;
  highContrast: boolean;
}

export function AIStatus({
  aiConfig,
  backendOnline,
  aiEngine,
  onChangeEngine,
  lastUsedModel,
  onConfigureKey,
  onNewChat,
  onClearChat,
  hasMessages,
  highContrast,
}: AIStatusProps) {
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [modelInput, setModelInput] = useState(aiConfig?.model || 'gpt-4.1-mini');
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) return;
    setSaving(true);
    setSaveErr(null);
    setSaveSuccess(null);
    try {
      const res = await onConfigureKey(apiKeyInput.trim(), modelInput);
      setApiKeyInput('');
      setShowKeyForm(false);
      setSaveSuccess(res.detail || 'OpenAI API key verified and connected!');
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Unable to verify or save key.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2 border-b border-slate-200/70 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold">SignAI Assistant</h2>
              {!backendOnline ? (
                <span
                  title="Running standalone in browser — start backend for OpenAI & saved DB history"
                  className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-600"
                >
                  <Sparkles className="h-3 w-3" />
                  Browser Offline Mini
                </span>
              ) : aiEngine === 'local' || lastUsedModel === 'signai-mini-local' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2 py-0.5 text-[11px] font-semibold text-cyan-600">
                  <Cpu className="h-3 w-3" />
                  SignAI Mini (Local)
                </span>
              ) : aiConfig?.configured ? (
                <button
                  type="button"
                  onClick={() => setShowKeyForm((p) => !p)}
                  title="Update OpenAI API key or model"
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-600/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 hover:bg-emerald-600/25"
                >
                  <Sparkles className="h-3 w-3" />
                  OpenAI ({aiConfig.model})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowKeyForm((p) => !p)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/30"
                >
                  <KeyRound className="h-3 w-3" />
                  Configure OpenAI Key
                </button>
              )}

              <div
                role="group"
                aria-label="AI model engine"
                className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                  highContrast ? 'border-slate-700 bg-slate-950' : 'border-slate-200 bg-slate-50'
                }`}
              >
                {([
                  { id: 'auto', label: 'Auto' },
                  { id: 'local', label: 'Mini Local' },
                  { id: 'openai', label: 'OpenAI' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={aiEngine === opt.id}
                    onClick={() => onChangeEngine(opt.id)}
                    className={`rounded-md px-1.5 py-0.5 font-semibold ${
                      aiEngine === opt.id
                        ? 'bg-indigo-600 text-white'
                        : highContrast
                          ? 'text-slate-300'
                          : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <p className={`text-xs ${highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
              Shared context across Sign, Voice, and Text modes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onNewChat}
            className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Chat
          </button>

          {hasMessages && (
            <button
              type="button"
              onClick={onClearChat}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium ${
                highContrast
                  ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          )}
        </div>
      </div>

      {saveSuccess && (
        <div className="flex items-center gap-1.5 rounded-lg bg-emerald-600/15 px-3 py-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{saveSuccess}</span>
        </div>
      )}

      {backendOnline && (!aiConfig?.configured || showKeyForm) && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className={`flex flex-wrap items-center gap-2 rounded-xl border p-2.5 text-xs ${
            highContrast ? 'border-slate-700 bg-slate-950' : 'border-amber-300/70 bg-amber-50/70'
          }`}
        >
          <KeyRound className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="Paste OpenAI API key (sk-...) — saved only to backend/.env"
            className={`min-w-48 flex-1 rounded-lg border px-2.5 py-1.5 text-xs ${
              highContrast ? 'border-slate-600 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900'
            }`}
          />
          <select
            value={modelInput}
            onChange={(e) => setModelInput(e.target.value)}
            aria-label="OpenAI model"
            className={`rounded-lg border px-2 py-1.5 text-xs ${
              highContrast ? 'border-slate-600 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900'
            }`}
          >
            <option value="gpt-4.1-mini">gpt-4.1-mini</option>
            <option value="gpt-4.1">gpt-4.1</option>
            <option value="gpt-4o-mini">gpt-4o-mini</option>
          </select>
          <button
            type="submit"
            disabled={saving || !apiKeyInput.trim()}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Verifying…' : 'Verify & Save'}
          </button>
          {saveErr && <p className="w-full text-xs font-medium text-rose-600">{saveErr}</p>}
        </form>
      )}
    </div>
  );
}
