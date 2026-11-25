import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { makeMosque, makeUser, makeAsset } from './finance-helpers';
import { generateAssetCode, updateAssetFields } from '@/lib/manajemen/assets';
import { roleCan } from '@/lib/manajemen/rbac';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

describe('BR-40: kode aset otomatis per masjid, tidak pernah dipakai ulang', () => {
  it('urut INV-001, INV-002, ...', async () => {
    const mosque = await makeMosque();
    expect(await generateAssetCode(mosque.id)).toBe('INV-001');
    await makeAsset(mosque.id, 'INV-001');
    expect(await generateAssetCode(mosque.id)).toBe('INV-002');
  });

  it('kode aset yang sudah diarsipkan tidak dipakai ulang', async () => {
    const mosque = await makeMosque();
    const asset = await makeAsset(mosque.id, 'INV-001');
    await prisma.asset.update({ where: { id: asset.id }, data: { isArchived: true } });
    expect(await generateAssetCode(mosque.id)).toBe('INV-002');
  });

  it('kode per masjid independen — masjid lain mulai dari INV-001 lagi', async () => {
    const mosqueA = await makeMosque();
    const mosqueB = await makeMosque();
    await makeAsset(mosqueA.id, 'INV-001');
    expect(await generateAssetCode(mosqueB.id)).toBe('INV-001');
  });
});

describe('BR-41: perubahan kondisi/lokasi aset tersimpan sebagai riwayat', () => {
  it('ubah kondisi mencatat satu baris riwayat', async () => {
    const mosque = await makeMosque();
    const user = await makeUser('a@test.local');
    const asset = await makeAsset(mosque.id, 'INV-001');

    await updateAssetFields(asset.id, { condition: 'needs_service' }, user.id);

    const histories = await prisma.assetHistory.findMany({ where: { assetId: asset.id } });
    expect(histories).toHaveLength(1);
    expect(histories[0].field).toBe('condition');
    expect(histories[0].oldValue).toBe('good');
    expect(histories[0].newValue).toBe('needs_service');
  });

  it('ubah lokasi mencatat riwayat, ubah field lain (nama) tidak', async () => {
    const mosque = await makeMosque();
    const user = await makeUser('a@test.local');
    const asset = await makeAsset(mosque.id, 'INV-001');

    await updateAssetFields(asset.id, { location: 'Gudang belakang', name: 'Karpet baru' }, user.id);

    const histories = await prisma.assetHistory.findMany({ where: { assetId: asset.id } });
    expect(histories).toHaveLength(1);
    expect(histories[0].field).toBe('location');

    const updated = await prisma.asset.findUnique({ where: { id: asset.id } });
    expect(updated?.name).toBe('Karpet baru');
  });

  it('tidak ada perubahan kondisi/lokasi -> tidak ada riwayat baru', async () => {
    const mosque = await makeMosque();
    const user = await makeUser('a@test.local');
    const asset = await makeAsset(mosque.id, 'INV-001');

    await updateAssetFields(asset.id, { condition: 'good' }, user.id); // sama dengan nilai sekarang

    const histories = await prisma.assetHistory.findMany({ where: { assetId: asset.id } });
    expect(histories).toHaveLength(0);
  });
});

describe('BR-42: dokumen aset wakaf hanya bisa dibuka Ketua & Sekretaris', () => {
  it('cuma chair dan secretary yang punya akses openWaqfDocuments', () => {
    expect(roleCan('chair', 'openWaqfDocuments')).toBe(true);
    expect(roleCan('secretary', 'openWaqfDocuments')).toBe(true);
    expect(roleCan('treasurer', 'openWaqfDocuments')).toBe(false);
    expect(roleCan('tv_operator', 'openWaqfDocuments')).toBe(false);
    expect(roleCan('viewer', 'openWaqfDocuments')).toBe(false);
  });
});
