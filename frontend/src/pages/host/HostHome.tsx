import { motion } from 'framer-motion';
import { Play, QrCode, Settings2, Smartphone, Trophy, Tv, RotateCcw } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Language } from '@shared/constants';
import { LangToggle } from '../../components/LangToggle';
import { Logo } from '../../components/Logo';
import { useT } from '../../hooks/useLang';

export function HostHome({
  lang,
  onLangChange,
  onCreate,
  creating,
  error,
  resumeCode,
  onResume,
}: {
  lang: Language;
  onLangChange: (l: Language) => void;
  onCreate: () => void;
  creating: boolean;
  error: string | null;
  resumeCode: string | null;
  onResume: () => void;
}) {
  const { t } = useT(lang);
  const steps = [
    { Icon: Tv, text: t('step1') },
    { Icon: Smartphone, text: t('step2') },
    { Icon: Trophy, text: t('step3') },
  ];
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center px-6 py-12">
      <div className="absolute top-5 right-5">
        <LangToggle value={lang} onChange={onLangChange} />
      </div>

      <Logo size="xl" animate />
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.15 }}
        className="mt-4 max-w-xl text-center text-lg text-muted md:text-xl"
      >
        {t('tagline')}
      </motion.p>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="mt-10 flex w-full max-w-md flex-col gap-3"
      >
        <button className="btn btn-primary py-5 text-xl" onClick={onCreate} disabled={creating}>
          <Play size={24} fill="currentColor" />
          {creating ? t('creatingRoom') : t('play')}
        </button>
        {resumeCode && (
          <button className="btn btn-secondary" onClick={onResume}>
            <RotateCcw size={18} /> {t('resumeRoom', { code: resumeCode })}
          </button>
        )}
        <Link to="/play" className="btn btn-secondary">
          <QrCode size={20} /> {t('joinGame')}
        </Link>
        {error && <p className="text-center text-sm font-semibold text-error">{error}</p>}
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="mt-14 grid w-full max-w-3xl gap-4 md:grid-cols-3"
      >
        {steps.map(({ Icon, text }, i) => (
          <div key={i} className="card flex items-start gap-3 p-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/20 text-violet">
              <Icon size={20} />
            </div>
            <p className="text-sm text-muted">
              <span className="mr-1 font-bold text-ink">{i + 1}.</span>
              {text}
            </p>
          </div>
        ))}
      </motion.div>

      <Link to="/admin" className="absolute bottom-4 right-5 flex items-center gap-1 text-xs text-muted/60 hover:text-muted">
        <Settings2 size={14} /> {t('admin')}
      </Link>
    </div>
  );
}
