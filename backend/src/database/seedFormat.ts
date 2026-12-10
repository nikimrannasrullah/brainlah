// Compact on-disk format for built-in questions (prisma/seed/questions/*.json)
// and its conversion into the regular question input.
import type { QuestionInput } from '../questions/validation';

export interface SeedQuestion {
  /** Unique stable key, e.g. "myg-001" */
  k: string;
  /** MC = multiple choice, TF = true/false, TX = text input, NUM = numeric input */
  t: 'MC' | 'TF' | 'TX' | 'NUM';
  /** E = easy, N = normal, H = hard, X = expert */
  d: 'E' | 'N' | 'H' | 'X';
  en: string;
  ms: string;
  /** MC options as [english, malay] pairs */
  o?: Array<[string, string]>;
  /** MC: index of correct option; TF: boolean; TX: canonical English answer; NUM: number */
  a: number | boolean | string;
  /** TX: extra accepted English answers */
  ae?: string[];
  /** TX: accepted Malay answers (first one is shown at reveal in Malay games) */
  am?: string[];
  /** NUM: absolute tolerance */
  tol?: number;
  /** Explanations */
  xe: string;
  xm: string;
  /** Time limit in seconds */
  tl?: number;
  src?: string;
  /** Verification: A = approved, R = needs review, P = pending (default) */
  s?: 'A' | 'R' | 'P';
  note?: string;
  img?: string;
}

export interface SeedFile {
  category: string;
  /** Default verification status for questions in this file (per-question "s" overrides). */
  status?: 'A' | 'R' | 'P';
  questions: SeedQuestion[];
}

const TYPE = { MC: 'MULTIPLE_CHOICE', TF: 'TRUE_FALSE', TX: 'TEXT_INPUT', NUM: 'NUMERIC_INPUT' } as const;
const DIFF = { E: 'EASY', N: 'NORMAL', H: 'HARD', X: 'EXPERT' } as const;
const STATUS = { A: 'APPROVED', R: 'NEEDS_REVIEW', P: 'PENDING' } as const;
const DEFAULT_TIME = { MC: 20, TF: 15, TX: 30, NUM: 30 } as const;

export function seedToInput(s: SeedQuestion, categoryId: number, fileStatus: 'A' | 'R' | 'P' = 'P'): QuestionInput {
  const type = TYPE[s.t];
  const ids = ['a', 'b', 'c', 'd'];
  let correctAnswer = '';
  if (s.t === 'MC') correctAnswer = ids[Number(s.a)] ?? '';
  else if (s.t === 'TF') correctAnswer = s.a === true ? 'true' : s.a === false ? 'false' : String(s.a);
  else correctAnswer = String(s.a);
  return {
    categoryId,
    questionType: type,
    difficulty: DIFF[s.d],
    questionTextEn: s.en,
    questionTextMs: s.ms || null,
    options: s.t === 'MC' ? (s.o ?? []).map(([en, ms], i) => ({ id: ids[i], en, ms })) : [],
    correctAnswer,
    acceptedAnswers: { en: s.ae ?? [], ms: s.am ?? [] },
    numericTolerance: s.tol ?? 0,
    explanationEn: s.xe,
    explanationMs: s.xm || null,
    timeLimit: s.tl ?? DEFAULT_TIME[s.t],
    imageReference: s.img ?? null,
    sourceReference: s.src ?? null,
    verificationStatus: STATUS[s.s ?? fileStatus],
    verificationNote: s.note ?? null,
    isActive: true,
  };
}
