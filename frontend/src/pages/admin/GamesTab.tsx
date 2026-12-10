import { useEffect, useState } from 'react';
import { Spinner } from '../../components/Spinner';
import { api } from '../../services/api';

interface Game {
  id: string;
  roomCode: string;
  mode: string;
  language: string;
  playerCount: number;
  status: string;
  startedAt: string;
  endedAt: string | null;
  results: Array<{ id: number; nickname: string; finalScore: number; rank: number; correctCount: number; answerCount: number }>;
}

export function GamesTab() {
  const [games, setGames] = useState<Game[] | null>(null);
  useEffect(() => {
    api<Game[]>('/admin/games').then(setGames).catch(() => setGames([]));
  }, []);
  if (!games) return <Spinner />;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">Game history</h1>
      {games.length === 0 && <p className="text-muted">No games played yet.</p>}
      {games.map((g) => (
        <div key={g.id} className="card p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">
              {new Date(g.startedAt).toLocaleString()} · Room {g.roomCode} · {g.mode === 'CLASSIC' ? 'Classic' : 'True/False'} · {g.language.toUpperCase()}
            </span>
            <span className={`rounded-full px-2 py-0.5 text-xs ${g.status === 'COMPLETED' ? 'bg-success/15 text-success' : 'bg-white/10 text-muted'}`}>{g.status}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {g.results.map((r) => (
              <span key={r.id} className="chip">
                #{r.rank} {r.nickname} · {r.finalScore.toLocaleString()} ({r.correctCount}/{r.answerCount})
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
