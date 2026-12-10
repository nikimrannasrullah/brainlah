import { useState } from 'react';
import { api } from '../../services/api';

export function AccountTab() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (next !== confirmPw) return setMsg({ ok: false, text: 'New passwords do not match.' });
    try {
      await api('/admin/password', { method: 'POST', json: { currentPassword: current, newPassword: next } });
      setMsg({ ok: true, text: 'Password changed.' });
      setCurrent('');
      setNext('');
      setConfirmPw('');
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  };

  return (
    <div className="flex max-w-md flex-col gap-4">
      <h1 className="text-2xl font-bold">Account</h1>
      <form onSubmit={submit} className="card flex flex-col gap-3 p-6 text-sm">
        <h2 className="font-bold">Change password</h2>
        <input className="input" type="password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        <input className="input" type="password" placeholder="New password (10+ characters)" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
        <input className="input" type="password" placeholder="Repeat new password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} autoComplete="new-password" />
        {msg && <p className={msg.ok ? 'text-success' : 'text-error'}>{msg.text}</p>}
        <button className="btn btn-primary" disabled={!current || !next}>Change password</button>
      </form>
    </div>
  );
}
