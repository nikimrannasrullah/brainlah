// Constants shared by the backend and the frontend.

export const QUESTION_TYPES = ['MULTIPLE_CHOICE', 'TEXT_INPUT', 'NUMERIC_INPUT', 'TRUE_FALSE'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const DIFFICULTIES = ['EASY', 'NORMAL', 'HARD', 'EXPERT'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const VERIFICATION_STATUSES = ['PENDING', 'APPROVED', 'NEEDS_REVIEW', 'REJECTED'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const LANGUAGES = ['en', 'ms'] as const;
export type Language = (typeof LANGUAGES)[number];

export const CATEGORY_GROUPS = ['MALAYSIA', 'INTERNATIONAL'] as const;
export type CategoryGroup = (typeof CATEGORY_GROUPS)[number];

/** Game modes that are fully implemented. Only these are shown to hosts. */
export const GAME_MODES = ['CLASSIC', 'TRUE_FALSE_CHALLENGE'] as const;
export type GameMode = (typeof GAME_MODES)[number];

export const GAME_STATES = [
  'WAITING_FOR_PLAYERS',
  'STARTING',
  'QUESTION_ACTIVE',
  'QUESTION_LOCKED',
  'ANSWER_REVEAL',
  'LEADERBOARD',
  'FINAL_RESULTS',
  'FINISHED',
] as const;
export type GameState = (typeof GAME_STATES)[number];

export const MIN_PLAYERS_TO_START = 2;
export const ABSOLUTE_MAX_PLAYERS = 30;
export const NICKNAME_MAX_LENGTH = 16;
export const TEXT_ANSWER_MAX_LENGTH = 80;

export const SCORE_BASE = 500;
export const SCORE_SPEED_BONUS = 500;

export const QUESTION_COUNT_OPTIONS = [5, 10, 15, 20, 25, 30] as const;
/** 0 means "use each question's own time limit". */
export const TIME_LIMIT_OPTIONS = [0, 10, 15, 20, 30, 45] as const;
export const MIN_TIME_LIMIT = 5;
export const MAX_TIME_LIMIT = 120;

/** Room code alphabet: no 0/O, 1/I/L to avoid confusion when read from a TV. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
