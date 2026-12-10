import { AlertCircle, CheckCircle2, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DIFFICULTIES, QUESTION_TYPES, VERIFICATION_STATUSES, type QuestionType } from '@shared/constants';
import { Modal } from '../../components/Modal';
import { api, ApiError } from '../../services/api';
import { STATUS_LABEL, TYPE_LABEL, type AdminCategory, type AdminQuestion, type QuestionForm } from './types';

const IDS = ['a', 'b', 'c', 'd'];
const DEFAULT_TIME: Record<QuestionType, number> = { MULTIPLE_CHOICE: 20, TRUE_FALSE: 15, TEXT_INPUT: 30, NUMERIC_INPUT: 30 };

function blank(categoryId: number): QuestionForm {
  return {
    categoryId,
    questionType: 'MULTIPLE_CHOICE',
    difficulty: 'NORMAL',
    questionTextEn: '',
    questionTextMs: '',
    options: IDS.map((id) => ({ id, en: '', ms: '' })),
    correctAnswer: 'a',
    acceptedAnswers: { en: [], ms: [] },
    numericTolerance: 0,
    explanationEn: '',
    explanationMs: '',
    timeLimit: 20,
    imageReference: null,
    sourceReference: null,
    verificationStatus: 'PENDING',
    verificationNote: null,
    isActive: false,
  };
}

function toForm(q: AdminQuestion): QuestionForm {
  const { id: _i, seedKey: _s, timesAsked: _a, timesCorrect: _c, createdAt: _cr, updatedAt: _u, validation: _v, ...form } = q;
  return { ...form, options: form.options.length ? form.options : IDS.map((id) => ({ id, en: '', ms: '' })) };
}

/** Comma/newline separated list <-> array */
const splitList = (s: string) => s.split(/\n|,/).map((x) => x.trim()).filter(Boolean);

export function QuestionEditor({
  question,
  categories,
  onClose,
  onSaved,
}: {
  question: AdminQuestion | null;
  categories: AdminCategory[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState<QuestionForm>(() => (question ? toForm(question) : blank(categories[0]?.id ?? 1)));
  const [acceptedEn, setAcceptedEn] = useState(form.acceptedAnswers.en.join('\n'));
  const [acceptedMs, setAcceptedMs] = useState(form.acceptedAnswers.ms.join('\n'));
  const [report, setReport] = useState<{ errors: string[]; warnings: string[] } | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const payload = (): QuestionForm => ({
    ...form,
    options: form.questionType === 'MULTIPLE_CHOICE' ? form.options.filter((o) => o.en.trim() || o.ms.trim()) : [],
    acceptedAnswers: { en: splitList(acceptedEn), ms: splitList(acceptedMs) },
    questionTextMs: form.questionTextMs || null,
    explanationMs: form.explanationMs || null,
    imageReference: form.imageReference || null,
    sourceReference: form.sourceReference || null,
    verificationNote: form.verificationNote || null,
  });

  // Live validation (debounced) using the same server-side rules as saving.
  useEffect(() => {
    const id = setTimeout(() => {
      api<{ errors: string[]; warnings: string[] }>('/admin/questions/validate', { method: 'POST', json: payload() })
        .then(setReport)
        .catch(() => undefined);
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, acceptedEn, acceptedMs]);

  const set = <K extends keyof QuestionForm>(k: K, v: QuestionForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  const changeType = (t: QuestionType) => {
    setForm((f) => ({
      ...f,
      questionType: t,
      timeLimit: DEFAULT_TIME[t],
      correctAnswer: t === 'MULTIPLE_CHOICE' ? 'a' : t === 'TRUE_FALSE' ? 'true' : '',
    }));
  };

  const save = async () => {
    setBusy(true);
    setSaveError(null);
    try {
      if (question) await api(`/admin/questions/${question.id}`, { method: 'PUT', json: payload() });
      else await api('/admin/questions', { method: 'POST', json: payload() });
      onSaved(question ? `Question #${question.id} saved.` : 'Question created.');
    } catch (e) {
      const err = e as ApiError;
      setSaveError(`${err.message}${Array.isArray(err.details) ? ' ' + err.details.join(' ') : ''}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!question || !confirm(`Delete question #${question.id}? This cannot be undone.`)) return;
    await api(`/admin/questions/${question.id}`, { method: 'DELETE' });
    onSaved(`Question #${question.id} deleted.`);
  };

  const hasErrors = !!report?.errors.length;

  return (
    <Modal open onClose={onClose} title={question ? `Edit question #${question.id}` : 'New question'} wide>
      <div className="flex flex-col gap-5 text-sm">
        <div className="grid gap-3 md:grid-cols-4">
          <label className="flex flex-col gap-1">
            <span className="label">Category</span>
            <select className="input py-2" value={form.categoryId} onChange={(e) => set('categoryId', Number(e.target.value))}>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.nameEn}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Type</span>
            <select className="input py-2" value={form.questionType} onChange={(e) => changeType(e.target.value as QuestionType)}>
              {QUESTION_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Difficulty</span>
            <select className="input py-2" value={form.difficulty} onChange={(e) => set('difficulty', e.target.value as QuestionForm['difficulty'])}>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Time limit (s)</span>
            <input className="input py-2" type="number" min={5} max={120} value={form.timeLimit} onChange={(e) => set('timeLimit', Number(e.target.value))} />
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="label">Question (English)</span>
            <textarea className="input min-h-20" value={form.questionTextEn} onChange={(e) => set('questionTextEn', e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Soalan (Bahasa Melayu)</span>
            <textarea className="input min-h-20" value={form.questionTextMs ?? ''} onChange={(e) => set('questionTextMs', e.target.value)} />
          </label>
        </div>

        {form.questionType === 'MULTIPLE_CHOICE' && (
          <div className="flex flex-col gap-2">
            <span className="label">Options (select the correct one; leave a row empty for 2 or 3 options)</span>
            {form.options.map((o, i) => (
              <div key={o.id} className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2">
                <input
                  type="radio"
                  name="correct"
                  checked={form.correctAnswer === o.id}
                  onChange={() => set('correctAnswer', o.id)}
                  aria-label={`Option ${o.id.toUpperCase()} is correct`}
                />
                <input className="input py-2" placeholder={`Option ${o.id.toUpperCase()} (EN)`} value={o.en} onChange={(e) => set('options', form.options.map((x, j) => (j === i ? { ...x, en: e.target.value } : x)))} />
                <input className="input py-2" placeholder={`Pilihan ${o.id.toUpperCase()} (BM)`} value={o.ms} onChange={(e) => set('options', form.options.map((x, j) => (j === i ? { ...x, ms: e.target.value } : x)))} />
                <button type="button" className="btn btn-ghost p-2" onClick={() => set('options', form.options.map((x, j) => (j === i ? { ...x, en: '', ms: '' } : x)))} aria-label="Clear option">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
            {form.options.length < 4 && (
              <button type="button" className="btn btn-ghost self-start text-sm" onClick={() => set('options', [...form.options, { id: IDS[form.options.length], en: '', ms: '' }])}>
                <Plus size={16} /> Add option
              </button>
            )}
          </div>
        )}

        {form.questionType === 'TRUE_FALSE' && (
          <div className="flex items-center gap-4">
            <span className="label">Correct answer</span>
            {['true', 'false'].map((v) => (
              <label key={v} className="flex items-center gap-2">
                <input type="radio" checked={form.correctAnswer === v} onChange={() => set('correctAnswer', v)} /> {v === 'true' ? 'True' : 'False'}
              </label>
            ))}
          </div>
        )}

        {form.questionType === 'TEXT_INPUT' && (
          <div className="grid gap-3 md:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="label">Correct answer (EN)</span>
              <input className="input py-2" value={form.correctAnswer} onChange={(e) => set('correctAnswer', e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="label">Other accepted answers (EN), one per line</span>
              <textarea className="input min-h-20" value={acceptedEn} onChange={(e) => setAcceptedEn(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              <span className="label">Accepted answers (BM), first is shown</span>
              <textarea className="input min-h-20" value={acceptedMs} onChange={(e) => setAcceptedMs(e.target.value)} />
            </label>
            <p className="text-xs text-muted md:col-span-3">
              Matching ignores case, spaces, accents and punctuation. It does not accept misspellings, so add common alternative spellings explicitly.
            </p>
          </div>
        )}

        {form.questionType === 'NUMERIC_INPUT' && (
          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="label">Correct number</span>
              <input className="input py-2" value={form.correctAnswer} onChange={(e) => set('correctAnswer', e.target.value)} placeholder="e.g. 42, -3.5, 0.75" />
            </label>
            <label className="flex flex-col gap-1">
              <span className="label">Tolerance (± absolute, 0 = exact)</span>
              <input className="input py-2" type="number" min={0} step="any" value={form.numericTolerance} onChange={(e) => set('numericTolerance', Number(e.target.value))} />
            </label>
            <p className="text-xs text-muted md:col-span-2">Players may type fractions (3/4), percentages (25%), negatives and thousands separators.</p>
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="label">Explanation (English)</span>
            <textarea className="input min-h-20" value={form.explanationEn} onChange={(e) => set('explanationEn', e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Penjelasan (Bahasa Melayu)</span>
            <textarea className="input min-h-20" value={form.explanationMs ?? ''} onChange={(e) => set('explanationMs', e.target.value)} />
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="label">Source / reference URL</span>
            <input className="input py-2" value={form.sourceReference ?? ''} onChange={(e) => set('sourceReference', e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Image reference (URL or /path, optional)</span>
            <input className="input py-2" value={form.imageReference ?? ''} onChange={(e) => set('imageReference', e.target.value)} />
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-[200px_1fr_auto] md:items-end">
          <label className="flex flex-col gap-1">
            <span className="label">Verification</span>
            <select className="input py-2" value={form.verificationStatus} onChange={(e) => set('verificationStatus', e.target.value as QuestionForm['verificationStatus'])}>
              {VERIFICATION_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="label">Verification note</span>
            <input className="input py-2" value={form.verificationNote ?? ''} onChange={(e) => set('verificationNote', e.target.value)} />
          </label>
          <label className="flex items-center gap-2 pb-3 font-semibold">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} /> Active
          </label>
        </div>

        {report && (
          <div className="flex flex-col gap-1 rounded-xl bg-surface p-3">
            {report.errors.map((e) => (
              <p key={e} className="flex items-start gap-2 text-error"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {e}</p>
            ))}
            {report.warnings.map((w) => (
              <p key={w} className="flex items-start gap-2 text-warning"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {w}</p>
            ))}
            {!report.errors.length && !report.warnings.length && (
              <p className="flex items-center gap-2 text-success"><CheckCircle2 size={16} /> Valid in both languages.</p>
            )}
          </div>
        )}
        {saveError && <p className="font-semibold text-error">{saveError}</p>}

        <div className="flex items-center justify-between gap-3">
          {question ? (
            <button className="btn btn-danger py-2" onClick={remove}>
              <Trash2 size={16} /> Delete
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button className="btn btn-secondary py-2" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary py-2" onClick={save} disabled={busy || (hasErrors && (form.isActive || form.verificationStatus === 'APPROVED'))}>
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
        {question && (
          <p className="text-xs text-muted">
            {question.seedKey && <>Built-in key {question.seedKey} · </>}Asked {question.timesAsked}× · correct {question.timesCorrect}× · updated {new Date(question.updatedAt).toLocaleString()}
          </p>
        )}
      </div>
    </Modal>
  );
}
