import type { Language } from '@shared/constants';
import { Logo } from '../../components/Logo';

export function MessageScreen({ message, actionLabel, onAction }: { lang: Language; message: string; actionLabel: string; onAction: () => void }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo size="md" />
      <p className="text-xl font-semibold">{message}</p>
      <button className="btn btn-primary" onClick={onAction}>
        {actionLabel}
      </button>
    </div>
  );
}
