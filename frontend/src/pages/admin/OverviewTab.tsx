import { useEffect, useState } from 'react';
import { Spinner } from '../../components/Spinner';
import { api } from '../../services/api';
import { STATUS_LABEL, TYPE_LABEL } from './types';

interface Stats {
  total: number;
  playable: number;
  msMissing: number;
  invalid: number;
  byStatus: Array<{ verificationStatus: keyof typeof STATUS_LABEL; isActive: boolean; _count: { _all: number } }>;
  byType: Array<{ questionType: keyof typeof TYPE_LABEL; _count: { _all: number } }>;
  byDifficulty: Array<{ difficulty: string; _count: { _all: number } }>;
  byCategory: Array<{ id: number; nameEn: string; count: number; playable: number }>;
  games: number;
  hardest: Array<{ id: number; text: string; asked: number; accuracy: number }>;
}

function Stat({ label, value, tone = '' }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="card p-5">
      <p className="label">{label}</p>
      <p className={`tabular mt-1 text-3xl font-black ${tone}`}>{value}</p>
    </div>
  );
}

export function OverviewTab() {
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Stats>('/admin/stats').then(setS).catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="text-error">{error}</p>;
  if (!s) return <Spinner />;
  const status = (k: string) => s.byStatus.filter((b) => b.verificationStatus === k).reduce((a, b) => a + b._count._all, 0);
  const maxCat = Math.max(1, ...s.byCategory.map((c) => c.count));

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">Overview</h1>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total questions" value={s.total} />
        <Stat label="Playable (approved + active)" value={s.playable} tone="text-success" />
        <Stat label="Missing BM translation" value={s.msMissing} tone={s.msMissing ? 'text-warning' : ''} />
        <Stat label="Games played" value={s.games} tone="text-cyan" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5">
          <h2 className="mb-3 font-bold">Verification</h2>
          {(['APPROVED', 'PENDING', 'NEEDS_REVIEW', 'REJECTED'] as const).map((k) => (
            <div key={k} className="flex justify-between py-1 text-sm">
              <span className="text-muted">{STATUS_LABEL[k]}</span>
              <span className="tabular font-bold">{status(k)}</span>
            </div>
          ))}
          <div className="flex justify-between py-1 text-sm">
            <span className="text-muted">With validation errors</span>
            <span className={`tabular font-bold ${s.invalid ? 'text-error' : ''}`}>{s.invalid}</span>
          </div>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-bold">Question types</h2>
          {s.byType.map((b) => (
            <div key={b.questionType} className="flex justify-between py-1 text-sm">
              <span className="text-muted">{TYPE_LABEL[b.questionType]}</span>
              <span className="tabular font-bold">{b._count._all}</span>
            </div>
          ))}
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-bold">Difficulty</h2>
          {['EASY', 'NORMAL', 'HARD', 'EXPERT'].map((d) => (
            <div key={d} className="flex justify-between py-1 text-sm">
              <span className="text-muted">{d[0] + d.slice(1).toLowerCase()}</span>
              <span className="tabular font-bold">{s.byDifficulty.find((b) => b.difficulty === d)?._count._all ?? 0}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="card p-5">
        <h2 className="mb-3 font-bold">Questions per category</h2>
        <div className="grid gap-x-8 gap-y-2 md:grid-cols-2">
          {s.byCategory.map((c) => (
            <div key={c.id} className="text-sm">
              <div className="flex justify-between">
                <span>{c.nameEn}</span>
                <span className="tabular text-muted">
                  <span className="text-success">{c.playable}</span> / {c.count}
                </span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-white/5">
                <div className="h-full rounded-full bg-brand" style={{ width: `${(c.count / maxCat) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">Green = playable. Total includes pending and needs-review questions.</p>
      </div>
      {s.hardest.length > 0 && (
        <div className="card p-5">
          <h2 className="mb-3 font-bold">Hardest questions (asked 5+ times)</h2>
          {s.hardest.map((h) => (
            <div key={h.id} className="flex justify-between gap-4 py-1 text-sm">
              <span className="truncate">#{h.id} {h.text}</span>
              <span className="tabular shrink-0 text-muted">{Math.round(h.accuracy * 100)}% of {h.asked}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
