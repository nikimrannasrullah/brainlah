// Types describing what the server sends to clients.
// These are *views*: they never contain correct answers while a question is active.

import type { Difficulty, GameMode, GameState, Language, QuestionType } from './constants';

export interface RoomSettings {
  maxPlayers: number;
  language: Language;
  mode: GameMode;
  questionCount: number;
  /** 0 = use each question's own time limit */
  timeLimit: number;
  /** Empty = any difficulty */
  difficulties: Difficulty[];
  /** Empty = mixed (all active categories) */
  categoryIds: number[];
}

export interface PublicOption {
  id: string;
  text: string;
}

/** A question as shown while it is active. No answer data. */
export interface PublicQuestion {
  index: number; // 0-based
  total: number;
  type: QuestionType;
  difficulty: Difficulty;
  categoryName: string;
  text: string;
  options: PublicOption[];
  imageReference: string | null;
  timeLimit: number; // seconds
  startedAt: number; // server epoch ms
  deadline: number; // server epoch ms
}

export interface PlayerSummary {
  id: string;
  nickname: string;
  connected: boolean;
  score: number;
  isHostDevice?: boolean;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  score: number;
  rank: number;
  previousRank: number | null;
  lastPoints: number;
  connected: boolean;
}

export interface PlayerResult {
  playerId: string;
  nickname: string;
  answered: boolean;
  answerText: string | null;
  correct: boolean;
  points: number;
}

export interface RevealInfo {
  correctAnswerText: string;
  correctOptionId: string | null;
  explanation: string;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  /** Count per option id (MC/TF) so the host can show a distribution after reveal. */
  optionCounts: Record<string, number>;
  results: PlayerResult[];
}

export interface MyAnswerStatus {
  submitted: boolean;
  answerText: string | null;
  /** Only present after the reveal. */
  correct?: boolean;
  points?: number;
}

export interface BaseRoomView {
  roomId: string;
  code: string;
  state: GameState;
  settings: RoomSettings;
  joinUrl: string;
  players: PlayerSummary[];
  hostConnected: boolean;
  paused: boolean;
  serverNow: number;
  /** Server epoch ms at which the current phase auto-advances (null = waits for host). */
  phaseEndsAt: number | null;
  question: PublicQuestion | null;
  answeredCount: number;
  rosterCount: number;
  reveal: RevealInfo | null;
  leaderboard: LeaderboardEntry[];
  gameNumber: number;
  /** The room leader: the first player to join. They can change settings and start the game from their phone. */
  leaderId: string | null;
  /** Number of approved questions matching the current settings. */
  availableQuestions: number | null;
}

export interface HostRoomView extends BaseRoomView {
  role: 'host';
  qrSvg: string;
  hostGraceEndsAt: number | null;
  warning: string | null;
  joinWarning: string | null;
}

export interface PlayerRoomView extends BaseRoomView {
  role: 'player';
  me: {
    id: string;
    nickname: string;
    score: number;
    rank: number | null;
    lastPoints: number;
    inRoster: boolean;
    isLeader: boolean;
  };
  myAnswer: MyAnswerStatus;
}

export type RoomView = HostRoomView | PlayerRoomView;

export interface CategoryInfo {
  id: number;
  slug: string;
  name: { en: string; ms: string };
  group: string;
  icon: string | null;
  questionCount: number;
  trueFalseCount: number;
}

export interface Ack<T = unknown> {
  ok: boolean;
  error?: string;
  /** Machine-readable error key for client-side translation. */
  code?: string;
  data?: T;
}
