import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { api } from '../../services/api';
import type { AdminCategory } from './types';

type CatForm = Omit<AdminCategory, 'id' | 'questionCount'>;
const EMPTY: CatForm = { slug: '', nameEn: '', nameMs: '', group: 'INTERNATIONAL', icon: null, isActive: true, sortOrder: 500 };

export function CategoriesTab() {
  const [cats, setCats] = useState<AdminCategory[]>([]);
  const [editing, setEditing] = useState<{ id: number | null; form: CatForm } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => api<AdminCategory[]>('/admin/categories').then(setCats).catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    if (!editing) return;
    setError(null);
    try {
      if (editing.id) await api(`/admin/categories/${editing.id}`, { method: 'PUT', json: editing.form });
      else await api('/admin/categories', { method: 'POST', json: editing.form });
      setEditing(null);
      void load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const remove = async (c: AdminCategory) => {
    if (!confirm(`Delete category "${c.nameEn}"?`)) return;
    try {
      await api(`/admin/categories/${c.id}`, { method: 'DELETE' });
      void load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const toggle = async (c: AdminCategory) => {
    const { id, questionCount: _q, ...form } = c;
    await api(`/admin/categories/${id}`, { method: 'PUT', json: { ...form, isActive: !c.isActive } });
    void load();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Categories</h1>
        <button className="btn btn-primary py-2" onClick={() => setEditing({ id: null, form: { ...EMPTY } })}>
          <Plus size={18} /> New category
        </button>
      </div>
      {error && <p className="text-sm font-semibold text-error">{error}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-white/5 text-xs text-muted uppercase">
            <tr>
              <th className="p-3">English</th>
              <th className="p-3">Bahasa Melayu</th>
              <th className="p-3">Group</th>
              <th className="p-3">Questions</th>
              <th className="p-3">Active</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {cats.map((c) => (
              <tr key={c.id} className="border-b border-white/5">
                <td className="p-3 font-semibold">{c.nameEn}<div className="text-xs font-normal text-muted">{c.slug}</div></td>
                <td className="p-3">{c.nameMs}</td>
                <td className="p-3 text-xs">{c.group}</td>
                <td className="tabular p-3">{c.questionCount}</td>
                <td className="p-3">
                  <input type="checkbox" checked={c.isActive} onChange={() => toggle(c)} aria-label={`${c.nameEn} active`} />
                </td>
                <td className="p-3 text-right whitespace-nowrap">
                  <button className="btn btn-ghost p-2" onClick={() => { const { id, questionCount: _q, ...form } = c; setEditing({ id, form }); }} aria-label="Edit">
                    <Pencil size={16} />
                  </button>
                  <button className="btn btn-ghost p-2" onClick={() => remove(c)} aria-label="Delete" disabled={c.questionCount > 0} title={c.questionCount > 0 ? 'Move or delete its questions first' : 'Delete'}>
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Inactive categories are hidden from hosts and their questions are not used in games.</p>

      {editing && (
        <Modal open onClose={() => setEditing(null)} title={editing.id ? 'Edit category' : 'New category'}>
          <div className="flex flex-col gap-3 text-sm">
            {(['nameEn', 'nameMs', 'slug'] as const).map((k) => (
              <label key={k} className="flex flex-col gap-1">
                <span className="label">{k === 'nameEn' ? 'Name (English)' : k === 'nameMs' ? 'Nama (Bahasa Melayu)' : 'Slug (lowercase-with-dashes)'}</span>
                <input className="input py-2" value={editing.form[k]} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, [k]: e.target.value } })} />
              </label>
            ))}
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="label">Group</span>
                <select className="input py-2" value={editing.form.group} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, group: e.target.value as CatForm['group'] } })}>
                  <option value="MALAYSIA">Malaysia</option>
                  <option value="INTERNATIONAL">International</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="label">Sort order</span>
                <input className="input py-2" type="number" value={editing.form.sortOrder} onChange={(e) => setEditing({ ...editing, form: { ...editing.form, sortOrder: Number(e.target.value) } })} />
              </label>
            </div>
            {error && <p className="font-semibold text-error">{error}</p>}
            <div className="flex justify-end gap-2">
              <button className="btn btn-secondary py-2" onClick={() => setEditing(null)}>Cancel</button>
              <button className="btn btn-primary py-2" onClick={save}>Save</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
