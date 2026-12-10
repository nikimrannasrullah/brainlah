import type { Difficulty, Language, QuestionType } from '../../../shared/constants';

export interface LocalizedText {
  en: string;
  ms: string | null;
}

export interface QuestionOption {
  id: string;
  en: string;
  ms: string;
}

export interface AcceptedAnswers {
  en: string[];
  ms: string[];
}

/** A question fully parsed from the database, used by the game engine (server-side only). */
export interface GameQuestion {
  id: number;
  categoryId: number;
  categoryName: { en: string; ms: string };
  type: QuestionType;
  difficulty: Difficulty;
  text: LocalizedText;
  explanation: LocalizedText;
  options: QuestionOption[];
  correctAnswer: string;
  accepted: AcceptedAnswers;
  tolerance: number;
  timeLimit: number;
  imageReference: string | null;
}

export interface AnswerCheckResult {
  /** False when the submission is malformed (e.g. unknown option id, unparseable number). */
  valid: boolean;
  correct: boolean;
  /** Human-readable version of what the player submitted. */
  display: string;
  error?: string;
}

export type { Language };
