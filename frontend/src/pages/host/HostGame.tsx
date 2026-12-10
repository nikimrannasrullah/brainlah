import { AnimatePresence, motion } from 'framer-motion';
import { Flag, Pause, SkipForward } from 'lucide-react';
import { useState, type MutableRefObject } from 'react';
import type { HostRoomView } from '@shared/types';
import { ConfirmDialog } from '../../components/Modal';
import { Logo } from '../../components/Logo';
import { useCountdown } from '../../hooks/useCountdown';
import { useT } from '../../hooks/useLang';
import { emitAck } from '../../sockets/socket';
import { HostFinal } from './HostFinal';
import { HostLobby } from './HostLobby';
import { HostQuestion } from './HostQuestion';
import { HostReveal } from './HostReveal';
import { SoundControl } from '../../components/SoundControl';

export function HostGame({ view, offsetRef, onLeave }: { view: HostRoomView; offsetRef: MutableRefObject<number>; onLeave: () => void }) {
  const { t, te } = useT(view.settings.language);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phaseRemaining = useCountdown(view.phaseEndsAt, offsetRef);

  const act = async (event: string, payload?: unknown) => {
    setError(null);
    const res = await emitAck(event, payload);
    if (!res.ok) setError(te(res.code, res.error));
    return res;
  };

  if (view.state === 'WAITING_FOR_PLAYERS') {
    return <HostLobby view={view} act={act} error={error} onLeave={onLeave} />;
  }
  if (view.state === 'FINAL_RESULTS' || view.state === 'FINISHED') {
    return <HostFinal view={view} act={act} onLeave={onLeave} />;
  }

  const canSkip = ['STARTING', 'ANSWER_REVEAL', 'LEADERBOARD'].includes(view.state);

  return (
    <div className="flex min-h-full flex-col">
      {/* Top bar */}
      <header className="flex items-center justify-between gap-4 px-6 py-4 lg:px-10">
        <Logo size="sm" />
        <div className="flex items-center gap-3">
          <span className="chip">
            <span className="text-muted">{t('roomCode')}</span>
            <span className="font-black tracking-widest">{view.code}</span>
          </span>
          {view.phaseEndsAt && canSkip && (
            <span className="chip tabular text-muted">{t('continuingIn', { s: Math.ceil(phaseRemaining / 1000) })}</span>
          )}
          <button className="btn btn-secondary py-2" onClick={() => act('host_next')} disabled={!canSkip}>
            <SkipForward size={18} /> {t('next')}
          </button>
          <SoundControl lang={view.settings.language} />
          <button className="btn btn-ghost py-2" onClick={() => setConfirmEnd(true)} aria-label={t('endGame')}>
            <Flag size={18} />
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col px-6 pb-8 lg:px-10">
        <AnimatePresence mode="wait">
          {view.state === 'STARTING' && (
            <motion.div
              key="starting"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-1 flex-col items-center justify-center gap-6"
            >
              <p className="label text-xl">{t(view.settings.mode === 'CLASSIC' ? 'modeCLASSIC' : 'modeTRUE_FALSE_CHALLENGE')}</p>
              <h1 className="text-gradient text-7xl font-black md:text-8xl">{t('getReady')}</h1>
              {view.phaseEndsAt && (
                <motion.div
                  key={Math.ceil(phaseRemaining / 1000)}
                  initial={{ scale: 1.4, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="tabular text-9xl font-black text-cyan"
                >
                  {Math.max(1, Math.ceil(phaseRemaining / 1000))}
                </motion.div>
              )}
              {view.warning && <p className="text-warning">{view.warning}</p>}
            </motion.div>
          )}
          {(view.state === 'QUESTION_ACTIVE' || view.state === 'QUESTION_LOCKED') && view.question && (
            <HostQuestion key={`q${view.question.index}`} view={view} offsetRef={offsetRef} />
          )}
          {(view.state === 'ANSWER_REVEAL' || view.state === 'LEADERBOARD') && view.question && (
            <HostReveal key={`r${view.question.index}-${view.state}`} view={view} />
          )}
        </AnimatePresence>
        {error && <p className="mt-4 text-center font-semibold text-error">{error}</p>}
      </main>

      {view.paused && (
        <div className="fixed inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-warning py-2 font-bold text-navy">
          <Pause size={18} /> {t('paused')}
        </div>
      )}

      <ConfirmDialog
        open={confirmEnd}
        message={t('endGameConfirm')}
        confirmLabel={t('endGame')}
        cancelLabel={t('cancel')}
        danger
        onCancel={() => setConfirmEnd(false)}
        onConfirm={() => {
          setConfirmEnd(false);
          void act('end_game');
        }}
      />
    </div>
  );
}
