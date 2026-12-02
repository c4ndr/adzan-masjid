import { describe, it, expect } from 'vitest';
import { roleCan, roleCanSeeAttachments, type ManagementAction } from '@/lib/manajemen/rbac';

const ALL_ACTIONS: ManagementAction[] = [
  'manageMembers',
  'viewDashboardReports',
  'viewCashbookDetailEvidence',
  'recordIncome',
  'recordExpense',
  'approveRejectExpense',
  'correctTransaction',
  'hardDeleteTransaction',
  'hardDeleteFund',
  'transferBetweenFunds',
  'manageFundsCategories',
  'managePrograms',
  'manageAssets',
  'openWaqfDocuments',
  'manageDutySchedules',
  'manageTvDisplay',
  'viewAuditLog',
  'mosqueSettings',
];

describe('RBAC — PRD Tahap 1', () => {
  it('Viewer tidak bisa mengubah apa pun — cuma boleh lihat', () => {
    const writeActions = ALL_ACTIONS.filter(
      (a) => a !== 'viewDashboardReports' && a !== 'viewCashbookDetailEvidence'
    );
    for (const action of writeActions) {
      expect(roleCan('viewer', action), `viewer seharusnya tidak bisa ${action}`).toBe(false);
    }
    expect(roleCan('viewer', 'viewDashboardReports')).toBe(true);
    expect(roleCan('viewer', 'viewCashbookDetailEvidence')).toBe(true);
    // Viewer lihat buku kas TANPA bukti.
    expect(roleCanSeeAttachments('viewer')).toBe(false);
  });

  it('Operator TV tidak bisa membuka keuangan — cuma akses Tampilan TV', () => {
    expect(roleCan('tv_operator', 'viewCashbookDetailEvidence')).toBe(false);
    expect(roleCan('tv_operator', 'recordIncome')).toBe(false);
    expect(roleCan('tv_operator', 'recordExpense')).toBe(false);
    expect(roleCan('tv_operator', 'viewDashboardReports')).toBe(false);
    expect(roleCan('tv_operator', 'manageTvDisplay')).toBe(true);
  });

  it('Ketua punya akses penuh ke aksi keuangan & pengurus', () => {
    expect(roleCan('chair', 'manageMembers')).toBe(true);
    expect(roleCan('chair', 'approveRejectExpense')).toBe(true);
    expect(roleCan('chair', 'mosqueSettings')).toBe(true);
  });

  it('Bendahara tidak bisa menyetujui pengeluaran atau kelola pengurus', () => {
    expect(roleCan('treasurer', 'approveRejectExpense')).toBe(false);
    expect(roleCan('treasurer', 'manageMembers')).toBe(false);
    expect(roleCan('treasurer', 'recordExpense')).toBe(true);
  });

  it('Sekretaris tidak bisa menyetujui pengeluaran atau catat pemasukan', () => {
    expect(roleCan('secretary', 'approveRejectExpense')).toBe(false);
    expect(roleCan('secretary', 'recordIncome')).toBe(false);
    expect(roleCan('secretary', 'recordExpense')).toBe(true);
  });

  it('Hapus permanen (di luar BR-09/BR-12) cuma boleh Ketua', () => {
    expect(roleCan('chair', 'hardDeleteTransaction')).toBe(true);
    expect(roleCan('chair', 'hardDeleteFund')).toBe(true);
    for (const role of ['treasurer', 'secretary', 'tv_operator', 'viewer'] as const) {
      expect(roleCan(role, 'hardDeleteTransaction'), `${role} seharusnya tidak bisa hapus permanen transaksi`).toBe(false);
      expect(roleCan(role, 'hardDeleteFund'), `${role} seharusnya tidak bisa hapus permanen pos dana`).toBe(false);
    }
  });
});
