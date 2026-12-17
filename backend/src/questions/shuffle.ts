import type { GameQuestion } from './types';

/** Fisher-Yates shuffle into a new array. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Returns a copy of the question with its multiple-choice options in a random order.
 * Option ids (and so the correct answer) are unchanged; only the on-screen position moves,
 * so the correct answer is not always in the same slot as in the question bank.
 */
export function withShuffledOptions(q: GameQuestion, random: () => number = Math.random): GameQuestion {
  if (q.type !== 'MULTIPLE_CHOICE' || q.options.length < 2) return q;
  return { ...q, options: shuffled(q.options, random) };
}
