import { NICKNAME_MAX_LENGTH } from '../../../shared/constants';

export type NicknameResult = { ok: true; nickname: string } | { ok: false; code: string; error: string };

// Letters (any script), digits, spaces and a few friendly symbols. No markup or control characters.
const ALLOWED = /^[\p{L}\p{M}\p{N} ._\-!?'@#&+*()]+$/u;

export function validateNickname(raw: unknown): NicknameResult {
  if (typeof raw !== 'string') return { ok: false, code: 'NICKNAME_REQUIRED', error: 'Please enter a nickname.' };
  const nickname = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (nickname.length < 2) return { ok: false, code: 'NICKNAME_TOO_SHORT', error: 'Nickname must be at least 2 characters.' };
  if ([...nickname].length > NICKNAME_MAX_LENGTH)
    return { ok: false, code: 'NICKNAME_TOO_LONG', error: `Nickname must be at most ${NICKNAME_MAX_LENGTH} characters.` };
  if (!ALLOWED.test(nickname))
    return { ok: false, code: 'NICKNAME_INVALID', error: 'Nickname can only use letters, numbers and simple symbols.' };
  return { ok: true, nickname };
}

/** Key used to detect duplicate nicknames (case and accent insensitive). */
export function nicknameKey(nickname: string): string {
  return nickname
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}
