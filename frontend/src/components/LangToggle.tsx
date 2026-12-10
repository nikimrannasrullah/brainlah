import type { Language } from '@shared/constants';

export function LangToggle({ value, onChange, disabled }: { value: Language; onChange: (l: Language) => void; disabled?: boolean }) {
  return (
    <div className="inline-flex rounded-xl bg-surface p-1" role="radiogroup" aria-label="Language">
      {(['en', 'ms'] as const).map((l) => (
        <button
          key={l}
          role="radio"
          aria-checked={value === l}
          disabled={disabled}
          onClick={() => onChange(l)}
          className={`rounded-lg px-3 py-1.5 text-sm font-bold transition ${value === l ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}
        >
          {l === 'en' ? 'EN' : 'BM'}
        </button>
      ))}
    </div>
  );
}
