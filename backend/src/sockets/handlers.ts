// Real-time communication layer. Validates every event, enforces host/player
// permissions, and pushes role-specific room views to each socket.
import type { Server, Socket } from 'socket.io';
import type { ZodSchema } from 'zod';
import type { Ack, RoomSettings } from '../../../shared/types';
import { config } from '../config';
import { GameError } from '../game/errors';
import type { Room } from '../game/Room';
import { defaultSettings, RoomManager } from '../rooms/RoomManager';
import { validateNickname } from '../rooms/nickname';
import { createLogger } from '../services/logger';
import { KeyedLimiter, TokenBucket } from './rateLimit';
import {
  createRoomSchema,
  emptySchema,
  hostReconnectSchema,
  joinRoomSchema,
  kickSchema,
  reconnectPlayerSchema,
  submitAnswerSchema,
  updateSettingsSchema,
} from './schemas';

const log = createLogger('socket');

interface SocketData {
  role?: 'host' | 'player';
  roomCode?: string;
  playerId?: string;
  bucket: TokenBucket;
}

type AckFn = (res: Ack) => void;
type AppSocket = Socket<any, any, any, SocketData>;

/** Push each connected socket its own role-specific view of the room. */
export function emitRoomState(io: Server, room: Room) {
  if (room.hostSocketId) io.to(room.hostSocketId).emit('room_state', room.hostView());
  for (const p of room.players.values()) {
    if (p.socketId) {
      const view = room.playerView(p.id);
      if (view) io.to(p.socketId).emit('room_state', view);
    }
  }
}

export function emitRoomClosed(io: Server, room: Room, reason: string) {
  io.to(room.code).emit('room_closed', { reason });
  io.in(room.code).socketsLeave(room.code);
}

export function registerSocketHandlers(io: Server, manager: RoomManager) {
  const joinLimiter = new KeyedLimiter(60, 1); // 60 join attempts, refills 1 per second per IP

  function ipOf(socket: AppSocket): string {
    const fwd = socket.handshake.headers['cf-connecting-ip'] || socket.handshake.headers['x-forwarded-for'];
    const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0];
    return (first || socket.handshake.address || 'unknown').trim();
  }

  function baseUrlFrom(socket: AppSocket, clientOrigin?: string): string {
    if (clientOrigin) return clientOrigin;
    const h = socket.handshake.headers;
    const proto = (h['x-forwarded-proto'] as string | undefined)?.split(',')[0] || (socket.handshake.secure ? 'https' : 'http');
    return `${proto}://${h['x-forwarded-host'] || h.host || `localhost:${config.port}`}`;
  }

  /** Wraps a handler with rate limiting, schema validation and error-to-ack conversion. */
  function on<T>(socket: AppSocket, event: string, schema: ZodSchema<T>, handler: (data: T, ack: AckFn) => Promise<void> | void) {
    socket.on(event, async (raw: unknown, maybeAck?: unknown) => {
      // Support emits without payload: socket.emit('x', ack)
      let payload = raw;
      let ackCandidate = maybeAck;
      if (typeof raw === 'function' && maybeAck === undefined) {
        ackCandidate = raw;
        payload = undefined;
      }
      const ack: AckFn = typeof ackCandidate === 'function' ? (ackCandidate as AckFn) : () => undefined;
      if (!socket.data.bucket.take()) {
        ack({ ok: false, code: 'RATE_LIMITED', error: 'Too many requests. Slow down a little.' });
        return;
      }
      const parsed = schema.safeParse(payload);
      if (!parsed.success) {
        ack({ ok: false, code: 'INVALID_REQUEST', error: 'Invalid request.' });
        return;
      }
      try {
        await handler(parsed.data, ack);
      } catch (err) {
        if (err instanceof GameError) ack({ ok: false, code: err.code, error: err.message });
        else {
          log.error(`Unhandled error in ${event}`, { error: String(err) });
          ack({ ok: false, code: 'SERVER_ERROR', error: 'Something went wrong on the server.' });
        }
      }
    });
  }

  function hostRoom(socket: AppSocket): Room {
    const { role, roomCode } = socket.data;
    const room = roomCode ? manager.get(roomCode) : undefined;
    if (role !== 'host' || !room || room.hostSocketId !== socket.id)
      throw new GameError('NOT_HOST', 'Only the host can do that.');
    return room;
  }

  /** The host, or the room leader (first player to join) acting from their phone. */
  function controllerRoom(socket: AppSocket): Room {
    if (socket.data.role === 'host') return hostRoom(socket);
    const { room, player } = playerContext(socket);
    if (!room.isLeader(player.id)) throw new GameError('NOT_LEADER', 'Only the host or the room leader can do that.');
    return room;
  }

  function playerContext(socket: AppSocket) {
    const { role, roomCode, playerId } = socket.data;
    const room = roomCode ? manager.get(roomCode) : undefined;
    const player = room && playerId ? room.players.get(playerId) : undefined;
    if (role !== 'player' || !room || !player || player.socketId !== socket.id)
      throw new GameError('NOT_IN_ROOM', 'You are not in this room.');
    return { room, player };
  }

  /** A socket can only belong to one room at a time. */
  function detach(socket: AppSocket) {
    const { role, roomCode } = socket.data;
    const room = roomCode ? manager.get(roomCode) : undefined;
    if (room) {
      if (role === 'host') room.detachHost(socket.id);
      else if (role === 'player') room.detachPlayer(socket.id);
      socket.leave(room.code);
    }
    socket.data.role = undefined;
    socket.data.roomCode = undefined;
    socket.data.playerId = undefined;
  }

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as AppSocket;
    socket.data.bucket = new TokenBucket(30, 15);

    // ─────────────── host events ───────────────

    on(socket, 'create_room', createRoomSchema, async (data, ack) => {
      detach(socket);
      const settings: RoomSettings = { ...defaultSettings(), ...(data.settings ?? {}) };
      settings.maxPlayers = Math.min(settings.maxPlayers, config.maxPlayersPerRoom);
      const room = await manager.createRoom(settings, baseUrlFrom(socket, data.origin));
      socket.data.role = 'host';
      socket.data.roomCode = room.code;
      socket.join(room.code);
      room.attachHost(socket.id);
      ack({ ok: true, data: { roomCode: room.code, hostToken: room.hostToken } });
    });

    on(socket, 'host_reconnect', hostReconnectSchema, async (data, ack) => {
      const room = manager.get(data.roomCode);
      if (!room || room.hostToken !== data.hostToken) throw new GameError('ROOM_NOT_FOUND', 'That room no longer exists.');
      detach(socket);
      const previous = room.hostSocketId;
      if (previous && previous !== socket.id) {
        io.to(previous).emit('host_replaced');
        io.sockets.sockets.get(previous)?.disconnect(true);
      }
      await manager.setJoinBase(room, baseUrlFrom(socket, data.origin));
      socket.data.role = 'host';
      socket.data.roomCode = room.code;
      socket.join(room.code);
      room.attachHost(socket.id);
      ack({ ok: true, data: { roomCode: room.code } });
    });

    on(socket, 'update_settings', updateSettingsSchema, async (data, ack) => {
      const room = controllerRoom(socket);
      const patch = { ...data.settings };
      if (patch.maxPlayers) patch.maxPlayers = Math.min(patch.maxPlayers, config.maxPlayersPerRoom);
      await room.updateSettings(patch);
      ack({ ok: true });
    });

    on(socket, 'kick_player', kickSchema, (data, ack) => {
      const room = hostRoom(socket);
      const player = room.kickPlayer(data.playerId);
      if (player.socketId) {
        const s = io.sockets.sockets.get(player.socketId);
        s?.emit('kicked');
        if (s) {
          s.leave(room.code);
          s.data.role = undefined;
          s.data.roomCode = undefined;
          s.data.playerId = undefined;
        }
      }
      ack({ ok: true });
    });

    on(socket, 'start_game', emptySchema, async (_data, ack) => {
      await controllerRoom(socket).startGame();
      ack({ ok: true });
    });

    on(socket, 'host_next', emptySchema, (_data, ack) => {
      hostRoom(socket).hostNext();
      ack({ ok: true });
    });

    on(socket, 'end_game', emptySchema, (_data, ack) => {
      hostRoom(socket).endGame();
      ack({ ok: true });
    });

    on(socket, 'play_again', emptySchema, (_data, ack) => {
      controllerRoom(socket).playAgain();
      ack({ ok: true });
    });

    on(socket, 'close_room', emptySchema, (_data, ack) => {
      const room = hostRoom(socket);
      room.close('HOST_CLOSED');
      socket.data.role = undefined;
      socket.data.roomCode = undefined;
      ack({ ok: true });
    });

    // ─────────────── player events ───────────────

    on(socket, 'join_room', joinRoomSchema, (data, ack) => {
      if (!joinLimiter.take(ipOf(socket)))
        throw new GameError('RATE_LIMITED', 'Too many join attempts. Please wait a moment.');
      const room = manager.get(data.roomCode);
      if (!room || room.closed) throw new GameError('ROOM_NOT_FOUND', 'Room not found. Check the code on the TV.');
      const nick = validateNickname(data.nickname);
      if (!nick.ok) throw new GameError(nick.code, nick.error);
      detach(socket);
      const player = room.addPlayer(nick.nickname, config.maxPlayersPerRoom);
      socket.data.role = 'player';
      socket.data.roomCode = room.code;
      socket.data.playerId = player.id;
      socket.join(room.code);
      room.attachPlayer(player, socket.id);
      ack({ ok: true, data: { playerId: player.id, sessionToken: player.token, roomCode: room.code, nickname: player.nickname } });
    });

    on(socket, 'reconnect_player', reconnectPlayerSchema, (data, ack) => {
      if (!joinLimiter.take(ipOf(socket)))
        throw new GameError('RATE_LIMITED', 'Too many attempts. Please wait a moment.');
      const room = manager.get(data.roomCode);
      const player = room?.findPlayerByToken(data.sessionToken);
      if (!room || !player) throw new GameError('SESSION_NOT_FOUND', 'Your previous session has ended. Please join again.');
      detach(socket);
      const previous = player.socketId;
      if (previous && previous !== socket.id) {
        // Same player opened a second tab or the old connection is stale: keep only the newest.
        const old = io.sockets.sockets.get(previous);
        if (old) {
          old.data.role = undefined;
          old.data.roomCode = undefined;
          old.data.playerId = undefined;
          old.emit('session_replaced');
          old.leave(room.code);
        }
      }
      socket.data.role = 'player';
      socket.data.roomCode = room.code;
      socket.data.playerId = player.id;
      socket.join(room.code);
      room.attachPlayer(player, socket.id);
      ack({ ok: true, data: { playerId: player.id, roomCode: room.code, nickname: player.nickname } });
    });

    on(socket, 'leave_room', emptySchema, (_data, ack) => {
      const { room, player } = playerContext(socket);
      room.removePlayer(player.id);
      socket.leave(room.code);
      socket.data.role = undefined;
      socket.data.roomCode = undefined;
      socket.data.playerId = undefined;
      ack({ ok: true });
    });

    on(socket, 'submit_answer', submitAnswerSchema, (data, ack) => {
      const { room, player } = playerContext(socket);
      const res = room.submitAnswer(player.id, data.questionIndex, data.answer);
      ack({ ok: true, data: { answerText: res.display } });
    });

    socket.on('disconnect', () => detach(socket));
  });

}
