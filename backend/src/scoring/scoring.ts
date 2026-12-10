// Universal speed-based scoring. Server-side only; uses server receipt timestamps.
import { SCORE_BASE, SCORE_SPEED_BONUS } from '../../../shared/constants';

/**
 * score = 500 + round(500 × remainingTime / maxQuestionTime) for a correct answer, 0 otherwise.
 * `receivedAt`, `startedAt` and `deadline` are server epoch milliseconds.
 */
export function calculatePoints(correct: boolean, receivedAt: number, startedAt: number, deadline: number): number {
  if (!correct) return 0;
  const max = deadline - startedAt;
  if (max <= 0) return SCORE_BASE;
  const remaining = Math.min(max, Math.max(0, deadline - receivedAt));
  return SCORE_BASE + Math.round((SCORE_SPEED_BONUS * remaining) / max);
}

export interface RankInput {
  id: string;
  score: number;
  /** Tie-breaker: total server-side response time of correct answers (lower ranks higher). */
  tieBreak: number;
  joinedAt: number;
}

/** Standard competition ranking (1, 2, 2, 4). Ties share a rank; ordering among ties uses tieBreak. */
export function rankPlayers<T extends RankInput>(players: T[]): Array<T & { rank: number }> {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.tieBreak - b.tieBreak || a.joinedAt - b.joinedAt);
  let lastScore = Number.NaN;
  let lastRank = 0;
  return sorted.map((p, i) => {
    const rank = p.score === lastScore ? lastRank : i + 1;
    lastScore = p.score;
    lastRank = rank;
    return { ...p, rank };
  });
}
