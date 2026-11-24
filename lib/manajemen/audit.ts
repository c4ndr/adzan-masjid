import { prisma } from '@/lib/db';

// BR 8.15: audit log untuk login, aksi keuangan, perubahan peran, perubahan setting TV, dst.
// Hanya INSERT — tidak ada fungsi update/delete yang disediakan dengan sengaja.
export async function writeAuditLog(entry: {
  mosqueId?: bigint | null;
  userId?: bigint | null;
  action: string;
  entityType?: string;
  entityId?: string;
  before?: unknown;
  after?: unknown;
  ipAddress?: string | null;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      mosqueId: entry.mosqueId ?? null,
      userId: entry.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before === undefined ? undefined : (entry.before as object),
      after: entry.after === undefined ? undefined : (entry.after as object),
      ipAddress: entry.ipAddress ?? null,
    },
  });
}
