import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Crown, Layers, Play, Settings, Timer, Trophy, Users, X, Gauge, Languages, Power } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MIN_PLAYERS_TO_START, type GameMode } from '@shared/constants';
import type { Ack, CategoryInfo, HostRoomView } from '@shared/types';
import { ConfirmDialog } from '../../components/Modal';
import { Logo } from '../../components/Logo';
import { useT } from '../../hooks/useLang';
import { api } from '../../services/api';
import { SettingsModal } from './SettingsModal';
import { SoundControl } from '../../components/SoundControl';

export function HostLobby({
  view,
  act,
  error,
  onLeave,
}: {
  view: HostRoomView;
  act: (event: string, payload?: unknown) => Promise<Ack>;
  error: string | null;
  onLeave: () => void;
}) {
  const lang = view.settings.language;
  const { t } = useT(lang);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [categories, setCategories] = useState<CategoryInfo[]>([]);
  const [kickTarget, setKickTarget] = useState<{ id: string; nickname: string } | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    api<CategoryInfo[]>('/categories').then(setCategories).catch(() => setCategories([]));
  }, [view.gameNumber]);

  const connectedCount = view.players.filter((p) => p.connected).length;
  const canStart = connectedCount >= MIN_PLAYERS_TO_START && (view.availableQuestions ?? 1) > 0;
  const s = view.settings;
  const catLabel =
    s.categoryIds.length === 0
      ? t('mixedCategories')
      : s.categoryIds.length <= 2
        ? s.categoryIds
            .map((id) => categories.find((c) => c.id === id)?.name[lang])
            .filter(Boolean)
            .join(', ')
        : t('categoriesSelected', { n: s.categoryIds.length });
  const joinHost = view.joinUrl.replace(/^https?:\/\//, '').replace(/\/play\?room=.*$/, '');

  const start = async () => {
    setStarting(true);
    await act('start_game');
    setStarting(false);
  };

  return (
    <div className="flex min-h-full flex-col px-6 py-6 lg:px-10">
      <header className="mb-6 flex items-center justify-between">
        <Logo size="sm" />
        <div className="flex items-center gap-2">
          <SoundControl lang={lang} />
          <button className="btn btn-secondary py-2" onClick={() => setSettingsOpen(true)}>
            <Settings size={18} /> {t('settings')}
          </button>
          <button className="btn btn-ghost py-2" onClick={() => setConfirmClose(true)} aria-label={t('closeRoom')} title={t('closeRoom')}>
            <Power size={18} />
          </button>
        </div>
      </header>

      <div className="grid flex-1 gap-6 lg:grid-cols-[minmax(340px,440px)_1fr]">
        {/* Join panel */}
        <motion.section initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="card flex flex-col items-center gap-5 p-8 text-center">
          <div>
            <p className="label">{t('joinAt')}</p>
            <p className="mt-1 text-xl font-bold break-all text-cyan">{joinHost}/play</p>
          </div>
          <div>
            <p className="label">{t('roomCode')}</p>
            <p className="tabular mt-1 text-6xl font-black tracking-[0.2em] md:text-7xl" data-testid="room-code">
              {view.code}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-3 shadow-[0_0_40px_rgba(139,92,246,0.35)]">
            <div className="h-56 w-56 [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: view.qrSvg }} aria-label={t('scanToJoin')} />
          </div>
          <p className="text-sm text-muted">{t('scanToJoin')}</p>
          {view.joinWarning === 'LOCALHOST_JOIN_URL' && (
            <div className="flex items-start gap-2 rounded-xl bg-warning/10 p-3 text-left text-sm text-warning">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <span>{t('localhostWarning')}</span>
            </div>
          )}
        </motion.section>

        {/* Players + settings */}
        <section className="flex flex-col gap-6">
          <div className="card flex flex-1 flex-col p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-2xl font-bold">
                <Users className="text-violet" /> {t('players')}
              </h2>
              <span className="tabular text-2xl font-black">
                {view.players.length}
                <span className="text-muted"> / {s.maxPlayers}</span>
              </span>
            </div>
            {view.players.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 py-10 text-muted">
                <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 2 }}>
                  <Users size={48} className="opacity-40" />
                </motion.div>
                <p className="text-lg">{t('waitingForPlayers')}</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                <AnimatePresence>
                  {view.players.map((p, i) => (
                    <motion.div
                      key={p.id}
                      layout
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      className={`group relative flex items-center gap-2 rounded-xl px-3 py-3 ${p.connected ? 'bg-elevated' : 'bg-elevated/40'}`}
                    >
                      <span
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-black text-navy"
                        style={{ backgroundColor: ['#A78BFA', '#22D3EE', '#F472B6', '#FACC15', '#22C55E'][i % 5] }}
                      >
                        {[...p.nickname][0]?.toUpperCase()}
                      </span>
                      <span className={`truncate text-lg font-semibold ${p.connected ? '' : 'text-muted line-through'}`}>{p.nickname}</span>
                      {p.id === view.leaderId && <Crown size={16} className="shrink-0 text-warning" aria-label={t('roomLeader')} />}
                      <button
                        className="absolute -top-2 -right-2 hidden h-7 w-7 place-items-center rounded-full bg-error text-navy group-hover:grid focus:grid"
                        onClick={() => setKickTarget(p)}
                        aria-label={`${t('remove')} ${p.nickname}`}
                      >
                        <X size={16} />
                      </button>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          <div className="card flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap gap-2">
              <span className="chip"><Trophy size={14} className="text-violet" /> {t(s.mode === 'CLASSIC' ? 'modeCLASSIC' : 'modeTRUE_FALSE_CHALLENGE')}</span>
              <span className="chip"><Layers size={14} className="text-cyan" /> {catLabel}</span>
              <span className="chip"><Gauge size={14} className="text-pink" /> {s.difficulties.length ? s.difficulties.map((d) => t(d)).join(', ') : t('anyDifficulty')}</span>
              <span className="chip">{s.questionCount} {t('questions').toLowerCase()}</span>
              <span className="chip"><Timer size={14} /> {s.timeLimit ? t('seconds', { n: s.timeLimit }) : t('timeDefault')}</span>
              <span className="chip"><Languages size={14} /> {lang === 'en' ? 'English' : 'Bahasa Melayu'}</span>
            </div>
            <div className="flex flex-col items-stretch gap-1 md:items-end">
              <button className="btn btn-primary px-8 py-4 text-xl" onClick={start} disabled={!canStart || starting} data-testid="start-game">
                <Play size={22} fill="currentColor" /> {t('startGame')}
              </button>
              <p className="text-center text-xs text-muted md:text-right">
                {connectedCount < MIN_PLAYERS_TO_START
                  ? t('needPlayers', { n: MIN_PLAYERS_TO_START })
                  : view.availableQuestions === 0
                    ? t('noQuestionsAvailable')
                    : view.availableQuestions !== null
                      ? t('availableQuestions', { n: view.availableQuestions })
                      : ''}
              </p>
            </div>
          </div>
          {error && <p className="text-center font-semibold text-error">{error}</p>}
        </section>
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        view={view}
        categories={categories}
        update={(patch) => act('update_settings', { settings: patch })}
        modes={['CLASSIC', 'TRUE_FALSE_CHALLENGE'] as GameMode[]}
      />
      <ConfirmDialog
        open={!!kickTarget}
        message={t('removePlayerConfirm', { name: kickTarget?.nickname ?? '' })}
        confirmLabel={t('remove')}
        cancelLabel={t('cancel')}
        danger
        onCancel={() => setKickTarget(null)}
        onConfirm={() => {
          if (kickTarget) void act('kick_player', { playerId: kickTarget.id });
          setKickTarget(null);
        }}
      />
      <ConfirmDialog
        open={confirmClose}
        message={t('closeRoomConfirm')}
        confirmLabel={t('closeRoom')}
        cancelLabel={t('cancel')}
        danger
        onCancel={() => setConfirmClose(false)}
        onConfirm={async () => {
          setConfirmClose(false);
          await act('close_room');
          onLeave();
        }}
      />
    </div>
  );
}
