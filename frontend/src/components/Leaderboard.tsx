import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowUp, Crown, WifiOff } from 'lucide-react';
import type { LeaderboardEntry } from '@shared/types';

const MEDAL = ['from-[#FDE68A] to-[#F59E0B]', 'from-[#E5E7EB] to-[#9CA3AF]', 'from-[#FDBA74] to-[#C2410C]'];

function Movement({ e }: { e: LeaderboardEntry }) {
  if (e.previousRank === null || e.previousRank === e.rank) return <span className="w-5" />;
  return e.rank < e.previousRank ? (
    <ArrowUp className="text-success" size={18} aria-label="moved up" />
  ) : (
    <ArrowDown className="text-error" size={18} aria-label="moved down" />
  );
}

/**
 * Animated leaderboard. Top three get prominent cards; the rest is a compact list.
 * With many players only the top `limit` rows are shown (plus a highlighted player if given).
 */
export function Leaderboard({
  entries,
  pointsLabel,
  highlightId,
  limit = 30,
  showDelta = true,
  large = false,
}: {
  entries: LeaderboardEntry[];
  pointsLabel: string;
  highlightId?: string;
  limit?: number;
  showDelta?: boolean;
  large?: boolean;
}) {
  const top3 = entries.slice(0, 3);
  let rest = entries.slice(3, limit);
  const me = highlightId ? entries.find((e) => e.playerId === highlightId) : undefined;
  const meHidden = me && !top3.includes(me) && !rest.includes(me);
  const compact = entries.length > 12;
  if (compact && large) rest = entries.slice(3, Math.min(limit, 21));

  return (
    <div className="flex w-full flex-col gap-3">
      <div className={`grid gap-3 ${large ? 'md:grid-cols-3' : ''}`}>
        <AnimatePresence initial={false}>
          {top3.map((e, i) => (
            <motion.div
              layout
              key={e.playerId}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32, delay: i * 0.05 }}
              className={`card-elevated flex items-center gap-4 ${large ? 'p-5' : 'p-3'} ${e.playerId === highlightId ? 'ring-2 ring-cyan' : ''}`}
            >
              <div className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br font-black text-[#1b1b1b] ${MEDAL[i]} ${large ? 'h-14 w-14 text-2xl' : 'h-10 w-10 text-lg'}`}>
                {e.rank === 1 ? <Crown size={large ? 28 : 20} /> : e.rank}
              </div>
              <div className="min-w-0 flex-1">
                <div className={`flex items-center gap-2 truncate font-bold ${large ? 'text-2xl' : 'text-lg'}`}>
                  <span className="truncate">{e.nickname}</span>
                  {!e.connected && <WifiOff size={16} className="shrink-0 text-muted" />}
                </div>
                {showDelta && e.lastPoints > 0 && <div className="text-sm font-semibold text-success">+{e.lastPoints} {pointsLabel}</div>}
              </div>
              <Movement e={e} />
              <div className={`tabular font-black ${large ? 'text-3xl' : 'text-xl'}`}>{e.score.toLocaleString()}</div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {rest.length > 0 && (
        <div className={`grid gap-2 ${compact ? 'sm:grid-cols-2' : ''} ${compact && large ? 'lg:grid-cols-3' : ''}`}>
          {rest.map((e) => (
            <motion.div
              layout
              key={e.playerId}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className={`flex items-center gap-3 rounded-xl bg-surface/80 px-4 py-2 ${e.playerId === highlightId ? 'ring-2 ring-cyan' : ''}`}
            >
              <span className="tabular w-7 text-right font-bold text-muted">{e.rank}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{e.nickname}</span>
              {showDelta && e.lastPoints > 0 && <span className="text-xs font-semibold text-success">+{e.lastPoints}</span>}
              <Movement e={e} />
              <span className="tabular font-bold">{e.score.toLocaleString()}</span>
            </motion.div>
          ))}
        </div>
      )}
      {meHidden && me && (
        <div className="flex items-center gap-3 rounded-xl bg-surface px-4 py-2 ring-2 ring-cyan">
          <span className="tabular w-7 text-right font-bold text-muted">{me.rank}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{me.nickname}</span>
          <span className="tabular font-bold">{me.score.toLocaleString()}</span>
        </div>
      )}
    </div>
  );
}
