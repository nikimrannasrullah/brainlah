// Mapping between database rows and the admin-facing question format, plus import/export.
import type { Prisma, Question } from '@prisma/client';
import { z } from 'zod';
import { CATEGORY_GROUPS } from '../../../shared/constants';
import { prisma } from '../database/prisma';
import { HttpError } from '../middleware/errors';
import { parseJson } from './repository';
import type { AcceptedAnswers, QuestionOption } from './types';
import { canonicalizeQuestion, questionInputSchema, validateQuestion, type QuestionInput, type ValidationReport } from './validation';

export function rowToInput(q: Question): QuestionInput {
  return {
    categoryId: q.categoryId,
    questionType: q.questionType as QuestionInput['questionType'],
    difficulty: q.difficulty as QuestionInput['difficulty'],
    questionTextEn: q.questionTextEn,
    questionTextMs: q.questionTextMs,
    options: parseJson<QuestionOption[]>(q.options, []).map((o) => ({ id: o.id, en: o.en, ms: o.ms ?? '' })),
    correctAnswer: q.correctAnswer,
    acceptedAnswers: parseJson<AcceptedAnswers>(q.acceptedAnswers, { en: [], ms: [] }),
    numericTolerance: q.numericTolerance,
    explanationEn: q.explanationEn,
    explanationMs: q.explanationMs,
    timeLimit: q.timeLimit,
    imageReference: q.imageReference,
    sourceReference: q.sourceReference,
    verificationStatus: q.verificationStatus as QuestionInput['verificationStatus'],
    verificationNote: q.verificationNote,
    isActive: q.isActive,
  };
}

export function rowToDto(q: Question) {
  const input = rowToInput(q);
  return {
    id: q.id,
    seedKey: q.seedKey,
    ...input,
    timesAsked: q.timesAsked,
    timesCorrect: q.timesCorrect,
    createdAt: q.createdAt,
    updatedAt: q.updatedAt,
    validation: validateQuestion({ ...input, isActive: false }),
  };
}

export function inputToData(input: QuestionInput) {
  return {
    categoryId: input.categoryId,
    questionType: input.questionType,
    difficulty: input.difficulty,
    questionTextEn: input.questionTextEn,
    questionTextMs: input.questionTextMs ?? null,
    options: JSON.stringify(input.options),
    correctAnswer: input.correctAnswer,
    acceptedAnswers: JSON.stringify(input.acceptedAnswers),
    numericTolerance: input.numericTolerance,
    explanationEn: input.explanationEn,
    explanationMs: input.explanationMs ?? null,
    timeLimit: input.timeLimit,
    imageReference: input.imageReference ?? null,
    sourceReference: input.sourceReference ?? null,
    verificationStatus: input.verificationStatus,
    verificationNote: input.verificationNote ?? null,
    isActive: input.isActive,
  } satisfies Prisma.QuestionUncheckedCreateInput;
}

/** Validate + canonicalise, throwing a 400 with details when activation/approval rules fail. */
export async function prepareQuestion(raw: unknown): Promise<{ input: QuestionInput; report: ValidationReport }> {
  const parsed = questionInputSchema.parse(raw);
  const input = canonicalizeQuestion(parsed);
  const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
  if (!category) throw new HttpError(400, 'Category does not exist.');
  const report = validateQuestion(input);
  if (report.errors.length && (input.isActive || input.verificationStatus === 'APPROVED')) {
    throw new HttpError(400, 'Fix the validation errors before activating or approving this question.', report.errors);
  }
  return { input, report };
}

// ───────────── import / export ─────────────

export const EXPORT_VERSION = 1;

const importCategorySchema = z.object({
  slug: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().min(1).max(80),
  nameMs: z.string().trim().min(1).max(80),
  group: z.enum(CATEGORY_GROUPS).default('INTERNATIONAL'),
  icon: z.string().trim().max(40).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

const importFileSchema = z.object({
  version: z.number().int().optional(),
  categories: z.array(importCategorySchema).max(500).default([]),
  questions: z.array(z.record(z.unknown())).max(20000).default([]),
});

export async function exportAll() {
  const [categories, questions] = await Promise.all([
    prisma.category.findMany({ orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] }),
    prisma.question.findMany({ orderBy: { id: 'asc' }, include: { category: true } }),
  ]);
  return {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    categories: categories.map((c) => ({
      slug: c.slug,
      nameEn: c.nameEn,
      nameMs: c.nameMs,
      group: c.group,
      icon: c.icon,
      isActive: c.isActive,
      sortOrder: c.sortOrder,
    })),
    questions: questions.map((q) => {
      const { categoryId: _c, ...rest } = rowToInput(q);
      return { seedKey: q.seedKey, categorySlug: q.category.slug, ...rest };
    }),
  };
}

export interface ImportReport {
  categoriesCreated: number;
  categoriesUpdated: number;
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ index: number; error: string }>;
}

/**
 * Import categories and questions. Questions with a seedKey are upserted by key;
 * others are created unless an identical English question already exists in the category.
 * Invalid questions are never activated or approved.
 */
export async function importAll(raw: unknown): Promise<ImportReport> {
  const file = importFileSchema.parse(raw);
  const report: ImportReport = { categoriesCreated: 0, categoriesUpdated: 0, created: 0, updated: 0, skipped: 0, errors: [] };

  for (const c of file.categories) {
    const existing = await prisma.category.findUnique({ where: { slug: c.slug } });
    if (existing) {
      await prisma.category.update({ where: { id: existing.id }, data: c });
      report.categoriesUpdated++;
    } else {
      await prisma.category.create({ data: c });
      report.categoriesCreated++;
    }
  }
  const cats = await prisma.category.findMany();
  const bySlug = new Map(cats.map((c) => [c.slug, c.id]));

  for (let i = 0; i < file.questions.length; i++) {
    const q = file.questions[i];
    try {
      const slug = typeof q.categorySlug === 'string' ? q.categorySlug : undefined;
      const categoryId = slug ? bySlug.get(slug) : typeof q.categoryId === 'number' ? q.categoryId : undefined;
      if (!categoryId) throw new Error(`Unknown category "${slug ?? q.categoryId}"`);
      const parsed = canonicalizeQuestion(questionInputSchema.parse({ ...q, categoryId }));
      const v = validateQuestion(parsed);
      if (v.errors.length) {
        parsed.isActive = false;
        if (parsed.verificationStatus === 'APPROVED') parsed.verificationStatus = 'NEEDS_REVIEW';
      }
      const data = inputToData(parsed);
      const seedKey = typeof q.seedKey === 'string' && q.seedKey ? q.seedKey : null;
      if (seedKey) {
        const existing = await prisma.question.findUnique({ where: { seedKey } });
        if (existing) {
          await prisma.question.update({ where: { id: existing.id }, data });
          report.updated++;
        } else {
          await prisma.question.create({ data: { ...data, seedKey } });
          report.created++;
        }
      } else {
        const dup = await prisma.question.findFirst({ where: { categoryId, questionTextEn: parsed.questionTextEn } });
        if (dup) {
          report.skipped++;
          continue;
        }
        await prisma.question.create({ data });
        report.created++;
      }
    } catch (err) {
      const msg = err instanceof z.ZodError ? err.issues.map((x) => `${x.path.join('.')}: ${x.message}`).join('; ') : (err as Error).message;
      report.errors.push({ index: i, error: msg });
    }
  }
  return report;
}
