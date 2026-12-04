import type { MemberRole } from '@prisma/client';

// Transkrip langsung dari PRD bagian 3 (tabel Peran & hak akses). "manage_mosques" khusus
// super admin lintas-masjid, dicek terpisah (lihat isSuperAdmin), bukan lewat tabel peran ini.
export type ManagementAction =
  | 'manageMembers'
  | 'viewDashboardReports'
  | 'viewCashbookDetailEvidence'
  | 'recordIncome'
  | 'recordExpense'
  | 'approveRejectExpense'
  | 'correctTransaction'
  | 'hardDeleteTransaction'
  | 'hardDeleteFund'
  | 'transferBetweenFunds'
  | 'manageFundsCategories'
  | 'managePrograms'
  | 'manageAssets'
  | 'openWaqfDocuments'
  | 'manageDutySchedules'
  | 'manageTvDisplay'
  | 'manageCctv'
  | 'viewAuditLog'
  | 'mosqueSettings';

const ROLE_ACTIONS: Record<ManagementAction, MemberRole[]> = {
  manageMembers: ['chair'],
  viewDashboardReports: ['chair', 'treasurer', 'secretary', 'viewer'],
  viewCashbookDetailEvidence: ['chair', 'treasurer', 'secretary', 'viewer'],
  recordIncome: ['chair', 'treasurer'],
  recordExpense: ['chair', 'treasurer', 'secretary'],
  approveRejectExpense: ['chair'],
  correctTransaction: ['chair', 'treasurer'],
  // Di luar PRD (BR-09/BR-12 aslinya tidak izinkan hapus permanen sama sekali) — ditambah
  // atas permintaan eksplisit pemilik, sengaja dibatasi Ketua saja + wajib ketik frasa
  // konfirmasi (lihat CONFIRM_PHRASE di lib/manajemen/finance.ts) karena melewati semua
  // perlindungan ledger beraudit yang ada.
  hardDeleteTransaction: ['chair'],
  hardDeleteFund: ['chair'],
  transferBetweenFunds: ['chair', 'treasurer'],
  manageFundsCategories: ['chair', 'treasurer'],
  managePrograms: ['chair', 'treasurer', 'secretary'],
  manageAssets: ['chair', 'secretary'],
  openWaqfDocuments: ['chair', 'secretary'],
  manageDutySchedules: ['chair', 'secretary'],
  manageTvDisplay: ['chair', 'secretary', 'tv_operator'],
  // Sengaja tidak termasuk tv_operator — CCTV lebih sensitif (rekaman live jamaah/bangunan)
  // dibanding sekadar atur konten TV. Mudah diubah kalau Candra mau peran lain ikut akses.
  manageCctv: ['chair', 'secretary'],
  viewAuditLog: ['chair', 'treasurer'],
  mosqueSettings: ['chair'],
};

export function roleCan(role: MemberRole, action: ManagementAction): boolean {
  return ROLE_ACTIONS[action].includes(role);
}

// viewer boleh lihat buku kas (viewCashbookDetailEvidence) tapi TANPA lampiran bukti —
// bedanya cuma di satu field ini, jadi dicek terpisah dari roleCan di atas.
export function roleCanSeeAttachments(role: MemberRole): boolean {
  return role !== 'viewer';
}
