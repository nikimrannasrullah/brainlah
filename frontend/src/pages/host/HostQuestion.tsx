import { motion } from 'framer-motion';
import { Check, Hash, Keyboard, Users } from 'lucide-react';
import type { MutableRefObject } from 'react';
import type { HostRoomView } from '@shared/types';
import { CountdownRing } from '../../components/CountdownRing';
import { OPTION_STYLES } from '../../components/OptionStyles';
import { useCountdown } from '../../hooks/useCountdown';
import { useT } from '../../hooks/useLang';

const DIFF_COLOR: Record<string, string> = { EASY: 'text-success', NORMAL: 'text-cyan', HARD: 'text-warning', EXPERT: 'text-pink' };

export function HostQuestion({ view, offsetRef }: { view: HostRoomView; offsetRef: MutableRefObject<number> }) {
  const q = view.question!;
  const { t } = useT(view.settings.language);
  const remaining = useCountdown(view.state === 'QUESTION_ACTIVE' ? q.deadline : null, offsetRef);
  const locked = view.state === 'QUESTION_LOCKED';
  const allAnswered = view.answeredCount >= view.rosterCount && view.rosterCount > 0;
  const textSize = q.text.length > 140 ? 'text-3xl md:text-4xl' : q.text.length > 80 ? 'text-4xl md:text-5xl' : 'text-5xl md:text-6xl';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.25 }}
      className="flex flex-1 flex-col gap-6"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip text-base">{t('questionOf', { n: q.index + 1, total: q.total })}</span>
          <span className="chip text-base">{q.categoryName}</span>
          <span className={`chip text-base ${DIFF_COLOR[q.difficulty]}`}>{t(q.difficulty)}</span>
        </div>
        <div className="flex items-center gap-2 text-2xl font-bold" data-testid="answered-count">
          <Users className="text-violet" />
          <span className="tabular">
            {view.answeredCount} / {view.rosterCount}
          </span>
          <span className="text-base font-semibold text-muted uppercase">{t('answered')}</span>
        </div>
      </div>

      <div className="card relative flex flex-1 flex-col items-center justify-center gap-6 px-8 py-10 text-center">
        <div className="absolute top-5 right-5">
          {locked ? (
            <div className="grid h-[110px] w-[110px] place-items-center rounded-full bg-elevated">
              <Check size={48} className="text-cyan" />
            </div>
          ) : (
            <CountdownRing remainingMs={remaining} totalMs={q.timeLimit * 1000} size={110} />
          )}
        </div>
        {q.imageReference && (
          <img src={q.imageReference} alt="" className="h-[30vh] max-w-full rounded-2xl object-contain shadow-xl ring-1 ring-white/20" />
        )}
        <h1 className={`max-w-5xl px-24 font-extrabold leading-tight ${textSize}`} data-testid="question-text">
          {q.text}
        </h1>
        {locked && (
          <motion.p initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-3xl font-black text-cyan">
            {allAnswered ? t('everyoneAnswered') : t('timesUp')}
          </motion.p>
        )}
      </div>

      {q.type === 'MULTIPLE_CHOICE' && (
        <div className="grid gap-4 md:grid-cols-2">
          {q.options.map((o, i) => {
            const st = OPTION_STYLES[i];
            return (
              <motion.div
                key={o.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 * i }}
                className={`flex items-center gap-4 rounded-2xl px-6 py-5 ${st.bg} ${st.text}`}
              >
                <st.Icon size={32} fill="currentColor" className="shrink-0 opacity-90" />
                <span className="text-2xl font-bold md:text-3xl">{o.text}</span>
              </motion.div>
            );
          })}
        </div>
      )}
      {q.type === 'TRUE_FALSE' && (
        <div className="grid grid-cols-2 gap-4">
          <div className="rounded-2xl bg-success/90 py-6 text-center text-4xl font-black text-navy">{t('trueLabel')}</div>
          <div className="rounded-2xl bg-error/90 py-6 text-center text-4xl font-black text-navy">{t('falseLabel')}</div>
        </div>
      )}
      {(q.type === 'TEXT_INPUT' || q.type === 'NUMERIC_INPUT') && (
        <div className="flex items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-cyan/40 py-6 text-3xl font-black text-cyan uppercase">
          {q.type === 'TEXT_INPUT' ? <Keyboard size={36} /> : <Hash size={36} />}
          {q.type === 'TEXT_INPUT' ? t('typeOnPhone') : t('enterNumberOnPhone')}
        </div>
      )}
    </motion.div>
  );
}
