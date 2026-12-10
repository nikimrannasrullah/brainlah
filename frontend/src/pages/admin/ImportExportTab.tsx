import { Download, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '../../services/api';

interface ImportReport {
  categoriesCreated: number;
  categoriesUpdated: number;
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ index: number; error: string }>;
}

export function ImportExportTab() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const doImport = async (file: File) => {
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const json = JSON.parse(await file.text());
      setReport(await api<ImportReport>('/admin/import', { method: 'POST', json }));
    } catch (e) {
      setError(e instanceof SyntaxError ? 'That file is not valid JSON.' : (e as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Import / Export</h1>
      <div className="card flex flex-col gap-3 p-6">
        <h2 className="font-bold">Export</h2>
        <p className="text-sm text-muted">Download every category and question (including translations and verification status) as a JSON file. Useful as a backup or to edit in bulk.</p>
        <a className="btn btn-secondary self-start" href="/api/admin/export" download>
          <Download size={18} /> Download JSON
        </a>
      </div>
      <div className="card flex flex-col gap-3 p-6">
        <h2 className="font-bold">Import</h2>
        <p className="text-sm text-muted">
          Upload a JSON file in the export format. Questions with a <code>seedKey</code> are updated; others are added unless an identical question already exists in the same
          category. Invalid questions are imported as inactive and are never approved automatically.
        </p>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
        <button className="btn btn-primary self-start" onClick={() => fileRef.current?.click()} disabled={busy}>
          <Upload size={18} /> {busy ? 'Importing…' : 'Choose file'}
        </button>
        {error && <p className="text-sm font-semibold text-error">{error}</p>}
        {report && (
          <div className="rounded-xl bg-surface p-4 text-sm">
            <p>
              Categories: {report.categoriesCreated} created, {report.categoriesUpdated} updated
            </p>
            <p>
              Questions: <span className="text-success">{report.created} created</span>, {report.updated} updated, {report.skipped} duplicates skipped
            </p>
            {report.errors.length > 0 && (
              <div className="mt-2 text-error">
                <p>{report.errors.length} rejected:</p>
                <ul className="ml-4 list-disc">
                  {report.errors.slice(0, 20).map((e) => (
                    <li key={e.index}>Item {e.index + 1}: {e.error}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
