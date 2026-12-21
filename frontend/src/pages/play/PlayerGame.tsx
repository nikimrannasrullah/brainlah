import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Crown, Layers, LogOut, MinusCircle, Pause, Play, Send, Settings, Timer, Trophy, Tv, XCircle } from 'lucide-react';
import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { MIN_PLAYERS_TO_START, TEXT_ANSWER_MAX_LENGTH, type GameMode } from '@shared/constants';
import { parseNumericAnswer } from '@shared/numeric';
import type { CategoryInfo, PlayerRoomView, RoomSettings } from '@shared/types';
import { TimerBar } from '../../components/CountdownRing';
import { ConfirmDialog } from '../../components/Modal';
import { OPTION_STYLES } from '../../components/OptionStyles';
import { useCountdown } from '../../hooks/useCountdown';
import { useT } from '../../hooks/useLang';
import { emitAck } from '../../sockets/socket';
import { api } from '../../services/api';
import { SettingsModal } from '../host/SettingsModal';
import type { StringKey } from '../../i18n/strings';
import { NumericKeypad } from './NumericKeypad';
import { SoundControl } from '../../components/SoundControl';
import { sound } from '../../audio/sound';

export function PlayerGame({
  view,
  offsetRef,
  onLeave,
  connected,
}: {
  view: PlayerRoomView;
  offsetRef: MutableRefObject<number>;
  onLeave: () => void;
  connected: boolean;
}) {
  const { t } = useT(view.settings.language);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const me = view.me;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${connected ? 'bg-success' : 'bg-warning'}`} aria-label={connected ? t('connected') : t('reconnecting')} />
          <span className="truncate font-bold">{me.nickname}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="chip tabular">{me.score.toLocaleString()} {t('points')}</span>
          <span className="chip font-black tracking-widest">{view.code}</span>
          <SoundControl lang={view.settings.language} compact />
        </div>
      </header>

      {view.paused && (
        <div className="mx-4 flex items-center gap-2 rounded-xl bg-warning/15 px-3 py-2 text-sm font-semibold text-warning">
          <Pause size={16} /> {t('hostAway')}
        </div>
      )}

      <main className="flex flex-1 flex-col px-4 pt-2 pb-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${view.state}-${view.question?.index ?? 'x'}-${view.gameNumber}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.18 }}
            className="flex flex-1 flex-col"
          >
            <Screen view={view} offsetRef={offsetRef} onLeaveRequest={() => setConfirmLeave(true)} />
          </motion.div>
        </AnimatePresence>
      </main>

      <ConfirmDialog
        open={confirmLeave}
        message={t('leaveConfirm')}
        confirmLabel={t('leaveRoom')}
        cancelLabel={t('cancel')}
        danger
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          onLeave();
        }}
      />
    </div>
  );
}

function Screen({ view, offsetRef, onLeaveRequest }: { view: PlayerRoomView; offsetRef: MutableRefObject<number>; onLeaveRequest: () => void }) {
  const { t } = useT(view.settings.language);
  switch (view.state) {
    case 'WAITING_FOR_PLAYERS':
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <motion.div
            initial={{ scale: 0.6 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 14 }}
            className="grid h-24 w-24 place-items-center rounded-full bg-success/20"
          >
            <CheckCircle2 size={56} className="text-success" />
          </motion.div>
          <div>
            <h1 className="text-3xl font-black">{t('youAreIn')}</h1>
            <p className="mt-2 text-2xl font-bold text-violet">{view.me.nickname}</p>
          </div>
          <div className="card w-full p-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted">{t('roomCode')}</span>
              <span className="font-black tracking-widest">{view.code}</span>
            </div>
            <div className="mt-2 flex justify-between text-sm">
              <span className="text-muted">{t('players')}</span>
              <span className="font-bold">{view.players.length} / {view.settings.maxPlayers}</span>
            </div>
          </div>
          {view.me.isLeader ? (
            <LeaderControls view={view} />
          ) : (
            <WaitingLine view={view} />
          )}
          <button className="btn btn-ghost text-sm" onClick={onLeaveRequest}>
            <LogOut size={16} /> {t('leaveRoom')}
          </button>
        </div>
      );
    case 'STARTING':
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <h1 className="text-gradient text-5xl font-black">{t('getReady')}</h1>
          <p className="flex items-center gap-2 text-lg text-muted">
            <Tv size={20} /> {t('lookAtScreen')}
          </p>
        </div>
      );
    case 'QUESTION_ACTIVE':
      return <AnswerScreen view={view} offsetRef={offsetRef} />;
    case 'QUESTION_LOCKED':
      return (
        <StatusCard
          icon={<CheckCircle2 size={56} className="text-cyan" />}
          title={t('questionCompleted')}
          subtitle={view.myAnswer.submitted ? `${t('yourAnswer')}: ${answerLabel(view, view.myAnswer.answerText, t)}` : t('youDidNotAnswer')}
        />
      );
    case 'ANSWER_REVEAL':
    case 'LEADERBOARD':
      return <ResultScreen view={view} />;
    case 'FINAL_RESULTS':
    case 'FINISHED':
      return <FinalScreen view={view} />;
    default:
      return null;
  }
}

function answerLabel(view: PlayerRoomView, text: string | null, t: ReturnType<typeof useT>['t']): string {
  if (!text) return '';
  if (view.question?.type === 'TRUE_FALSE') return text === 'true' ? t('trueLabel') : t('falseLabel');
  return text;
}

function StatusCard({ icon, title, subtitle, children }: { icon: React.ReactNode; title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 15 }}>
        {icon}
      </motion.div>
      <h1 className="text-3xl font-black">{title}</h1>
      {subtitle && <p className="text-lg break-words text-muted">{subtitle}</p>}
      {children}
    </div>
  );
}

function AnswerScreen({ view, offsetRef }: { view: PlayerRoomView; offsetRef: MutableRefObject<number> }) {
  const q = view.question!;
  const { t, te } = useT(view.settings.language);
  const remaining = useCountdown(q.deadline, offsetRef);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const submitted = view.myAnswer.submitted;

  useEffect(() => {
    if (q.type === 'TEXT_INPUT') inputRef.current?.focus();
  }, [q.type]);

  const submit = async (answer: string) => {
    if (submitted || pending !== null) return;
    if (!answer.trim()) return setError(t('emptyAnswer'));
    if (q.type === 'NUMERIC_INPUT' && !parseNumericAnswer(answer)) return setError(t('invalidNumber'));
    setPending(answer);
    setError(null);
    sound.tap();
    if (navigator.vibrate) navigator.vibrate(30);
    const res = await emitAck('submit_answer', { questionIndex: q.index, answer });
    if (!res.ok) {
      setPending(null);
      setError(te(res.code, res.error));
    }
  };

  if (!view.me.inRoster) {
    return <StatusCard icon={<Clock size={56} className="text-warning" />} title={t('lookAtScreen')} subtitle={t('joinedLate')} />;
  }

  if (submitted || pending !== null) {
    const shown = view.myAnswer.answerText ?? (q.type === 'MULTIPLE_CHOICE' ? q.options.find((o) => o.id === pending)?.text ?? '' : pending);
    return (
      <StatusCard icon={<Send size={52} className="text-violet" />} title={t('answerSubmitted')} subtitle={`${t('yourAnswer')}: ${answerLabel(view, shown, t)}`}>
        <p className="flex items-center gap-2 text-muted">
          <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.4 }} className="h-2 w-2 rounded-full bg-cyan" />
          {t('waitingForOthers')}
        </p>
        <div className="w-full max-w-xs">
          <TimerBar remainingMs={remaining} totalMs={q.timeLimit * 1000} />
          <p className="tabular mt-1 text-sm text-muted">{Math.ceil(remaining / 1000)}s</p>
        </div>
      </StatusCard>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="text-xs font-bold text-muted uppercase">
          {q.index + 1}/{q.total}
        </span>
        <div className="flex-1">
          <TimerBar remainingMs={remaining} totalMs={q.timeLimit * 1000} />
        </div>
        <span className="tabular w-8 text-right font-black">{Math.ceil(remaining / 1000)}</span>
      </div>
      <h2 className="text-xl leading-snug font-bold" data-testid="player-question">{q.text}</h2>
      {q.imageReference && <img src={q.imageReference} alt="" className="mx-auto h-40 max-w-full rounded-xl object-contain ring-1 ring-white/20" />}

      {q.type === 'MULTIPLE_CHOICE' && (
        <div className="mt-auto grid flex-1 grid-cols-1 gap-3" style={{ gridAutoRows: '1fr' }}>
          {q.options.map((o, i) => {
            const st = OPTION_STYLES[i];
            return (
              <button
                key={o.id}
                onClick={() => submit(o.id)}
                className={`flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left text-lg font-bold shadow-lg transition active:scale-[0.97] ${st.bg} ${st.text}`}
                data-testid={`option-${o.id}`}
              >
                <st.Icon size={26} fill="currentColor" className="shrink-0" />
                <span className="break-words">{o.text}</span>
              </button>
            );
          })}
        </div>
      )}

      {q.type === 'TRUE_FALSE' && (
        <div className="mt-auto grid flex-1 grid-cols-1 gap-3">
          <button onClick={() => submit('true')} className="min-h-24 rounded-2xl bg-success text-3xl font-black text-navy shadow-lg active:scale-[0.97]" data-testid="option-true">
            {t('trueLabel')}
          </button>
          <button onClick={() => submit('false')} className="min-h-24 rounded-2xl bg-error text-3xl font-black text-navy shadow-lg active:scale-[0.97]" data-testid="option-false">
            {t('falseLabel')}
          </button>
        </div>
      )}

      {q.type === 'TEXT_INPUT' && (
        <form
          className="mt-auto flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(text);
          }}
        >
          <input
            ref={inputRef}
            className="input py-4 text-2xl font-semibold"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, TEXT_ANSWER_MAX_LENGTH))}
            placeholder={t('typeAnswer')}
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={TEXT_ANSWER_MAX_LENGTH}
            data-testid="text-answer"
          />
          <button type="submit" className="btn btn-primary py-4 text-xl" disabled={!text.trim()} data-testid="submit-answer">
            <Send size={20} /> {t('submit')}
          </button>
        </form>
      )}

      {q.type === 'NUMERIC_INPUT' && (
        <NumericKeypad value={text} onChange={setText} onSubmit={() => submit(text)} submitLabel={t('submit')} placeholder={t('enterNumber')} help={t('numberHelp')} />
      )}

      {error && <p className="text-center font-semibold text-error" role="alert">{error}</p>}
    </div>
  );
}

function ResultScreen({ view }: { view: PlayerRoomView }) {
  const { t } = useT(view.settings.language);
  const r = view.reveal;
  const a = view.myAnswer;
  if (!r) return null;
  const correctText = view.question?.type === 'TRUE_FALSE' ? (r.correctAnswerText === 'true' ? t('trueLabel') : t('falseLabel')) : r.correctAnswerText;
  const state = !a.submitted ? 'none' : a.correct ? 'correct' : 'wrong';
  const colors = { correct: 'bg-success/15 border-success/40', wrong: 'bg-error/10 border-error/40', none: 'bg-white/5 border-white/10' }[state];
  return (
    <div className="flex flex-1 flex-col gap-4">
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        className={`flex flex-col items-center gap-2 rounded-3xl border-2 p-6 text-center ${colors}`}
      >
        {state === 'correct' ? <CheckCircle2 size={64} className="text-success" /> : state === 'wrong' ? <XCircle size={64} className="text-error" /> : <MinusCircle size={64} className="text-muted" />}
        <h1 className="text-3xl font-black">{state === 'correct' ? t('youWereCorrect') : state === 'wrong' ? t('youWereWrong') : t('youDidNotAnswer')}</h1>
        <p className={`tabular text-4xl font-black ${a.points ? 'text-success' : 'text-muted'}`}>+{a.points ?? 0}</p>
      </motion.div>
      {state !== 'correct' && (
        <div className="card p-4">
          <p className="label">{t('correctAnswer')}</p>
          <p className="mt-1 text-2xl font-bold text-success">{correctText}</p>
          {a.submitted && (
            <p className="mt-2 text-sm text-muted">
              {t('yourAnswer')}: <span className="text-error">{answerLabel(view, a.answerText, t)}</span>
            </p>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="card p-4 text-center">
          <p className="label">{t('totalScore')}</p>
          <p className="tabular text-3xl font-black">{view.me.score.toLocaleString()}</p>
        </div>
        <div className="card p-4 text-center">
          <p className="label">{t('yourRank')}</p>
          <p className="tabular text-3xl font-black">
            #{view.me.rank ?? '-'}
            <span className="text-base text-muted"> / {view.players.length}</span>
          </p>
        </div>
      </div>
      <p className="mt-auto flex items-center justify-center gap-2 text-sm text-muted">
        <Tv size={16} /> {t('lookAtScreen')}
      </p>
    </div>
  );
}

function FinalScreen({ view }: { view: PlayerRoomView }) {
  const { t } = useT(view.settings.language);
  const top = view.leaderboard.slice(0, 3);
  const rank = view.me.rank ?? view.leaderboard.find((e) => e.playerId === view.me.id)?.rank;
  return (
    <div className="flex flex-1 flex-col items-center gap-5 text-center">
      <p className="label mt-4">{t('gameOver')}</p>
      <motion.div initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 12 }}>
        {rank === 1 ? <Crown size={72} className="text-warning" /> : <span className="text-gradient text-7xl font-black">#{rank}</span>}
      </motion.div>
      <h1 className="text-3xl font-black">{t('youFinished', { rank: rank ?? '-' })}</h1>
      <p className="tabular text-2xl font-bold text-cyan">{view.me.score.toLocaleString()} {t('points')}</p>
      <div className="card w-full p-4 text-left">
        {top.map((e) => (
          <div key={e.playerId} className={`flex items-center gap-3 rounded-lg px-2 py-2 ${e.playerId === view.me.id ? 'bg-brand/20' : ''}`}>
            <span className="w-6 font-black text-muted">{e.rank}</span>
            <span className="flex-1 truncate font-semibold">{e.nickname}</span>
            <span className="tabular font-bold">{e.score.toLocaleString()}</span>
          </div>
        ))}
      </div>
      {view.me.isLeader ? <LeaderControls view={view} again /> : <WaitingLine view={view} />}
    </div>
  );
}

function WaitingLine({ view }: { view: PlayerRoomView }) {
  const { t } = useT(view.settings.language);
  const leader = view.players.find((p) => p.id === view.leaderId);
  return (
    <div className="flex flex-col items-center gap-2">
      {leader && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-warning">
          <Crown size={16} /> {t('leaderIs', { name: leader.nickname })}
        </p>
      )}
      <p className="flex items-center gap-2 text-muted">
        <motion.span animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.6 }} className="h-2 w-2 rounded-full bg-cyan" />
        {leader ? t('waitingForLeader', { name: leader.nickname }) : view.gameNumber > 0 ? t('waitingNextGame') : t('waitingForHost')}
      </p>
    </div>
  );
}

/** Shown to the room leader (first player to join): pick mode/categories and start from the phone. */
function LeaderControls({ view, again = false }: { view: PlayerRoomView; again?: boolean }) {
  const lang = view.settings.language;
  const { t, te } = useT(lang);
  const [open, setOpen] = useState(false);
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const s = view.settings;

  useEffect(() => {
    api<CategoryInfo[]>('/categories').then(setCategories).catch(() => setCategories([]));
  }, [view.gameNumber]);

  const update = async (patch: Partial<RoomSettings>) => {
    const res = await emitAck('update_settings', { settings: patch });
    setError(res.ok ? null : te(res.code, res.error));
    return res;
  };
  const start = async () => {
    setStarting(true);
    const res = await emitAck('start_game');
    setStarting(false);
    setError(res.ok ? null : te(res.code, res.error));
  };

  const connected = view.players.filter((p) => p.connected).length;
  const enough = connected >= MIN_PLAYERS_TO_START;
  const canStart = enough && (view.availableQuestions ?? 1) > 0;
  const modes: GameMode[] = ['CLASSIC', 'TRUE_FALSE_CHALLENGE'];
  const catLabel =
    s.categoryIds.length === 0
      ? t('mixedCategories')
      : s.categoryIds.length <= 2
        ? s.categoryIds.map((id) => categories.find((c) => c.id === id)?.name[lang]).filter(Boolean).join(', ')
        : t('categoriesSelected', { n: s.categoryIds.length });

  return (
    <div className="flex w-full flex-col gap-3 text-left">
      <div className="flex items-center gap-2 rounded-xl bg-warning/15 px-3 py-2 text-warning">
        <Crown size={18} className="shrink-0" />
        <div>
          <p className="font-bold">{t('youAreLeader')}</p>
          <p className="text-xs opacity-80">{t('leaderHint')}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {modes.map((m) => (
          <button
            key={m}
            onClick={() => update({ mode: m })}
            aria-pressed={s.mode === m}
            className={`rounded-xl border px-3 py-3 text-sm font-bold transition ${s.mode === m ? 'border-violet bg-brand/25 text-ink' : 'border-white/10 bg-surface text-muted'}`}
          >
            {t(`mode${m}` as StringKey)}
          </button>
        ))}
      </div>
      <button className="card flex items-center gap-3 p-3 text-left" onClick={() => setOpen(true)} data-testid="leader-settings">
        <Settings size={20} className="shrink-0 text-violet" />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-sm font-semibold"><Layers size={14} className="text-cyan" /> {catLabel}</p>
          <p className="mt-0.5 flex items-center gap-3 text-xs text-muted">
            <span className="flex items-center gap-1"><Trophy size={12} /> {s.questionCount} {t('questions').toLowerCase()}</span>
            <span className="flex items-center gap-1"><Timer size={12} /> {s.timeLimit ? t('seconds', { n: s.timeLimit }) : t('timeDefault')}</span>
          </p>
        </div>
        <span className="text-sm font-semibold text-violet">{t('settings')}</span>
      </button>
      <button className="btn btn-primary w-full py-4 text-lg" disabled={!canStart || starting} onClick={start} data-testid="leader-start">
        <Play size={20} fill="currentColor" /> {again ? t('startAnother') : t('startGame')}
      </button>
      <p className={`text-center text-xs ${view.availableQuestions === 0 ? 'text-error' : 'text-muted'}`}>
        {!enough
          ? t('needPlayers', { n: MIN_PLAYERS_TO_START })
          : view.availableQuestions === 0
            ? t('noQuestionsAvailable')
            : view.availableQuestions !== null
              ? t('availableQuestions', { n: view.availableQuestions })
              : ''}
      </p>
      {error && <p className="text-center text-sm font-semibold text-error">{error}</p>}
      <SettingsModal open={open} onClose={() => setOpen(false)} view={view} categories={categories} update={update} modes={modes} />
    </div>
  );
}
