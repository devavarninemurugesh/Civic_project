import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

declare global {
  // eslint-disable-next-line no-var
  var __civicfixPrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__civicfixPrisma ??
  new PrismaClient({
    log: env.isProd ? ['error'] : env.isTest ? [] : ['warn', 'error'],
  });

if (!env.isProd) {
  globalThis.__civicfixPrisma = prisma;
}
