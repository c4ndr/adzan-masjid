import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { prisma, resetDb } from './db-helpers';
import { getMembership, isLastActiveChair } from '@/lib/manajemen/access';
import { requireAction, requireAnyAction } from '@/lib/manajemen/guard';

beforeEach(resetDb);
afterAll(async () => {
  await prisma.$disconnect();
});

async function makeMosqueWithChair() {
  const mosque = await prisma.mosque.create({ data: { name: 'Masjid A', address: 'Jl. A' } });
  const user = await prisma.user.create({
    data: { name: 'Ketua A', email: `ketua-${mosque.id}@test.local`, passwordHash: 'x' },
  });
  const member = await prisma.member.create({ data: { mosqueId: mosque.id, userId: user.id, role: 'chair' } });
  return { mosque, user, member };
}

describe('Isolasi antar-masjid (mosque_id)', () => {
  it('pengguna masjid A ditolak saat mengakses data masjid B', async () => {
    const { user: userA } = await makeMosqueWithChair();
    const mosqueB = await prisma.mosque.create({ data: { name: 'Masjid B', address: 'Jl. B' } });

    const membership = await getMembership(userA.id, mosqueB.id);
    expect(membership).toBeNull();

    const guard = await requireAction({ id: userA.id, name: '', email: '', isSuperAdmin: false, mustResetPassword: false }, mosqueB.id, 'manageMembers');
    expect('error' in guard).toBe(true);
  });

  it('pengguna masjid A tetap bisa akses data masjidnya sendiri', async () => {
    const { user: userA, mosque: mosqueA } = await makeMosqueWithChair();
    const guard = await requireAction(
      { id: userA.id, name: '', email: '', isSuperAdmin: false, mustResetPassword: false },
      mosqueA.id,
      'manageMembers'
    );
    expect('error' in guard).toBe(false);
  });
});

describe('Ketua terakhir tidak bisa dinonaktifkan', () => {
  it('menolak kalau cuma ada satu chair aktif', async () => {
    const { mosque, member } = await makeMosqueWithChair();
    expect(await isLastActiveChair(mosque.id, member.id)).toBe(true);
  });

  it('boleh kalau ada chair aktif lain', async () => {
    const { mosque, member } = await makeMosqueWithChair();
    const secondChairUser = await prisma.user.create({
      data: { name: 'Ketua B', email: `ketua2-${mosque.id}@test.local`, passwordHash: 'x' },
    });
    await prisma.member.create({ data: { mosqueId: mosque.id, userId: secondChairUser.id, role: 'chair' } });

    expect(await isLastActiveChair(mosque.id, member.id)).toBe(false);
  });

  it('member non-chair tidak kena aturan ini', async () => {
    const { mosque } = await makeMosqueWithChair();
    const viewerUser = await prisma.user.create({
      data: { name: 'Viewer', email: `viewer-${mosque.id}@test.local`, passwordHash: 'x' },
    });
    const viewerMember = await prisma.member.create({
      data: { mosqueId: mosque.id, userId: viewerUser.id, role: 'viewer' },
    });
    expect(await isLastActiveChair(mosque.id, viewerMember.id)).toBe(false);
  });
});

describe('requireAnyAction (/api/files — folder bersama, bukan data per-mosque)', () => {
  it('viewer ditolak upload/hapus file tampilan TV', async () => {
    const { mosque } = await makeMosqueWithChair();
    const viewerUser = await prisma.user.create({
      data: { name: 'Viewer', email: `viewer2-${mosque.id}@test.local`, passwordHash: 'x' },
    });
    await prisma.member.create({ data: { mosqueId: mosque.id, userId: viewerUser.id, role: 'viewer' } });

    const guard = await requireAnyAction(
      { id: viewerUser.id, name: '', email: '', isSuperAdmin: false, mustResetPassword: false },
      'manageTvDisplay'
    );
    expect('error' in guard).toBe(true);
  });

  it('chair boleh upload/hapus file tampilan TV', async () => {
    const { user } = await makeMosqueWithChair();
    const guard = await requireAnyAction(
      { id: user.id, name: '', email: '', isSuperAdmin: false, mustResetPassword: false },
      'manageTvDisplay'
    );
    expect('error' in guard).toBe(false);
  });

  it('kalau punya banyak keanggotaan, cukup SALAH SATU yang berhak', async () => {
    const { mosque: mosqueA } = await makeMosqueWithChair();
    const mosqueB = await prisma.mosque.create({ data: { name: 'Masjid B2', address: 'Jl. B2' } });
    const user = await prisma.user.create({
      data: { name: 'Operator Ganda', email: `operator-${mosqueA.id}@test.local`, passwordHash: 'x' },
    });
    // viewer di masjid A (tidak berhak), tv_operator di masjid B (berhak manageTvDisplay).
    await prisma.member.create({ data: { mosqueId: mosqueA.id, userId: user.id, role: 'viewer' } });
    await prisma.member.create({ data: { mosqueId: mosqueB.id, userId: user.id, role: 'tv_operator' } });

    const guard = await requireAnyAction(
      { id: user.id, name: '', email: '', isSuperAdmin: false, mustResetPassword: false },
      'manageTvDisplay'
    );
    expect('error' in guard).toBe(false);
  });
});
