// Owns every live room: creation, lookup by code, join-link/QR generation and cleanup.
import QRCode from 'qrcode';
import { GAME_MODES, LANGUAGES, type GameMode, type Language } from '../../../shared/constants';
import type { RoomSettings } from '../../../shared/types';
import { config } from '../config';
import { GAME_MODE_REGISTRY } from '../game/modes';
import { Room, type GameHistorySink, type RoomTimings } from '../game/Room';
import { countPlayableQuestions, pickQuestions, type QuestionFilter } from '../questions/repository';
import { createLogger } from '../services/logger';
import { generateRoomCode, normalizeRoomCode } from './codes';

const log = createLogger('rooms');

export interface RoomManagerOptions {
  now?: () => number;
  timings?: Partial<RoomTimings>;
  history: GameHistorySink;
  onChange: (room: Room) => void;
  onClosed: (room: Room, reason: string) => void;
}

export function defaultSettings(): RoomSettings {
  return {
    maxPlayers: config.maxPlayersPerRoom,
    language: config.defaultLanguage as Language,
    mode: 'CLASSIC',
    questionCount: 10,
    timeLimit: 0,
    difficulties: [],
    categoryIds: [],
  };
}

function filterFor(settings: RoomSettings): QuestionFilter {
  const mode: GameMode = (GAME_MODES as readonly string[]).includes(settings.mode) ? settings.mode : 'CLASSIC';
  const lang: Language = (LANGUAGES as readonly string[]).includes(settings.language) ? settings.language : 'en';
  return GAME_MODE_REGISTRY[mode].filter({
    language: lang,
    mode,
    difficulties: settings.difficulties,
    categoryIds: settings.categoryIds,
  });
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private cleanupTimer: NodeJS.Timeout | null = null;
  private readonly now: () => number;
  private readonly timings: RoomTimings;

  constructor(private readonly opts: RoomManagerOptions) {
    this.now = opts.now ?? Date.now;
    this.timings = {
      revealMs: config.revealDuration * 1000,
      leaderboardMs: config.leaderboardDuration * 1000,
      startCountdownMs: config.startCountdown * 1000,
      lockedMs: 1200,
      hostGraceMs: config.hostReconnectGracePeriod * 1000,
      ...opts.timings,
    };
  }

  get size() {
    return this.rooms.size;
  }

  all(): Room[] {
    return [...this.rooms.values()];
  }

  async createRoom(settings: RoomSettings, baseUrl: string): Promise<Room> {
    const code = generateRoomCode((c) => this.rooms.has(c));
    const room = new Room(code, settings, {
      now: this.now,
      timings: this.timings,
      history: this.opts.history,
      onChange: this.opts.onChange,
      onClosed: (r, reason) => {
        this.rooms.delete(r.code);
        this.opts.onClosed(r, reason);
        log.info('Room closed', { code: r.code, reason });
      },
      pickQuestions: (s, exclude) => pickQuestions(filterFor(s), s.questionCount, exclude),
      countQuestions: (s) => countPlayableQuestions(filterFor(s)),
    });
    this.rooms.set(code, room);
    await this.setJoinBase(room, baseUrl);
    await room.refreshAvailableQuestions();
    log.info('Room created', { code });
    return room;
  }

  get(codeRaw: string): Room | undefined {
    return this.rooms.get(normalizeRoomCode(codeRaw));
  }

  /** Join links and QR codes come from PUBLIC_URL, or the address the host browser used. */
  async setJoinBase(room: Room, baseUrl: string) {
    const base = (config.publicUrl || baseUrl).replace(/\/+$/, '');
    const url = `${base}/play?room=${room.code}`;
    if (url === room.joinUrl && room.qrSvg) return;
    room.joinUrl = url;
    room.qrSvg = await QRCode.toString(url, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#101225', light: '#FFFFFF' },
    });
    let host = '';
    try {
      host = new URL(base).hostname;
    } catch {
      /* ignore */
    }
    room.joinWarning = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host) ? 'LOCALHOST_JOIN_URL' : null;
  }

  startCleanup() {
    this.cleanupTimer = setInterval(() => this.sweep(), config.roomCleanupInterval * 1000);
    this.cleanupTimer.unref();
  }

  stopCleanup() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.cleanupTimer = null;
  }

  /** Remove abandoned rooms (nobody connected for ROOM_IDLE_TIMEOUT). */
  sweep() {
    const now = this.now();
    for (const room of this.rooms.values()) {
      if (room.closed) {
        this.rooms.delete(room.code);
        continue;
      }
      if (!room.hasActiveConnections() && now - room.lastActivity > config.roomIdleTimeout * 1000) {
        room.close('IDLE');
      }
    }
  }

  closeAll(reason: string) {
    for (const room of [...this.rooms.values()]) room.close(reason);
  }
}

export { filterFor };
