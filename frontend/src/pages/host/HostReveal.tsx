import { motion } from 'framer-motion';
import { CheckCircle2, ChevronDown, ChevronUp, Lightbulb, XCircle, MinusCircle, Trophy } from 'lucide-react';
import type { HostRoomView } from '@shared/types';
import { OPTION_STYLES } from '../../components/OptionStyles';
import { useT } from '../../hooks/useLang';

export function HostReveal({ view }: { view: HostRoomView }) {
  const q = view.question!;
  const r = view.reveal!;
  const { t } = useT(view.settings.language);

  const answerLabel =
    q.type === 'TRUE_FALSE' ? (r.correctAnswerText === 'true' ? t('trueLabel') : t('falseLabel')) : r.correctAnswerText;
  const byPlayer = new Map(r.results.map((x) => [x.playerId, x]));
  const totalAnswers = Object.values(r.optionCounts).reduce((a, b) => a + b, 0) || 1;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col gap-5">
      <div className="flex items-center gap-2">
        <span className="chip text-base">{t('questionOf', { n: q.index + 1, total: q.total })}</span>
        <span className="chip text-base">{q.categoryName}</span>
      </div>
      <h2 className="text-3xl font-bold text-ink/90 md:text-4xl">{q.text}</h2>

      <div className="grid flex-1 gap-5 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-5">
          {/* Correct answer */}
          {q.type === 'MULTIPLE_CHOICE' ? (
            <div className="grid gap-3 md:grid-cols-2">
              {q.options.map((o, i) => {
                const st = OPTION_STYLES[i];
                const isCorrect = o.id === r.correctOptionId;
                const count = r.optionCounts[o.id] ?? 0;
                return (
                  <motion.div
                    key={o.id}
                    animate={{ opacity: isCorrect ? 1 : 0.35, scale: isCorrect ? 1.02 : 1 }}
                    className={`relative flex items-center gap-3 overflow-hidden rounded-2xl px-5 py-4 ${st.bg} ${st.text} ${isCorrect ? 'ring-4 ring-success' : ''}`}
                  >
                    <st.Icon size={26} fill="currentColor" className="shrink-0" />
                    <span className="flex-1 text-2xl font-bold">{o.text}</span>
                    <span className="tabular rounded-lg bg-black/20 px-2 py-0.5 text-lg font-black">{count}</span>
                    {isCorrect && <CheckCircle2 size={30} className="shrink-0" />}
                    <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/25">
                      <div className="h-full bg-white/70" style={{ width: `${(count / totalAnswers) * 100}%` }} />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="card flex items-center gap-5 border-2 border-success/60 p-6"
            >
              <CheckCircle2 size={48} className="shrink-0 text-success" />
              <div>
                <p className="label">{t('correctAnswer')}</p>
                <p className="text-4xl font-black text-success md:text-5xl">{answerLabel}</p>
              </div>
              {q.type === 'TRUE_FALSE' && (
                <div className="ml-auto flex gap-3 text-xl font-bold">
                  <span className="chip text-base">{t('trueLabel')}: {r.optionCounts['true'] ?? 0}</span>
                  <span className="chip text-base">{t('falseLabel')}: {r.optionCounts['false'] ?? 0}</span>
                </div>
              )}
            </motion.div>
          )}

          {/* Explanation */}
          {r.explanation && (
            <div className="card flex gap-4 p-6">
              <Lightbulb className="mt-1 shrink-0 text-warning" size={28} />
              <div>
                <p className="label mb-1">{t('explanation')}</p>
                <p className="text-xl leading-relaxed md:text-2xl">{r.explanation}</p>
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <div className="card flex flex-1 items-center gap-3 p-4">
              <CheckCircle2 className="text-success" size={32} />
              <span className="tabular text-4xl font-black">{r.correctCount}</span>
              <span className="text-muted">{t('correct')}</span>
            </div>
            <div className="card flex flex-1 items-center gap-3 p-4">
              <XCircle className="text-error" size={32} />
              <span className="tabular text-4xl font-black">{r.incorrectCount}</span>
              <span className="text-muted">{t('incorrect')}</span>
            </div>
            <div className="card flex flex-1 items-center gap-3 p-4">
              <MinusCircle className="text-muted" size={32} />
              <span className="tabular text-4xl font-black">{r.unansweredCount}</span>
              <span className="text-muted">{t('noAnswer')}</span>
            </div>
          </div>
        </div>

        {/* Standings after this question: results and running totals in one list */}
        <div className="card flex max-h-[68vh] flex-col p-4">
          <div className="mb-3 flex items-center gap-2 px-1">
            <Trophy size={20} className="text-warning" />
            <h3 className="text-xl font-bold">{t('leaderboard')}</h3>
          </div>
          <div className="flex flex-col gap-1.5 overflow-y-auto pr-1">
            {view.leaderboard.map((e, i) => {
              const res = byPlayer.get(e.playerId);
              const moved = e.previousRank !== null && e.rank !== null ? e.previousRank - e.rank : 0;
              const dense = view.leaderboard.length > 12;
              return (
                <motion.div
                  layout
                  key={e.playerId}
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(i, 15) * 0.03 }}
                  className={`flex items-center gap-3 rounded-xl px-3 ${dense ? 'py-1' : 'py-2'} ${res?.correct ? 'bg-success/15' : res?.answered ? 'bg-error/10' : 'bg-white/5'}`}
                >
                  <span className={`tabular w-7 text-center font-black ${e.rank === 1 ? 'text-warning' : 'text-muted'}`}>{e.rank}</span>
                  {res?.correct ? <CheckCircle2 size={18} className="shrink-0 text-success" /> : res?.answered ? <XCircle size={18} className="shrink-0 text-error" /> : <MinusCircle size={18} className="shrink-0 text-muted" />}
                  <span className={`min-w-0 flex-1 truncate font-semibold ${dense ? 'text-base' : 'text-lg'}`}>{e.nickname}</span>
                  {(q.type === 'TEXT_INPUT' || q.type === 'NUMERIC_INPUT') && res?.answered && (
                    <span className={`max-w-[30%] truncate text-sm ${res.correct ? 'text-success' : 'text-error'}`}>{res.answerText}</span>
                  )}
                  {moved > 0 && <ChevronUp size={18} className="shrink-0 text-success" />}
                  {moved < 0 && <ChevronDown size={18} className="shrink-0 text-error" />}
                  <span className={`tabular w-14 text-right text-sm font-bold ${res?.points ? 'text-success' : 'text-muted'}`}>+{res?.points ?? 0}</span>
                  <span className={`tabular w-20 text-right font-black ${dense ? 'text-lg' : 'text-xl'}`}>{e.score.toLocaleString()}</span>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
