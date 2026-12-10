// BrainLah server entry point.
import { createApp } from './app';
import { config } from './config';
import { prisma } from './database/prisma';
import { runSeed } from './database/seed';
import { createLogger } from './services/logger';
import os from 'node:os';

const log = createLogger('server');

function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}

async function main() {
  await prisma.$connect();
  await runSeed();

  const { server, io, manager } = createApp();
  manager.startCleanup();

  server.listen(config.port, config.host, () => {
    log.info(`BrainLah is running on port ${config.port} (${config.nodeEnv})`);
    if (config.publicUrl) log.info(`Public URL: ${config.publicUrl}`);
    for (const ip of lanAddresses()) log.info(`On your network: http://${ip}:${config.port}`);
  });

  const shutdown = (signal: string) => {
    log.info(`${signal} received, shutting down`);
    manager.stopCleanup();
    manager.closeAll('SERVER_SHUTDOWN');
    io.close();
    server.close(() => {
      prisma.$disconnect().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  log.error('Failed to start', { error: err instanceof Error ? err.stack : String(err) });
  process.exit(1);
});
