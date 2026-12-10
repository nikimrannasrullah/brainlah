import { Check } from 'lucide-react';
import { DIFFICULTIES, QUESTION_COUNT_OPTIONS, TIME_LIMIT_OPTIONS, type Difficulty, type GameMode } from '@shared/constants';
import type { Ack, BaseRoomView, CategoryInfo, RoomSettings } from '@shared/types';
import { LangToggle } from '../../components/LangToggle';
import { Modal } from '../../components/Modal';
import { useT } from '../../hooks/useLang';
import type { StringKey } from '../../i18n/strings';

function Chip({ active, onClick, children, disabled }: { active: boolean; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border px-3 py-2 text-sm font-semibold transition disabled:opacity-40 ${
        active ? 'border-violet bg-brand/25 text-ink' : 'border-white/10 bg-surface text-muted hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}

export function SettingsModal({
  open,
  onClose,
  view,
  categories,
  update,
  modes,
}: {
  open: boolean;
  onClose: () => void;
  view: Pick<BaseRoomView, 'settings' | 'players' | 'availableQuestions'>;
  categories: CategoryInfo[];
  update: (patch: Partial<RoomSettings>) => Promise<Ack>;
  modes: GameMode[];
}) {
  const s = view.settings;
  const lang = s.language;
  const { t } = useT(lang);

  const toggleDifficulty = (d: Difficulty) => {
    const next = s.difficulties.includes(d) ? s.difficulties.filter((x) => x !== d) : [...s.difficulties, d];
    void update({ difficulties: next.length === DIFFICULTIES.length ? [] : next });
  };
  const toggleCategory = (id: number) => {
    const next = s.categoryIds.includes(id) ? s.categoryIds.filter((x) => x !== id) : [...s.categoryIds, id];
    void update({ categoryIds: next });
  };
  const groups: Array<{ key: string; label: StringKey }> = [
    { key: 'MALAYSIA', label: 'malaysia' },
    { key: 'INTERNATIONAL', label: 'international' },
  ];
  const countFor = (c: CategoryInfo) => (s.mode === 'TRUE_FALSE_CHALLENGE' ? c.trueFalseCount : c.questionCount);

  return (
    <Modal open={open} onClose={onClose} title={t('settings')} wide>
      <div className="flex flex-col gap-6">
        <section>
          <p className="label mb-2">{t('mode')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {modes.map((m) => (
              <button
                key={m}
                onClick={() => update({ mode: m })}
                className={`rounded-2xl border p-4 text-left transition ${s.mode === m ? 'border-violet bg-brand/20' : 'border-white/10 bg-surface hover:border-white/20'}`}
              >
                <div className="flex items-center justify-between font-bold">
                  {t(`mode${m}` as StringKey)}
                  {s.mode === m && <Check size={18} className="text-violet" />}
                </div>
                <p className="mt-1 text-sm text-muted">{t(`mode${m}Desc` as StringKey)}</p>
              </button>
            ))}
          </div>
        </section>

        <div className="grid gap-6 md:grid-cols-2">
          <section>
            <p className="label mb-2">{t('language')}</p>
            <LangToggle value={lang} onChange={(l) => update({ language: l })} />
          </section>
          <section>
            <p className="label mb-2">{t('maxPlayers')}</p>
            <div className="flex flex-wrap gap-2">
              {[4, 8, 12, 20, 30].map((n) => (
                <Chip key={n} active={s.maxPlayers === n} onClick={() => update({ maxPlayers: n })} disabled={n < view.players.length}>
                  {n}
                </Chip>
              ))}
            </div>
          </section>
          <section>
            <p className="label mb-2">{t('questionCount')}</p>
            <div className="flex flex-wrap gap-2">
              {QUESTION_COUNT_OPTIONS.map((n) => (
                <Chip key={n} active={s.questionCount === n} onClick={() => update({ questionCount: n })}>
                  {n}
                </Chip>
              ))}
            </div>
          </section>
          <section>
            <p className="label mb-2">{t('timePerQuestion')}</p>
            <div className="flex flex-wrap gap-2">
              {TIME_LIMIT_OPTIONS.map((n) => (
                <Chip key={n} active={s.timeLimit === n} onClick={() => update({ timeLimit: n })}>
                  {n === 0 ? t('timeDefault') : t('seconds', { n })}
                </Chip>
              ))}
            </div>
          </section>
        </div>

        <section>
          <p className="label mb-2">{t('difficulty')}</p>
          <div className="flex flex-wrap gap-2">
            <Chip active={s.difficulties.length === 0} onClick={() => update({ difficulties: [] })}>
              {t('anyDifficulty')}
            </Chip>
            {DIFFICULTIES.map((d) => (
              <Chip key={d} active={s.difficulties.includes(d)} onClick={() => toggleDifficulty(d)}>
                {t(d)}
              </Chip>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <p className="label">{t('categories')}</p>
            <Chip active={s.categoryIds.length === 0} onClick={() => update({ categoryIds: [] })}>
              {t('mixedCategories')}
            </Chip>
          </div>
          {groups.map((g) => (
            <div key={g.key} className="mb-3">
              <p className="mb-2 text-sm font-semibold text-muted">{t(g.label)}</p>
              <div className="flex flex-wrap gap-2">
                {categories
                  .filter((c) => c.group === g.key)
                  .map((c) => (
                    <Chip key={c.id} active={s.categoryIds.includes(c.id)} onClick={() => toggleCategory(c.id)} disabled={countFor(c) === 0 && !s.categoryIds.includes(c.id)}>
                      {c.name[lang]} <span className="ml-1 text-xs opacity-60">{countFor(c)}</span>
                    </Chip>
                  ))}
              </div>
            </div>
          ))}
        </section>

        <div className="flex items-center justify-between border-t border-white/5 pt-4">
          <p className={`text-sm font-semibold ${view.availableQuestions === 0 ? 'text-error' : 'text-muted'}`}>
            {view.availableQuestions === 0
              ? t('noQuestionsAvailable')
              : view.availableQuestions !== null
                ? t('availableQuestions', { n: view.availableQuestions })
                : ''}
          </p>
          <button className="btn btn-primary" onClick={onClose}>
            {t('done')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
