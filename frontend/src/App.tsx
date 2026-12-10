import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Spinner } from './components/Spinner';
import HostPage from './pages/host/HostPage';
import PlayPage from './pages/play/PlayPage';

// The admin dashboard is loaded on demand so players never download it.
const AdminPage = lazy(() => import('./pages/admin/AdminPage'));

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HostPage />} />
      <Route path="/play" element={<PlayPage />} />
      <Route
        path="/admin/*"
        element={
          <Suspense fallback={<div className="grid h-full place-items-center"><Spinner /></div>}>
            <AdminPage />
          </Suspense>
        }
      />
      <Route path="*" element={<HostPage />} />
    </Routes>
  );
}
