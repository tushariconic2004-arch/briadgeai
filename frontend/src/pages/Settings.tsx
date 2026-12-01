import type { AccessibilitySettings, OutputMode } from '../types/signai';

interface SettingsProps {
  settings: AccessibilitySettings;
  onUpdate: (patch: Partial<AccessibilitySettings>) => void;
  onReset: () => void;
}

export function Settings({ settings, onUpdate, onReset }: SettingsProps) {
  const cardClass = `rounded-2xl border p-5 ${
    settings.highContrast ? 'border-slate-700 bg-slate-900 text-white' : 'border-slate-200 bg-white shadow-sm'
  }`;

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-bold">Accessibility &amp; Display Settings</h1>
        <p className={`mt-1 text-sm ${settings.highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
          Preferences are saved locally in your browser (no account required in v1).
        </p>
      </header>

      <section className={cardClass}>
        <h2 className="text-base font-semibold">Output &amp; Comprehension</h2>

        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="output-mode-select" className="block text-sm font-medium">
              Default Response Mode
            </label>
            <select
              id="output-mode-select"
              value={settings.outputMode}
              onChange={(e) => onUpdate({ outputMode: e.target.value as OutputMode })}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm ${
                settings.highContrast ? 'border-slate-600 bg-slate-950 text-white' : 'border-slate-300 bg-white'
              }`}
            >
              <option value="combined">Combined (English Text + ASL Avatar)</option>
              <option value="text">Text Only</option>
              <option value="sign">Sign Only</option>
            </select>
          </div>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.plainEnglish}
              onChange={(e) => onUpdate({ plainEnglish: e.target.checked })}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="block text-sm font-medium">Plain English Assistant Replies</span>
              <span className={`block text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                Ask the AI to use concise, clear phrasing that is easier to read and translate to ASL.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.autoSpeakConfirmed}
              onChange={(e) => onUpdate({ autoSpeakConfirmed: e.target.checked })}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="block text-sm font-medium">Speak Confirmed Messages Aloud</span>
              <span className={`block text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                Uses your browser&apos;s built-in speech synthesis so hearing partners can hear sent messages.
              </span>
            </span>
          </label>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-base font-semibold">Visual Contrast &amp; Text Size</h2>

        <div className="mt-4 space-y-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={(e) => onUpdate({ highContrast: e.target.checked })}
              className="mt-1 h-4 w-4 accent-blue-600"
            />
            <span>
              <span className="block text-sm font-medium">High Contrast Dark Theme</span>
              <span className={`block text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-500'}`}>
                Increases visual contrast for text, panels, and focus outlines.
              </span>
            </span>
          </label>

          <div>
            <span className="block text-sm font-medium">Message Text Size</span>
            <div className="mt-2 flex gap-2">
              {(['normal', 'large'] as const).map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={settings.textScale === size}
                  onClick={() => onUpdate({ textScale: size })}
                  className={`rounded-xl border px-4 py-2 text-sm font-medium capitalize ${
                    settings.textScale === size
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : settings.highContrast
                        ? 'border-slate-600 text-slate-200'
                        : 'border-slate-300 text-slate-700'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Privacy and camera permissions" className={cardClass}>
        <h2 className="text-base font-semibold">Privacy &amp; Camera Data Notice</h2>
        <ul className={`mt-3 list-disc space-y-1.5 pl-5 text-xs ${settings.highContrast ? 'text-slate-300' : 'text-slate-600'}`}>
          <li>Camera access starts only when you click <strong>Start Camera</strong> and stops immediately when you click <strong>Stop Camera</strong>.</li>
          <li>Webcam video frames and MediaPipe hand landmarks are processed locally in your browser and are never recorded or uploaded by default.</li>
          <li>Confirmed text messages sent to the AI assistant are transmitted over HTTPS/HTTP to your configured backend without raw video.</li>
          <li>Preferences and session chat history are stored locally in your browser&apos;s <code>localStorage</code> and can be cleared anytime.</li>
        </ul>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onReset}
          className={`rounded-xl border px-4 py-2 text-sm font-medium ${
            settings.highContrast
              ? 'border-slate-600 text-slate-200 hover:bg-slate-800'
              : 'border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          Reset to Defaults
        </button>
      </div>
    </main>
  );
}
