// Database access for questions and categories used by gameplay.
import type { Prisma, Question, Category } from '@prisma/client';
import type { Difficulty, GameMode, Language, QuestionType } from '../../../shared/constants';
import type { CategoryInfo } from '../../../shared/types';
import { prisma } from '../database/prisma';
import type { AcceptedAnswers, GameQuestion, QuestionOption } from './types';

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function toGameQuestion(q: Question & { category: Category }): GameQuestion {
  const accepted = parseJson<AcceptedAnswers>(q.acceptedAnswers, { en: [], ms: [] });
  return {
    id: q.id,
    categoryId: q.categoryId,
    categoryName: { en: q.category.nameEn, ms: q.category.nameMs },
    type: q.questionType as QuestionType,
    difficulty: q.difficulty as Difficulty,
    text: { en: q.questionTextEn, ms: q.questionTextMs },
    explanation: { en: q.explanationEn, ms: q.explanationMs },
    options: parseJson<QuestionOption[]>(q.options, []),
    correctAnswer: q.correctAnswer,
    accepted: { en: accepted.en ?? [], ms: accepted.ms ?? [] },
    tolerance: q.numericTolerance,
    timeLimit: q.timeLimit,
    imageReference: q.imageReference,
  };
}

/** True when everything a player sees is available in the given language. */
export function isAvailableIn(q: GameQuestion, lang: Language): boolean {
  if (lang === 'en') return !!q.text.en && !!q.explanation.en;
  if (!q.text.ms || !q.explanation.ms) return false;
  if (q.type === 'MULTIPLE_CHOICE' && q.options.some((o) => !o.ms)) return false;
  if (q.type === 'TEXT_INPUT' && q.accepted.ms.length === 0) return false;
  return true;
}

export interface QuestionFilter {
  language: Language;
  mode: GameMode;
  difficulties: Difficulty[];
  categoryIds: number[];
}

function buildWhere(f: QuestionFilter): Prisma.QuestionWhereInput {
  const where: Prisma.QuestionWhereInput = {
    isActive: true,
    verificationStatus: 'APPROVED',
    category: { isActive: true },
  };
  if (f.mode === 'TRUE_FALSE_CHALLENGE') where.questionType = 'TRUE_FALSE';
  if (f.difficulties.length) where.difficulty = { in: f.difficulties };
  if (f.categoryIds.length) where.categoryId = { in: f.categoryIds };
  if (f.language === 'ms') {
    where.questionTextMs = { not: null };
    where.explanationMs = { not: null };
  }
  return where;
}

/** All playable questions for a filter (language completeness checked in memory). */
export async function findPlayableQuestions(f: QuestionFilter): Promise<GameQuestion[]> {
  const rows = await prisma.question.findMany({ where: buildWhere(f), include: { category: true } });
  return rows.map(toGameQuestion).filter((q) => isAvailableIn(q, f.language));
}

export async function countPlayableQuestions(f: QuestionFilter): Promise<number> {
  return (await findPlayableQuestions(f)).length;
}

/**
 * Pick `count` random questions, spreading them across categories and
 * mixing question types so a Classic game does not feel repetitive.
 */
export async function pickQuestions(f: QuestionFilter, count: number, excludeIds: Set<number> = new Set()): Promise<GameQuestion[]> {
  const all = shuffle(await findPlayableQuestions(f));
  const fresh = all.filter((q) => !excludeIds.has(q.id));
  // Prefer questions not used in this room's previous games, top up with used ones if needed.
  const pool = fresh.length >= count ? fresh : [...fresh, ...all.filter((q) => excludeIds.has(q.id))];

  // Round-robin across categories for variety.
  const byCategory = new Map<number, GameQuestion[]>();
  for (const q of pool) {
    const list = byCategory.get(q.categoryId) ?? [];
    list.push(q);
    byCategory.set(q.categoryId, list);
  }
  const buckets = shuffle([...byCategory.values()]);
  const picked: GameQuestion[] = [];
  while (picked.length < count && buckets.some((b) => b.length)) {
    for (const b of buckets) {
      const q = b.shift();
      if (q) picked.push(q);
      if (picked.length >= count) break;
    }
  }
  return avoidTypeRuns(shuffle(picked));
}

/** Reorder lightly so the same answer format rarely appears more than twice in a row. */
function avoidTypeRuns(list: GameQuestion[]): GameQuestion[] {
  const out = [...list];
  for (let i = 2; i < out.length; i++) {
    if (out[i].type === out[i - 1].type && out[i].type === out[i - 2].type) {
      const j = out.findIndex((q, k) => k > i && q.type !== out[i].type);
      if (j > 0) [out[i], out[j]] = [out[j], out[i]];
    }
  }
  return out;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Categories with counts of playable (approved + active) questions. */
export async function listPlayableCategories(): Promise<CategoryInfo[]> {
  const cats = await prisma.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] });
  const counts = await prisma.question.groupBy({
    by: ['categoryId', 'questionType'],
    where: { isActive: true, verificationStatus: 'APPROVED' },
    _count: { _all: true },
  });
  return cats.map((c) => {
    const rows = counts.filter((r) => r.categoryId === c.id);
    return {
      id: c.id,
      slug: c.slug,
      name: { en: c.nameEn, ms: c.nameMs },
      group: c.group,
      icon: c.icon,
      questionCount: rows.reduce((s, r) => s + r._count._all, 0),
      trueFalseCount: rows.filter((r) => r.questionType === 'TRUE_FALSE').reduce((s, r) => s + r._count._all, 0),
    };
  });
}
