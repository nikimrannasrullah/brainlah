import type { Difficulty, QuestionType, VerificationStatus } from '@shared/constants';

export interface AdminCategory {
  id: number;
  slug: string;
  nameEn: string;
  nameMs: string;
  group: 'MALAYSIA' | 'INTERNATIONAL';
  icon: string | null;
  isActive: boolean;
  sortOrder: number;
  questionCount: number;
}

export interface QuestionForm {
  categoryId: number;
  questionType: QuestionType;
  difficulty: Difficulty;
  questionTextEn: string;
  questionTextMs: string | null;
  options: Array<{ id: string; en: string; ms: string }>;
  correctAnswer: string;
  acceptedAnswers: { en: string[]; ms: string[] };
  numericTolerance: number;
  explanationEn: string;
  explanationMs: string | null;
  timeLimit: number;
  imageReference: string | null;
  sourceReference: string | null;
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  isActive: boolean;
}

export interface AdminQuestion extends QuestionForm {
  id: number;
  seedKey: string | null;
  timesAsked: number;
  timesCorrect: number;
  createdAt: string;
  updatedAt: string;
  validation: { errors: string[]; warnings: string[]; msComplete: boolean };
}

export const TYPE_LABEL: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: 'Multiple choice',
  TEXT_INPUT: 'Text input',
  NUMERIC_INPUT: 'Numeric input',
  TRUE_FALSE: 'True / false',
};

export const STATUS_STYLE: Record<VerificationStatus, string> = {
  APPROVED: 'bg-success/15 text-success',
  PENDING: 'bg-white/10 text-muted',
  NEEDS_REVIEW: 'bg-warning/15 text-warning',
  REJECTED: 'bg-error/15 text-error',
};

export const STATUS_LABEL: Record<VerificationStatus, string> = {
  APPROVED: 'Approved',
  PENDING: 'Pending',
  NEEDS_REVIEW: 'Needs review',
  REJECTED: 'Rejected',
};
