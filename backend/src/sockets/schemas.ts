// Validation schemas for every incoming Socket.IO event. Anything that does not match is rejected.
import { z } from 'zod';
import {
  ABSOLUTE_MAX_PLAYERS,
  DIFFICULTIES,
  GAME_MODES,
  LANGUAGES,
  MAX_TIME_LIMIT,
  MIN_PLAYERS_TO_START,
  QUESTION_COUNT_OPTIONS,
  TEXT_ANSWER_MAX_LENGTH,
} from '../../../shared/constants';

const roomCode = z.string().trim().min(3).max(12);
const token = z.string().min(20).max(100);
const origin = z
  .string()
  .max(200)
  .url()
  .refine((u) => /^https?:\/\//.test(u), 'must be http(s)')
  .optional();

export const settingsPatchSchema = z
  .object({
    maxPlayers: z.number().int().min(MIN_PLAYERS_TO_START).max(ABSOLUTE_MAX_PLAYERS),
    language: z.enum(LANGUAGES),
    mode: z.enum(GAME_MODES),
    questionCount: z.number().int().min(1).max(Math.max(...QUESTION_COUNT_OPTIONS)),
    timeLimit: z.union([z.literal(0), z.number().int().min(5).max(MAX_TIME_LIMIT)]),
    difficulties: z.array(z.enum(DIFFICULTIES)).max(DIFFICULTIES.length),
    categoryIds: z.array(z.number().int().positive()).max(100),
  })
  .partial()
  .strict();

export const createRoomSchema = z
  .object({
    settings: settingsPatchSchema.optional(),
    origin,
  })
  .strict();

export const hostReconnectSchema = z.object({ roomCode, hostToken: token, origin }).strict();
export const updateSettingsSchema = z.object({ settings: settingsPatchSchema }).strict();
export const kickSchema = z.object({ playerId: z.string().uuid() }).strict();
export const joinRoomSchema = z.object({ roomCode, nickname: z.string().max(64) }).strict();
export const reconnectPlayerSchema = z.object({ roomCode, sessionToken: token }).strict();
export const submitAnswerSchema = z
  .object({
    questionIndex: z.number().int().min(0).max(1000),
    answer: z.string().max(TEXT_ANSWER_MAX_LENGTH * 2),
  })
  .strict();
export const emptySchema = z.object({}).strict().optional();
