import { useState, type FormEvent } from 'react';
import { Send } from 'lucide-react';

interface MessageInputProps {
  onSend: (text: string) => void;
  disabled?: boolean;
  highContrast: boolean;
}

export function MessageInput({ onSend, disabled, highContrast }: MessageInputProps) {
  const [text, setText] = useState('');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText('');
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <label htmlFor="typed-message-input" className="sr-only">
        Type a message to the AI assistant
      </label>
      <input
        id="typed-message-input"
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type a question or reply here…"
        disabled={disabled}
        className={`flex-1 rounded-xl border px-4 py-2.5 text-sm ${
          highContrast
            ? 'border-slate-600 bg-slate-950 text-white placeholder:text-slate-400'
            : 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400'
        }`}
      />
      <button
        type="submit"
        disabled={!text.trim() || disabled}
        className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        <Send className="h-4 w-4" aria-hidden="true" />
        <span>Send</span>
      </button>
    </form>
  );
}
