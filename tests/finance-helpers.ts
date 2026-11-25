import { prisma } from './db-helpers';

export async function makeMosque(approvalThreshold = 1_000_000) {
  return prisma.mosque.create({ data: { name: 'Masjid Test', address: 'Jl. Test', approvalThreshold } });
}

export async function makeUser(email: string) {
  return prisma.user.create({ data: { name: email, email, passwordHash: 'x' } });
}

export async function makeMember(mosqueId: bigint, userId: bigint, role: 'chair' | 'treasurer' | 'secretary' | 'tv_operator' | 'viewer') {
  return prisma.member.create({ data: { mosqueId, userId, role } });
}

export async function seedFundsAndCategories(mosqueId: bigint) {
  const kasUmum = await prisma.fund.create({ data: { mosqueId, name: 'Kas Umum', type: 'operational' } });
  const zakat = await prisma.fund.create({ data: { mosqueId, name: 'Zakat', type: 'restricted' } });

  const infaq = await prisma.category.create({ data: { mosqueId, direction: 'in', name: 'Infaq Jumat' } });
  const utilitas = await prisma.category.create({ data: { mosqueId, direction: 'out', name: 'Utilitas' } });
  const transferOut = await prisma.category.create({ data: { mosqueId, direction: 'out', name: 'Transfer antar pos', isSystem: true } });
  const transferIn = await prisma.category.create({ data: { mosqueId, direction: 'in', name: 'Transfer antar pos', isSystem: true } });
  const koreksiOut = await prisma.category.create({ data: { mosqueId, direction: 'out', name: 'Koreksi', isSystem: true } });
  const koreksiIn = await prisma.category.create({ data: { mosqueId, direction: 'in', name: 'Koreksi', isSystem: true } });

  return { kasUmum, zakat, infaq, utilitas, transferOut, transferIn, koreksiOut, koreksiIn };
}

export async function makeProgram(mosqueId: bigint, fundId: bigint, budget: number) {
  return prisma.program.create({
    data: { mosqueId, fundId, name: 'Program Test', budget, startDate: new Date() },
  });
}

export async function makeAsset(mosqueId: bigint, code: string) {
  return prisma.asset.create({
    data: { mosqueId, code, name: 'Karpet Test', category: 'Perlengkapan', unit: 'unit', source: 'purchase' },
  });
}

export async function makeDisplayDevice(mosqueId: bigint, tokenHash: string) {
  return prisma.displayDevice.create({ data: { mosqueId, name: 'TV Test', tokenHash } });
}
