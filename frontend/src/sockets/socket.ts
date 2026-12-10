// Single Socket.IO connection to the same origin that served the page
// (works on LAN, localhost and behind Cloudflare Tunnel with wss://).
import { io, type Socket } from 'socket.io-client';
import type { Ack } from '@shared/types';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
      timeout: 8000,
    });
  }
  return socket;
}

export function emitAck<T = unknown>(event: string, payload?: unknown, timeoutMs = 8000): Promise<Ack<T>> {
  const s = getSocket();
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, code: 'CONNECTION_ERROR', error: 'Request timed out' }), timeoutMs);
    const cb = (res: Ack<T>) => {
      clearTimeout(timer);
      resolve(res ?? { ok: false, code: 'SERVER_ERROR' });
    };
    if (payload === undefined) s.emit(event, cb);
    else s.emit(event, payload, cb);
  });
}
