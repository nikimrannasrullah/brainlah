import { AlertCircle, ChevronLeft, ChevronRight, Languages, Plus, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { DIFFICULTIES, QUESTION_TYPES, VERIFICATION_STATUSES } from '@shared/constants';
import { Spinner } from '../../components/Spinner';
import { api } from '../../services/api';
import { QuestionEditor } from './QuestionEditor';
import { STATUS_LABEL, STATUS_STYLE, TYPE_LABEL, type AdminCategory, type AdminQuestion } from './types';

interface ListResponse {
  total: number;
  page: number;
  pageSize: number;
  items: AdminQuestion[];
}

const EMPTY_FILTERS = { q: '', categoryId: '', type: '', difficulty: '', status: '', active: '', translation: '' };

export function QuestionsTab() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState<AdminQuestion | 'new' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), pageSize: '25' });
    for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v);
    try {
      setData(await api<ListResponse>(`/admin/questions?${params}`));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    api<AdminCategory[]>('/admin/categories').then(setCategories).catch(() => undefined);
  }, []);
  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  const setFilter = (k: keyof typeof EMPTY_FILTERS, v: string) => {
    setFilters((f) => ({ ...f, [k]: v }));
    setPage(1);
    setSelected(new Set());
  };

  const bulk = async (action: string) => {
    if (!selected.size) return;
    if (action === 'delete' && !confirm(`Delete ${selected.size} question(s)? This cannot be undone.`)) return;
    try {
      const r = await api<{ updated: number; skipped: Array<{ id: number; reason: string }> }>('/admin/questions/bulk', {
        method: 'POST',
        json: { ids: [...selected], action },
      });
      setMessage(`${r.updated} updated${r.skipped.length ? `, ${r.skipped.length} skipped (validation errors: #${r.skipped.map((s) => s.id).join(', #')})` : ''}.`);
      setSelected(new Set());
      void load();
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const catName = (id: number) => categories.find((c) => c.id === id)?.nameEn ?? `#${id}`;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const allOnPage = data?.items.every((q) => selected.has(q.id)) && !!data?.items.length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Questions {data && <span className="text-base font-normal text-muted">({data.total})</span>}</h1>
        <button className="btn btn-primary py-2" onClick={() => setEditing('new')}>
          <Plus size={18} /> New question
        </button>
      </div>

      <div className="card flex flex-wrap gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input className="input py-2 pl-9 text-sm" placeholder="Search text or answer" value={filters.q} onChange={(e) => setFilter('q', e.target.value)} />
        </div>
        <select className="input w-auto py-2 text-sm" value={filters.categoryId} onChange={(e) => setFilter('categoryId', e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.nameEn}</option>
          ))}
        </select>
        <select className="input w-auto py-2 text-sm" value={filters.type} onChange={(e) => setFilter('type', e.target.value)}>
          <option value="">All types</option>
          {QUESTION_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
        <select className="input w-auto py-2 text-sm" value={filters.difficulty} onChange={(e) => setFilter('difficulty', e.target.value)}>
          <option value="">All difficulties</option>
          {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select className="input w-auto py-2 text-sm" value={filters.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          {VERIFICATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <select className="input w-auto py-2 text-sm" value={filters.active} onChange={(e) => setFilter('active', e.target.value)}>
          <option value="">Active + inactive</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
        <select className="input w-auto py-2 text-sm" value={filters.translation} onChange={(e) => setFilter('translation', e.target.value)}>
          <option value="">Any translation</option>
          <option value="missing">BM missing</option>
        </select>
      </div>

      {selected.size > 0 && (
        <div className="card-elevated flex flex-wrap items-center gap-2 p-3 text-sm">
          <span className="mr-2 font-semibold">{selected.size} selected</span>
          <button className="btn btn-secondary px-3 py-1.5 text-sm" onClick={() => bulk('approve')}>Approve</button>
          <button className="btn btn-secondary px-3 py-1.5 text-sm" onClick={() => bulk('needs_review')}>Needs review</button>
          <button className="btn btn-secondary px-3 py-1.5 text-sm" onClick={() => bulk('reject')}>Reject</button>
          <button className="btn btn-secondary px-3 py-1.5 text-sm" onClick={() => bulk('activate')}>Activate</button>
          <button className="btn btn-secondary px-3 py-1.5 text-sm" onClick={() => bulk('deactivate')}>Deactivate</button>
          <button className="btn btn-danger px-3 py-1.5 text-sm" onClick={() => bulk('delete')}>Delete</button>
        </div>
      )}
      {message && (
        <p className="rounded-xl bg-cyan/10 px-3 py-2 text-sm text-cyan" onClick={() => setMessage(null)}>
          {message}
        </p>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/5 text-xs text-muted uppercase">
            <tr>
              <th className="p-3">
                <input
                  type="checkbox"
                  checked={allOnPage}
                  onChange={() => {
                    const next = new Set(selected);
                    for (const q of data?.items ?? []) allOnPage ? next.delete(q.id) : next.add(q.id);
                    setSelected(next);
                  }}
                  aria-label="Select page"
                />
              </th>
              <th className="p-3">#</th>
              <th className="p-3">Question</th>
              <th className="p-3">Category</th>
              <th className="p-3">Type</th>
              <th className="p-3">Level</th>
              <th className="p-3">Status</th>
              <th className="p-3">Stats</th>
            </tr>
          </thead>
          <tbody>
            {loading && !data && (
              <tr>
                <td colSpan={8} className="p-6"><Spinner /></td>
              </tr>
            )}
            {data?.items.map((q) => (
              <tr key={q.id} className="cursor-pointer border-b border-white/5 hover:bg-white/[0.03]" onClick={() => setEditing(q)}>
                <td className="p-3" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selected.has(q.id)}
                    onChange={() => {
                      const next = new Set(selected);
                      next.has(q.id) ? next.delete(q.id) : next.add(q.id);
                      setSelected(next);
                    }}
                    aria-label={`Select question ${q.id}`}
                  />
                </td>
                <td className="tabular p-3 text-muted">{q.id}</td>
                <td className="max-w-md p-3">
                  <div className="flex items-start gap-2">
                    {q.validation.errors.length > 0 && <AlertCircle size={16} className="mt-0.5 shrink-0 text-error" aria-label="Has validation errors" />}
                    {!q.validation.msComplete && <Languages size={16} className="mt-0.5 shrink-0 text-warning" aria-label="Malay translation incomplete" />}
                    <span className="line-clamp-2">{q.questionTextEn}</span>
                  </div>
                </td>
                <td className="p-3 whitespace-nowrap text-muted">{catName(q.categoryId)}</td>
                <td className="p-3 whitespace-nowrap">{TYPE_LABEL[q.questionType]}</td>
                <td className="p-3 text-xs">{q.difficulty}</td>
                <td className="p-3 whitespace-nowrap">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[q.verificationStatus]}`}>{STATUS_LABEL[q.verificationStatus]}</span>
                  {!q.isActive && <span className="ml-1 rounded-full bg-white/5 px-2 py-0.5 text-xs text-muted">inactive</span>}
                </td>
                <td className="tabular p-3 text-xs whitespace-nowrap text-muted">
                  {q.timesAsked ? `${Math.round((q.timesCorrect / q.timesAsked) * 100)}% of ${q.timesAsked}` : '-'}
                </td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-muted">No questions match these filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-end gap-2 text-sm">
        <button className="btn btn-secondary px-3 py-1.5" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
          <ChevronLeft size={16} />
        </button>
        <span className="tabular text-muted">Page {page} of {pages}</span>
        <button className="btn btn-secondary px-3 py-1.5" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">
          <ChevronRight size={16} />
        </button>
      </div>

      {editing && (
        <QuestionEditor
          question={editing === 'new' ? null : editing}
          categories={categories}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            setMessage(msg);
            void load();
          }}
        />
      )}
    </div>
  );
}
