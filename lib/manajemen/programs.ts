import { prisma } from '@/lib/db';
import type { ProgramStatus } from '@prisma/client';

export const PROGRAM_STATUSES: ProgramStatus[] = ['planning', 'running', 'routine', 'done', 'archived'];

export function isValidProgramStatus(value: unknown): value is ProgramStatus {
  return PROGRAM_STATUSES.includes(value as ProgramStatus);
}

// BR-30: realisasi = Σ transaksi "out" approved pada program ini; terkumpul (penggalangan)
// = Σ transaksi "in" approved pada program ini. SELALU dihitung ulang dari transaksi, sama
// seperti saldo pos dana (lihat computeFundBalance di finance.ts) — tidak disimpan di kolom.
export async function computeProgramProgress(programId: bigint): Promise<{ realized: bigint; collected: bigint }> {
  const [outAgg, inAgg] = await Promise.all([
    prisma.transaction.aggregate({
      where: { programId, direction: 'out', status: 'approved' },
      _sum: { amount: true },
    }),
    prisma.transaction.aggregate({
      where: { programId, direction: 'in', status: 'approved' },
      _sum: { amount: true },
    }),
  ]);
  return {
    realized: outAgg._sum.amount ?? BigInt(0),
    collected: inAgg._sum.amount ?? BigInt(0),
  };
}

// BR-31: program yang sudah punya transaksi (berapa pun jumlahnya, status apa pun) tidak
// bisa dihapus — hanya diarsipkan.
export async function programHasTransactions(programId: bigint): Promise<boolean> {
  const count = await prisma.transaction.count({ where: { programId } });
  return count > 0;
}
