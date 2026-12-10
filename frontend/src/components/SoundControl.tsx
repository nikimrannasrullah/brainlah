import { Music, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Language } from '@shared/constants';
import { sound } from '../audio/sound';
import { useSoundState } from '../audio/useSound';
import { useT } from '../hooks/useLang';

/** Floating sound button for the TV: music and effects toggles plus volume. */
/** `floating` pins it to the top-right corner (screens without a header). */
export function SoundControl({ lang, compact = false, floating = false }: { lang: Language; compact?: boolean; floating?: boolean }) {
  useSoundState();
  const { t } = useT(lang);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const s = sound.settings;
  const muted = (!s.music && !s.effects) || s.volume === 0;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  if (compact) {
    // Phone: one tap toggles effects.
    return (
      <button
        className="chip p-2"
        onClick={() => {
          sound.unlock();
          sound.update({ effects: !s.effects });
          if (!s.effects) sound.tap();
        }}
        aria-label={s.effects ? t('soundOff') : t('soundOn')}
        data-testid="sound-toggle"
      >
        {s.effects ? <Volume2 size={16} /> : <VolumeX size={16} />}
      </button>
    );
  }

  return (
    <div ref={ref} className={`${floating ? 'fixed top-5 right-5 z-40' : 'relative'}`}>
      {open && (
        <div className="card absolute top-full right-0 z-50 mt-2 w-64 p-4 shadow-2xl">
          <p className="label mb-3">{t('sound')}</p>
          <Toggle icon={<Music size={16} />} label={t('music')} on={s.music} onClick={() => sound.update({ music: !s.music })} />
          <Toggle icon={<Zap size={16} />} label={t('soundEffects')} on={s.effects} onClick={() => sound.update({ effects: !s.effects })} />
          <label className="mt-3 flex items-center gap-3 text-sm text-muted">
            <Volume2 size={16} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.volume}
              onChange={(e) => sound.update({ volume: Number(e.target.value) })}
              className="flex-1 accent-violet-400"
              aria-label={t('volume')}
            />
          </label>
        </div>
      )}
      <button
        className={`btn btn-secondary py-2 ${sound.blocked && !muted ? 'animate-pulse ring-2 ring-violet' : ''}`}
        onClick={() => {
          sound.unlock();
          setOpen((o) => !o);
        }}
        aria-label={t('sound')}
        title={sound.blocked && !muted ? t('clickForSound') : t('sound')}
        data-testid="sound-button"
      >
        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        {sound.blocked && !muted && <span className="pr-1 text-sm font-semibold">{t('clickForSound')}</span>}
      </button>
    </div>
  );
}

function Toggle({ icon, label, on, onClick }: { icon: React.ReactNode; label: string; on: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center justify-between py-1.5 text-sm font-semibold" aria-pressed={on}>
      <span className="flex items-center gap-2">
        {icon} {label}
      </span>
      <span className={`relative h-6 w-11 rounded-full transition ${on ? 'bg-brand' : 'bg-white/15'}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? 'left-[1.4rem]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}
