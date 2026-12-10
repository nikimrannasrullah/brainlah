import type { AddressInfo } from 'node:net';
import { io as ioClient, type Socket } from 'socket.io-client';
import { createApp } from '../backend/src/app';
import { prisma } from '../backend/src/database/prisma';
import { seedAdmin, seedCategories } from '../backend/src/database/seed';
import type { GameHistorySink } from '../backend/src/game/Room';
import type { Ack, RoomView } from '../shared/types';

export async function resetDb() {
  await prisma.gameAnswer.deleteMany();
  await prisma.gamePlayerResult.deleteMany();
  await prisma.gameSession.deleteMany();
  await prisma.question.deleteMany();
  await seedCategories();
  await seedAdmin();
}

const cat = async () => (await prisma.category.findFirstOrThrow({ where: { slug: 'general-knowledge' } })).id;

export async function insertTestQuestions() {
  const categoryId = await cat();
  const base = {
    categoryId,
    difficulty: 'EASY',
    explanationEn: 'Explanation',
    explanationMs: 'Penjelasan',
    verificationStatus: 'APPROVED',
    isActive: true,
    timeLimit: 10,
  };
  await prisma.question.createMany({
    data: [
      {
        ...base,
        seedKey: 't-mc',
        questionType: 'MULTIPLE_CHOICE',
        questionTextEn: 'Pick B',
        questionTextMs: 'Pilih B',
        options: JSON.stringify([
          { id: 'a', en: 'Alpha', ms: 'Alfa' },
          { id: 'b', en: 'Bravo', ms: 'Bravo' },
          { id: 'c', en: 'Charlie', ms: 'Charlie' },
        ]),
        correctAnswer: 'b',
      },
      { ...base, seedKey: 't-tf', questionType: 'TRUE_FALSE', questionTextEn: 'Sky is blue', questionTextMs: 'Langit biru', correctAnswer: 'true' },
      {
        ...base,
        seedKey: 't-tx',
        questionType: 'TEXT_INPUT',
        questionTextEn: 'Capital of Japan?',
        questionTextMs: 'Ibu negara Jepun?',
        correctAnswer: 'Tokyo',
        acceptedAnswers: JSON.stringify({ en: ['Tokyo'], ms: ['Tokyo'] }),
      },
      { ...base, seedKey: 't-num', questionType: 'NUMERIC_INPUT', questionTextEn: '25 + 17', questionTextMs: '25 + 17', correctAnswer: '42' },
      // Not approved: must never appear in a game
      { ...base, seedKey: 't-pending', verificationStatus: 'PENDING', questionType: 'TRUE_FALSE', questionTextEn: 'PENDING Q', questionTextMs: 'PENDING S', correctAnswer: 'true' },
      // English only: excluded from Malay games
      { ...base, difficulty: 'HARD', seedKey: 't-en-only', questionType: 'TRUE_FALSE', questionTextEn: 'EN ONLY', questionTextMs: null, explanationMs: null, correctAnswer: 'false' },
    ],
  });
}

export const nullHistory: GameHistorySink = {
  gameStarted: async () => undefined,
  questionClosed: async () => undefined,
  gameFinished: async () => undefined,
};

export async function startServer(timings = {}, history?: GameHistorySink) {
  const ctx = createApp({
    staticDir: null,
    history,
    timings: { revealMs: 300, leaderboardMs: 300, startCountdownMs: 100, lockedMs: 100, hostGraceMs: 1500, ...timings },
  });
  await new Promise<void>((r) => ctx.server.listen(0, '127.0.0.1', () => r()));
  const port = (ctx.server.address() as AddressInfo).port;
  const url = `http://127.0.0.1:${port}`;
  const sockets: Socket[] = [];
  return {
    ...ctx,
    url,
    async client(): Promise<TestClient> {
      const s = ioClient(url, { transports: ['websocket'], forceNew: true, reconnection: false });
      sockets.push(s);
      await new Promise<void>((resolve, reject) => {
        s.once('connect', () => resolve());
        s.once('connect_error', reject);
      });
      return new TestClient(s);
    },
    async stop() {
      for (const s of sockets) s.disconnect();
      ctx.manager.closeAll('TEST_END');
      ctx.io.close();
      await new Promise((r) => ctx.server.close(() => r(null)));
    },
  };
}

export class TestClient {
  views: RoomView[] = [];
  events: Array<{ name: string; data: unknown }> = [];
  raw: string[] = [];

  constructor(readonly socket: Socket) {
    socket.on('room_state', (v: RoomView) => {
      this.views.push(v);
      this.raw.push(JSON.stringify(v));
    });
    socket.onAny((name, data) => {
      if (name !== 'room_state') this.events.push({ name, data });
    });
  }

  get view(): RoomView | undefined {
    return this.views[this.views.length - 1];
  }

  emit<T = any>(event: string, payload?: unknown): Promise<Ack<T>> {
    return new Promise((resolve) => {
      if (payload === undefined) this.socket.emit(event, (res: Ack<T>) => resolve(res));
      else this.socket.emit(event, payload, (res: Ack<T>) => resolve(res));
    });
  }

  async waitFor(pred: (v: RoomView) => boolean, timeout = 8000): Promise<RoomView> {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const v = this.view;
      if (v && pred(v)) return v;
      await new Promise((r) => setTimeout(r, 15));
    }
    throw new Error(`Timed out waiting. Last state: ${this.view?.state}`);
  }

  async waitForEvent(name: string, timeout = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      const e = this.events.find((x) => x.name === name);
      if (e) return e;
      await new Promise((r) => setTimeout(r, 15));
    }
    throw new Error(`Timed out waiting for ${name}`);
  }
}

export function correctFor(type: string): string {
  return { MULTIPLE_CHOICE: 'b', TRUE_FALSE: 'true', TEXT_INPUT: ' tokyo ', NUMERIC_INPUT: '42' }[type]!;
}
export function wrongFor(type: string): string {
  return { MULTIPLE_CHOICE: 'a', TRUE_FALSE: 'false', TEXT_INPUT: 'Kyoto', NUMERIC_INPUT: '41' }[type]!;
}
