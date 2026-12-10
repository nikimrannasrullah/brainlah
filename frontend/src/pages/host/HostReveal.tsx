import { motion } from 'framer-motion';
import { CheckCircle2, Lightbulb, XCircle, MinusCircle } from 'lucide-react';
import type { HostRoomView } from '@shared/types';
import { Leaderboard } from '../../components/Leaderboard';
import { OPTION_STYLES } from '../../components/OptionStyles';
import { useT } from '../../hooks/useLang';

export function HostReveal({ view }: { view: HostRoomView }) {
  const q = view.question!;
  const r = view.reveal!;
  const { t } = useT(view.settings.language);

  if (view.state === 'LEADERBOARD') {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6">
        <div className="flex items-end justify-between">
          <h1 className="text-5xl font-black">{t('leaderboard')}</h1>
          <span className="chip text-base">{t('questionOf', { n: q.index + 1, total: q.total })}</span>
        </div>
        <Leaderboard entries={view.leaderboard} pointsLabel={t('points')} large />
      </motion.div>
    );
  }

  const answerLabel =
    q.type === 'TRUE_FALSE' ? (r.correctAnswerText === 'true' ? t('trueLabel') : t('falseLabel')) : r.correctAnswerText;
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

        {/* Individual results */}
        <div className="card flex max-h-[60vh] flex-col gap-2 overflow-y-auto p-4">
          {r.results.map((p, i) => (
            <motion.div
              key={p.playerId}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(i, 15) * 0.03 }}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 ${p.correct ? 'bg-success/15' : p.answered ? 'bg-error/10' : 'bg-white/5'}`}
            >
              {p.correct ? <CheckCircle2 size={20} className="text-success" /> : p.answered ? <XCircle size={20} className="text-error" /> : <MinusCircle size={20} className="text-muted" />}
              <span className="min-w-0 flex-1 truncate text-lg font-semibold">{p.nickname}</span>
              {(q.type === 'TEXT_INPUT' || q.type === 'NUMERIC_INPUT') && p.answered && (
                <span className={`max-w-[40%] truncate text-sm ${p.correct ? 'text-success' : 'text-error'}`}>{p.answerText}</span>
              )}
              <span className={`tabular font-black ${p.points ? 'text-success' : 'text-muted'}`}>+{p.points}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
