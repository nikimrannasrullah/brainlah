// Persists game history and per-question score history to the database.
import { prisma } from '../database/prisma';
import type { GameHistorySink, Room } from '../game/Room';
import { createLogger } from './logger';

const log = createLogger('history');

export const databaseHistory: GameHistorySink = {
  async gameStarted(room: Room) {
    if (!room.gameId) return;
    await prisma.gameSession.create({
      data: {
        id: room.gameId,
        roomCode: room.code,
        mode: room.settings.mode,
        language: room.settings.language,
        settings: JSON.stringify(room.settings),
        playerCount: room.players.size,
      },
    });
  },

  async questionClosed(room, question, index, results) {
    if (!room.gameId) return;
    const gameId = room.gameId;
    try {
      await prisma.$transaction([
        prisma.gameAnswer.createMany({
          data: results.map((r) => ({
            gameId,
            questionId: question.id,
            questionIndex: index,
            nickname: r.nickname,
            answer: r.answer,
            isCorrect: r.correct,
            points: r.points,
            responseMs: r.responseMs,
          })),
        }),
        prisma.question.update({
          where: { id: question.id },
          data: {
            timesAsked: { increment: results.length },
            timesCorrect: { increment: results.filter((r) => r.correct).length },
          },
        }),
      ]);
    } catch (err) {
      log.warn('Could not save question results', { error: String(err) });
    }
  },

  async gameFinished(room, status) {
    if (!room.gameId) return;
    const gameId = room.gameId;
    const board = room.leaderboard();
    try {
      await prisma.$transaction([
        prisma.gamePlayerResult.deleteMany({ where: { gameId } }),
        prisma.gamePlayerResult.createMany({
          data: board.map((e) => {
            const p = room.players.get(e.playerId);
            return {
              gameId,
              nickname: e.nickname,
              finalScore: e.score,
              rank: e.rank,
              correctCount: p?.correctCount ?? 0,
              answerCount: p?.answerCount ?? 0,
            };
          }),
        }),
        prisma.gameSession.update({
          where: { id: gameId },
          data: { status, endedAt: new Date(), playerCount: room.players.size },
        }),
      ]);
    } catch (err) {
      log.warn('Could not save game results', { error: String(err) });
    }
  },
};
