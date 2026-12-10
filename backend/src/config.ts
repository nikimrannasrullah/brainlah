// Central configuration, read once from environment variables.
import crypto from 'node:crypto';
import { ABSOLUTE_MAX_PLAYERS, LANGUAGES, type Language } from '../../shared/constants';

function int(name: string, fallback: number, min?: number, max?: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) {
    console.warn(`[config] ${name}="${raw}" is not a number, using ${fallback}`);
    return fallback;
  }
  let v = n;
  if (min !== undefined) v = Math.max(min, v);
  if (max !== undefined) v = Math.min(max, v);
  return v;
}

function str(name: string, fallback = ''): string {
  const raw = process.env[name];
  return raw === undefined ? fallback : raw.trim();
}

function normaliseUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

const nodeEnv = str('NODE_ENV', 'development');
const isProduction = nodeEnv === 'production';

let sessionSecret = str('ADMIN_SESSION_SECRET');
if (!sessionSecret || sessionSecret.length < 16) {
  if (isProduction) {
    console.warn(
      '[config] ADMIN_SESSION_SECRET is missing or too short. A random secret was generated; admin logins will reset when the server restarts. Set a long random value in .env.',
    );
  }
  sessionSecret = crypto.randomBytes(32).toString('hex');
}

const defaultLanguageRaw = str('DEFAULT_LANGUAGE', 'en') as Language;
const publicUrl = normaliseUrl(str('PUBLIC_URL'));

export const config = {
  nodeEnv,
  isProduction,
  host: str('HOST', '0.0.0.0'),
  port: int('PORT', 3000, 1, 65535),
  /** Base URL that players use. Used for QR codes and join links. Empty = derive from the host's browser address. */
  publicUrl,
  /** Comma separated list. Empty = same-origin only (plus PUBLIC_URL). "*" = allow all. */
  allowedOrigins: str('ALLOWED_ORIGINS')
    .split(',')
    .map((s) => normaliseUrl(s.trim()))
    .filter(Boolean),
  adminSessionSecret: sessionSecret,
  adminSessionHours: int('ADMIN_SESSION_HOURS', 12, 1, 24 * 30),
  adminUsername: str('ADMIN_USERNAME', 'admin'),
  adminPassword: str('ADMIN_PASSWORD'),
  defaultLanguage: (LANGUAGES as readonly string[]).includes(defaultLanguageRaw) ? defaultLanguageRaw : 'en',
  maxPlayersPerRoom: int('MAX_PLAYERS_PER_ROOM', ABSOLUTE_MAX_PLAYERS, 2, ABSOLUTE_MAX_PLAYERS),
  /** Seconds between abandoned-room sweeps. */
  roomCleanupInterval: int('ROOM_CLEANUP_INTERVAL', 60, 5),
  /** Seconds an idle room (nobody connected) is kept before being deleted. */
  roomIdleTimeout: int('ROOM_IDLE_TIMEOUT', 1800, 60),
  /** Seconds the host may be disconnected before the room is closed. */
  hostReconnectGracePeriod: int('HOST_RECONNECT_GRACE_PERIOD', 120, 10),
  /** Seconds the answer reveal is shown before the leaderboard (host can skip). */
  revealDuration: int('REVEAL_DURATION', 7, 2, 60),
  /** Seconds the leaderboard is shown before the next question (host can skip). */
  leaderboardDuration: int('LEADERBOARD_DURATION', 6, 2, 60),
  /** Seconds of "get ready" countdown before the first question. */
  startCountdown: int('START_COUNTDOWN', 3, 0, 10),
  trustProxy: str('TRUST_PROXY', '1'),
  logLevel: str('LOG_LEVEL', 'info'),
};

export type AppConfig = typeof config;
