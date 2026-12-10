// Minimal structured logger (no extra dependency).
import { config } from '../config';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;
type Level = keyof typeof LEVELS;
const threshold = LEVELS[(config.logLevel as Level) in LEVELS ? (config.logLevel as Level) : 'info'];

function log(level: Level, scope: string, msg: string, extra?: Record<string, unknown>) {
  if (LEVELS[level] < threshold) return;
  const time = new Date().toISOString();
  const tail = extra && Object.keys(extra).length ? ' ' + JSON.stringify(extra) : '';
  const line = `${time} ${level.toUpperCase().padEnd(5)} [${scope}] ${msg}${tail}`;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export function createLogger(scope: string) {
  return {
    debug: (msg: string, extra?: Record<string, unknown>) => log('debug', scope, msg, extra),
    info: (msg: string, extra?: Record<string, unknown>) => log('info', scope, msg, extra),
    warn: (msg: string, extra?: Record<string, unknown>) => log('warn', scope, msg, extra),
    error: (msg: string, extra?: Record<string, unknown>) => log('error', scope, msg, extra),
  };
}
