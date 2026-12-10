import { Delete, Send } from 'lucide-react';

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.'];
const EXTRA = ['/', '%', ' '];

/**
 * On-screen number pad. Works the same on iPhone and Android (the native numeric keyboard
 * often lacks minus or slash). A physical keyboard also works on desktops.
 */
export function NumericKeypad({
  value,
  onChange,
  onSubmit,
  submitLabel,
  placeholder,
  help,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  submitLabel: string;
  placeholder: string;
  help: string;
}) {
  const press = (k: string) => {
    if (value.length >= 20) return;
    onChange(value + k);
  };
  return (
    <div className="mt-auto flex flex-col gap-3">
      <input
        className="input tabular py-4 text-center text-3xl font-black"
        value={value}
        placeholder={placeholder}
        inputMode="none"
        autoComplete="off"
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.,\-/% ]/g, '').slice(0, 20))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onSubmit();
          }
        }}
        data-testid="numeric-answer"
        aria-label={placeholder}
      />
      <p className="text-center text-xs text-muted">{help}</p>
      <div className="grid grid-cols-3 gap-2">
        {KEYS.map((k) => (
          <button key={k} type="button" onClick={() => press(k)} className="h-14 rounded-xl bg-elevated text-2xl font-bold active:scale-95 active:bg-brand/40" data-testid={`key-${k}`}>
            {k === '-' ? '−' : k}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {EXTRA.map((k) => (
          <button key={k} type="button" onClick={() => press(k)} className="h-12 rounded-xl bg-surface text-xl font-bold text-muted active:scale-95">
            {k === ' ' ? '␣' : k}
          </button>
        ))}
        <button type="button" onClick={() => onChange(value.slice(0, -1))} className="grid h-12 place-items-center rounded-xl bg-surface text-muted active:scale-95" aria-label="Delete">
          <Delete size={22} />
        </button>
      </div>
      <button type="button" className="btn btn-primary py-4 text-xl" onClick={onSubmit} disabled={!value.trim()} data-testid="submit-answer">
        <Send size={20} /> {submitLabel}
      </button>
    </div>
  );
}
