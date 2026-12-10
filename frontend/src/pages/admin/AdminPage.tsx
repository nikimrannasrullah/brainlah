// Protected admin dashboard (route "/admin"). All data comes from the server-authorised /api/admin API.
import { BarChart3, FileJson, FolderTree, History, ListChecks, LogOut, UserCog } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Logo } from '../../components/Logo';
import { Spinner } from '../../components/Spinner';
import { api } from '../../services/api';
import { AccountTab } from './AccountTab';
import { CategoriesTab } from './CategoriesTab';
import { GamesTab } from './GamesTab';
import { ImportExportTab } from './ImportExportTab';
import { LoginForm } from './LoginForm';
import { OverviewTab } from './OverviewTab';
import { QuestionsTab } from './QuestionsTab';

const NAV = [
  { to: 'overview', label: 'Overview', Icon: BarChart3 },
  { to: 'questions', label: 'Questions', Icon: ListChecks },
  { to: 'categories', label: 'Categories', Icon: FolderTree },
  { to: 'import-export', label: 'Import / Export', Icon: FileJson },
  { to: 'games', label: 'Game history', Icon: History },
  { to: 'account', label: 'Account', Icon: UserCog },
];

export default function AdminPage() {
  const [user, setUser] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    document.title = 'BrainLah Admin';
    api<{ username: string }>('/admin/me')
      .then((r) => setUser(r.username))
      .catch(() => setUser(null));
    return () => {
      document.title = 'BrainLah';
    };
  }, []);

  if (user === undefined)
    return (
      <div className="grid h-full place-items-center">
        <Spinner />
      </div>
    );
  if (user === null) return <LoginForm onLoggedIn={setUser} />;

  const logout = async () => {
    await api('/admin/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  };

  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <aside className="flex shrink-0 flex-col gap-1 border-b border-white/5 bg-surface/60 p-4 md:w-60 md:border-r md:border-b-0">
        <div className="mb-4 flex items-center justify-between md:block">
          <Logo size="sm" />
          <p className="mt-1 hidden text-xs text-muted md:block">Admin · {user}</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto md:flex-col">
          {NAV.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition ${isActive ? 'bg-brand/25 text-ink' : 'text-muted hover:bg-white/5 hover:text-ink'}`
              }
            >
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <button className="btn btn-ghost mt-auto justify-start px-3 py-2 text-sm" onClick={logout}>
          <LogOut size={18} /> Log out
        </button>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Routes>
          <Route index element={<Navigate to="overview" replace />} />
          <Route path="overview" element={<OverviewTab />} />
          <Route path="questions" element={<QuestionsTab />} />
          <Route path="categories" element={<CategoriesTab />} />
          <Route path="import-export" element={<ImportExportTab />} />
          <Route path="games" element={<GamesTab />} />
          <Route path="account" element={<AccountTab />} />
          <Route path="*" element={<Navigate to="overview" replace />} />
        </Routes>
      </main>
    </div>
  );
}
