// Express + Socket.IO application factory (used by the server entry point and by tests).
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server } from 'socket.io';
import { adminRouter } from './api/admin';
import { publicRouter } from './api/public';
import { config } from './config';
import type { GameHistorySink, RoomTimings } from './game/Room';
import { errorHandler } from './middleware/errors';
import { RoomManager } from './rooms/RoomManager';
import { databaseHistory } from './services/gameHistory';
import { emitRoomClosed, emitRoomState, registerSocketHandlers } from './sockets/handlers';

export interface AppOptions {
  timings?: Partial<RoomTimings>;
  history?: GameHistorySink;
  staticDir?: string | null;
}

/** Origins allowed for CORS / Socket.IO. Same-origin requests are always allowed. */
export function isOriginAllowed(origin: string | undefined, hostHeader: string | undefined): boolean {
  if (!origin) return true; // same-origin navigation, curl, server-side
  if (config.allowedOrigins.includes('*')) return true;
  const o = origin.replace(/\/+$/, '');
  if (config.publicUrl && o === config.publicUrl) return true;
  if (config.allowedOrigins.includes(o)) return true;
  try {
    // Same host as the request (covers LAN IPs and any hostname the server is reached by).
    return !!hostHeader && new URL(o).host === hostHeader;
  } catch {
    return false;
  }
}

export function createApp(opts: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy === 'true');

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'img-src': ["'self'", 'data:', 'blob:', 'https:'],
          'connect-src': ["'self'", 'ws:', 'wss:'],
          'upgrade-insecure-requests': null,
        },
      },
      crossOriginOpenerPolicy: false,
      strictTransportSecurity: false, // Cloudflare / reverse proxy handles HSTS for public deployments
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  app.use(express.json({ limit: '10mb' }));

  // CORS for the API: same-origin by default, plus PUBLIC_URL and ALLOWED_ORIGINS.
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !isOriginAllowed(origin, req.headers.host)) return res.status(403).json({ error: 'Origin not allowed.' });
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 600, standardHeaders: 'draft-7', legacyHeaders: false }));

  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: true, // checked per-connection below (needs the Host header)
      credentials: true,
    },
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8_000,
    connectionStateRecovery: undefined,
  });
  io.use((socket, next) => {
    if (isOriginAllowed(socket.handshake.headers.origin, socket.handshake.headers.host)) next();
    else next(new Error('Origin not allowed'));
  });

  const manager = new RoomManager({
    timings: opts.timings,
    history: opts.history ?? databaseHistory,
    onChange: (room) => emitRoomState(io, room),
    onClosed: (room, reason) => emitRoomClosed(io, room, reason),
  });
  registerSocketHandlers(io, manager);

  app.use('/api', publicRouter(manager));
  app.use('/api/admin', adminRouter());
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use('/api', errorHandler);

  // Serve the built frontend (single page app for /, /play and /admin).
  const staticDir =
    opts.staticDir === null
      ? null
      : (opts.staticDir ?? [path.resolve(process.cwd(), 'dist/public'), path.resolve(__dirname, '../../../public')].find((p) => fs.existsSync(p)));
  if (staticDir && fs.existsSync(staticDir)) {
    app.use(
      express.static(staticDir, {
        index: false,
        setHeaders: (res, file) => {
          if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        },
      }),
    );
    const indexHtml = path.join(staticDir, 'index.html');
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  }
  app.use(errorHandler);

  return { app, server, io, manager };
}
