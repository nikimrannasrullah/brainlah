// Small wrappers around localStorage for host and player sessions (used for reconnection).
import type { Language } from '@shared/constants';

const HOST_KEY = 'brainlah.host';
const PLAYER_KEY = 'brainlah.player';
const UI_LANG_KEY = 'brainlah.lang';
const NICK_KEY = 'brainlah.nickname';

export interface HostSession {
  roomCode: string;
  hostToken: string;
}
export interface PlayerSession {
  roomCode: string;
  sessionToken: string;
  playerId: string;
  nickname: string;
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode etc. */
  }
}

export const storage = {
  getHost: () => read<HostSession>(HOST_KEY),
  setHost: (s: HostSession | null) => write(HOST_KEY, s),
  getPlayer: () => read<PlayerSession>(PLAYER_KEY),
  setPlayer: (s: PlayerSession | null) => write(PLAYER_KEY, s),
  getLang: (): Language => (read<Language>(UI_LANG_KEY) === 'ms' ? 'ms' : 'en'),
  setLang: (l: Language) => write(UI_LANG_KEY, l),
  getNickname: () => read<string>(NICK_KEY) ?? '',
  setNickname: (n: string) => write(NICK_KEY, n),
};
