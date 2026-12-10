import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/Logo';
import { api } from '../../services/api';

export function LoginForm({ onLoggedIn }: { onLoggedIn: (u: string) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ username: string }>('/admin/login', { method: 'POST', json: { username, password } });
      onLoggedIn(r.username);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <form onSubmit={submit} className="card flex w-full max-w-sm flex-col gap-4 p-8">
        <div className="mb-2 flex flex-col items-center gap-2">
          <Logo size="md" />
          <p className="flex items-center gap-1 text-sm text-muted">
            <Lock size={14} /> Admin dashboard
          </p>
        </div>
        <label className="flex flex-col gap-1">
          <span className="label">Username</span>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">Password</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        {error && <p className="text-sm font-semibold text-error">{error}</p>}
        <button className="btn btn-primary" disabled={busy || !username || !password}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>
        <Link to="/" className="text-center text-xs text-muted hover:text-ink">
          ← Back to BrainLah
        </Link>
      </form>
    </div>
  );
}
