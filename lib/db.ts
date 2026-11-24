import { PrismaClient } from '@prisma/client';

// Satu instance dipakai ulang lintas hot-reload dev server (pola standar Next.js+Prisma) —
// tanpa ini, tiap reload bikin koneksi MySQL baru dan lama-lama kehabisan connection pool.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
