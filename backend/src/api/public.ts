// Public (player/host) HTTP endpoints. No admin data and no answers are exposed here.
import { Router } from 'express';
import { GAME_MODES, QUESTION_COUNT_OPTIONS, TIME_LIMIT_OPTIONS } from '../../../shared/constants';
import { config } from '../config';
import { prisma } from '../database/prisma';
import { asyncHandler } from '../middleware/errors';
import { listPlayableCategories } from '../questions/repository';
import type { RoomManager } from '../rooms/RoomManager';

export function publicRouter(manager: RoomManager) {
  const r = Router();

  r.get(
    '/health',
    asyncHandler(async (_req, res) => {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', rooms: manager.size, uptime: Math.round(process.uptime()) });
    }),
  );

  r.get('/config', (_req, res) => {
    res.json({
      publicUrl: config.publicUrl || null,
      defaultLanguage: config.defaultLanguage,
      maxPlayersPerRoom: config.maxPlayersPerRoom,
      modes: GAME_MODES,
      questionCountOptions: QUESTION_COUNT_OPTIONS,
      timeLimitOptions: TIME_LIMIT_OPTIONS,
      hostReconnectGracePeriod: config.hostReconnectGracePeriod,
    });
  });

  r.get(
    '/categories',
    asyncHandler(async (_req, res) => {
      res.json(await listPlayableCategories());
    }),
  );

  /** Lets the join screen check a code before asking for a nickname. */
  r.get('/rooms/:code', (req, res) => {
    const room = manager.get(String(req.params.code));
    if (!room || room.closed) return res.status(404).json({ error: 'Room not found.', code: 'ROOM_NOT_FOUND' });
    res.json({
      code: room.code,
      language: room.settings.language,
      playerCount: room.players.size,
      maxPlayers: Math.min(room.settings.maxPlayers, config.maxPlayersPerRoom),
      state: room.state,
    });
  });

  return r;
}
