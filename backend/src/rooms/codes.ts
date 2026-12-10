import crypto from 'node:crypto';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '../../../shared/constants';

/** Cryptographically random room code using an unambiguous alphabet. */
export function generateRoomCode(isTaken: (code: string) => boolean): string {
  for (let attempt = 0; attempt < 1000; attempt++) {
    const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    if (!isTaken(code)) return code;
  }
  throw new Error('Could not allocate a room code');
}

export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** 256-bit secret for host and player sessions. */
export function secureToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function secureId(): string {
  return crypto.randomUUID();
}
