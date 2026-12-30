import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { ensureUploadDir } from './lib/upload.js';
import { initSocket } from './lib/socket.js';
import { startScheduler, stopScheduler } from './lib/scheduler.js';

const app = createApp();
const server = http.createServer(app);
initSocket(server);

async function start() {
  try {
    ensureUploadDir();
    await prisma.$connect();
    startScheduler(60_000);
    server.listen(env.PORT, () => {
      console.log(`CivicFix server running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (err) {
    console.error('Failed to start CivicFix server:', err);
    process.exit(1);
  }
}

async function shutdown(signal: string) {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  stopScheduler();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void start();
