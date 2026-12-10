import { motion } from 'framer-motion';
import { Crown, Home, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { Ack, HostRoomView } from '@shared/types';
import { ConfirmDialog } from '../../components/Modal';
import { Leaderboard } from '../../components/Leaderboard';
import { Logo } from '../../components/Logo';
import { useT } from '../../hooks/useLang';

const CONFETTI_COLORS = ['#8B5CF6', '#22D3EE', '#F472B6', '#FACC15', '#22C55E'];

function Confetti() {
  // Short, lightweight celebration: 40 pieces, 2.5 seconds.
  const pieces = Array.from({ length: 40 }, (_, i) => i);
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      {pieces.map((i) => (
        <motion.span
          key={i}
          className="absolute top-0 block h-3 w-2 rounded-sm"
          style={{ left: `${(i * 37) % 100}%`, backgroundColor: CONFETTI_COLORS[i % 5] }}
          initial={{ y: -20, rotate: 0, opacity: 1 }}
          animate={{ y: '105vh', rotate: 360 + i * 20, opacity: [1, 1, 0] }}
          transition={{ duration: 2.2 + (i % 5) * 0.15, delay: (i % 8) * 0.06, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}

export function HostFinal({ view, act, onLeave }: { view: HostRoomView; act: (e: string, p?: unknown) => Promise<Ack>; onLeave: () => void }) {
  const { t } = useT(view.settings.language);
  const [confirmHome, setConfirmHome] = useState(false);
  const board = view.leaderboard;
  const winners = board.filter((e) => e.rank === 1);
  const podium = [board[1], board[0], board[2]].filter(Boolean);
  const heights = ['h-40', 'h-28', 'h-20'];

  return (
    <div className="flex min-h-full flex-col items-center px-6 py-8">
      <Confetti />
      <Logo size="sm" />
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="label mt-6 text-lg">
        {t('finalResults')}
      </motion.p>
      <motion.h1
        initial={{ scale: 0.7, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 14 }}
        className="mt-2 flex items-center gap-4 text-6xl font-black md:text-7xl"
      >
        <Crown className="text-warning" size={64} />
        <span className="text-gradient">{winners.map((w) => w.nickname).join(' & ') || '-'}</span>
      </motion.h1>
      <p className="mt-2 text-xl text-muted">{t('winner')}</p>

      {/* Podium */}
      <div className="mt-8 flex items-end gap-4">
        {podium.map((e) => {
          const place = e.rank;
          const idx = board.indexOf(e);
          return (
            <motion.div
              key={e.playerId}
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 + (2 - idx) * 0.15 }}
              className="flex w-36 flex-col items-center md:w-44"
            >
              <span className="mb-2 max-w-full truncate text-xl font-bold">{e.nickname}</span>
              <span className="tabular mb-2 text-lg font-black text-cyan">{e.score.toLocaleString()}</span>
              <div
                className={`flex w-full items-start justify-center rounded-t-2xl pt-3 text-4xl font-black text-navy ${heights[idx] ?? 'h-16'} ${
                  idx === 0 ? 'bg-gradient-to-b from-[#FDE68A] to-[#F59E0B]' : idx === 1 ? 'bg-gradient-to-b from-[#E5E7EB] to-[#9CA3AF]' : 'bg-gradient-to-b from-[#FDBA74] to-[#C2410C]'
                }`}
              >
                {place}
              </div>
            </motion.div>
          );
        })}
      </div>

      <div className="mt-8 w-full max-w-5xl">
        <Leaderboard entries={board} pointsLabel={t('points')} showDelta={false} />
      </div>

      <div className="mt-8 flex gap-3">
        <button className="btn btn-primary px-8 py-4 text-lg" onClick={() => act('play_again')}>
          <RotateCcw size={20} /> {t('playAgain')}
        </button>
        <button className="btn btn-secondary px-6 py-4 text-lg" onClick={() => setConfirmHome(true)}>
          <Home size={20} /> {t('returnHome')}
        </button>
      </div>

      <ConfirmDialog
        open={confirmHome}
        message={t('closeRoomConfirm')}
        confirmLabel={t('returnHome')}
        cancelLabel={t('cancel')}
        onCancel={() => setConfirmHome(false)}
        onConfirm={async () => {
          setConfirmHome(false);
          await act('close_room');
          onLeave();
        }}
      />
    </div>
  );
}
