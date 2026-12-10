// Question validation: every question is validated according to its type
// before it may be activated or used in a game.
import { z } from 'zod';
import {
  DIFFICULTIES,
  MAX_TIME_LIMIT,
  MIN_TIME_LIMIT,
  QUESTION_TYPES,
  VERIFICATION_STATUSES,
} from '../../../shared/constants';
import { parseNumericAnswer } from '../../../shared/numeric';
import { normalizeText } from './normalize';

const optionSchema = z.object({
  id: z.string().trim().min(1).max(4),
  en: z.string().trim().max(120),
  ms: z.string().trim().max(120).optional().default(''),
});

export const questionInputSchema = z.object({
  categoryId: z.number().int().positive(),
  questionType: z.enum(QUESTION_TYPES),
  difficulty: z.enum(DIFFICULTIES),
  questionTextEn: z.string().trim().min(1, 'English question text is required').max(400),
  questionTextMs: z.string().trim().max(400).nullable().optional(),
  options: z.array(optionSchema).max(4).default([]),
  correctAnswer: z.string().trim().max(120),
  acceptedAnswers: z
    .object({
      en: z.array(z.string().trim().max(80)).max(20).default([]),
      ms: z.array(z.string().trim().max(80)).max(20).default([]),
    })
    .default({ en: [], ms: [] }),
  numericTolerance: z.number().min(0).max(1e9).default(0),
  explanationEn: z.string().trim().max(600).default(''),
  explanationMs: z.string().trim().max(600).nullable().optional(),
  timeLimit: z.number().int().min(MIN_TIME_LIMIT).max(MAX_TIME_LIMIT).default(20),
  imageReference: z.string().trim().max(500).nullable().optional(),
  sourceReference: z.string().trim().max(500).nullable().optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).default('PENDING'),
  verificationNote: z.string().trim().max(500).nullable().optional(),
  isActive: z.boolean().default(false),
});

export type QuestionInput = z.infer<typeof questionInputSchema>;

export interface ValidationReport {
  errors: string[];
  warnings: string[];
  /** True when the Bahasa Melayu version is complete. */
  msComplete: boolean;
}

/** Type-specific validation. Errors block activation; warnings are informational. */
export function validateQuestion(q: QuestionInput): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  let msComplete = !!q.questionTextMs?.trim() && !!q.explanationMs?.trim();

  if (!q.explanationEn.trim()) errors.push('An English explanation is required.');

  switch (q.questionType) {
    case 'MULTIPLE_CHOICE': {
      if (q.options.length < 2 || q.options.length > 4) errors.push('Multiple choice needs 2 to 4 options.');
      const ids = q.options.map((o) => o.id);
      if (new Set(ids).size !== ids.length) errors.push('Option ids must be unique.');
      if (q.options.some((o) => !o.en.trim())) errors.push('Every option needs English text.');
      const texts = q.options.map((o) => normalizeText(o.en));
      if (new Set(texts).size !== texts.length) errors.push('Options must not repeat.');
      const msTexts = q.options.map((o) => normalizeText(o.ms || ''));
      if (q.options.some((o) => !o.ms?.trim())) msComplete = false;
      else if (new Set(msTexts).size !== msTexts.length) errors.push('Bahasa Melayu options must not repeat.');
      if (!ids.includes(q.correctAnswer)) errors.push('The correct answer must be one of the option ids.');
      break;
    }
    case 'TRUE_FALSE': {
      if (q.options.length) warnings.push('True/false questions ignore custom options.');
      if (q.correctAnswer !== 'true' && q.correctAnswer !== 'false')
        errors.push('True/false correct answer must be "true" or "false".');
      break;
    }
    case 'NUMERIC_INPUT': {
      const parsed = parseNumericAnswer(q.correctAnswer);
      if (!parsed || parsed.isPercent) errors.push('Numeric correct answer must be a plain number (e.g. 42, -3.5).');
      else if (String(parsed.value) !== q.correctAnswer.replace(/,/g, ''))
        warnings.push(`Correct answer will be stored as ${parsed.value}.`);
      break;
    }
    case 'TEXT_INPUT': {
      if (!normalizeText(q.correctAnswer)) errors.push('Text questions need a correct answer.');
      const all = [...q.acceptedAnswers.en, ...q.acceptedAnswers.ms];
      if (all.some((a) => !normalizeText(a))) errors.push('Accepted answers must not be empty.');
      if (q.acceptedAnswers.ms.length === 0) msComplete = false;
      break;
    }
  }

  if (!msComplete) warnings.push('Bahasa Melayu translation is incomplete; the question is skipped in Bahasa Melayu games.');
  if (q.isActive && errors.length) errors.push('A question with errors cannot be active.');
  return { errors, warnings, msComplete };
}

/** Normalise the stored form (e.g. numeric answers, accepted answer de-duplication). */
export function canonicalizeQuestion(q: QuestionInput): QuestionInput {
  const out: QuestionInput = { ...q };
  if (q.questionType === 'NUMERIC_INPUT') {
    const parsed = parseNumericAnswer(q.correctAnswer);
    if (parsed && !parsed.isPercent) out.correctAnswer = String(parsed.value);
  } else {
    out.numericTolerance = 0;
  }
  if (q.questionType === 'TRUE_FALSE') out.options = [];
  if (q.questionType !== 'TEXT_INPUT') out.acceptedAnswers = { en: [], ms: [] };
  else {
    const dedupe = (arr: string[]) => {
      const seen = new Set<string>();
      return arr.filter((a) => {
        const k = normalizeText(a);
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    };
    out.acceptedAnswers = {
      en: dedupe([q.correctAnswer, ...q.acceptedAnswers.en]),
      ms: dedupe(q.acceptedAnswers.ms),
    };
  }
  if (q.questionType !== 'MULTIPLE_CHOICE') out.options = [];
  out.questionTextMs = q.questionTextMs?.trim() || null;
  out.explanationMs = q.explanationMs?.trim() || null;
  out.imageReference = q.imageReference?.trim() || null;
  out.sourceReference = q.sourceReference?.trim() || null;
  return out;
}
