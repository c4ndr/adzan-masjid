import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/manajemen/session';
import { requireAction } from '@/lib/manajemen/guard';
import { writeAuditLog } from '@/lib/manajemen/audit';
import { getClientIp } from '@/lib/manajemen/request-ip';

const DEFAULT_IQOMAH_DELAYS = { Fajr: 20, Dhuhr: 10, Asr: 10, Maghrib: 5, Isha: 10 };

function serialize(mosque: {
  id: bigint;
  name: string;
  address: string;
  logoPath: string | null;
  timezone: string;
  approvalThreshold: bigint;
  qrisImagePath: string | null;
  status: string;
  latitude: number | null;
  longitude: number | null;
  calcMethod: number;
  iqomahDelays: unknown;
}) {
  return {
    id: mosque.id.toString(),
    name: mosque.name,
    address: mosque.address,
    logoPath: mosque.logoPath,
    timezone: mosque.timezone,
    approvalThreshold: Number(mosque.approvalThreshold),
    qrisImagePath: mosque.qrisImagePath,
    status: mosque.status,
    // Fase 2 unifikasi: lokasi & metode hitung jadwal sholat (pindahan Firestore mosque/config).
    latitude: mosque.latitude,
    longitude: mosque.longitude,
    calcMethod: mosque.calcMethod,
    iqomahDelays: { ...DEFAULT_IQOMAH_DELAYS, ...(mosque.iqomahDelays as object | null) },
  };
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const mosqueId = BigInt(req.nextUrl.searchParams.get('mosqueId') || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  // Baca profil masjid (termasuk batas persetujuan) dibolehkan semua peran yang bisa lihat
  // laporan — Bendahara/Sekretaris perlu tahu batasnya waktu catat pengeluaran. Yang
  // dibatasi cuma Ketua-only adalah MENGUBAHNYA (lihat PATCH di bawah).
  const guard = await requireAction(user, mosqueId, 'viewDashboardReports');
  if ('error' in guard) return guard.error;

  const mosque = await prisma.mosque.findUnique({ where: { id: mosqueId } });
  if (!mosque) return NextResponse.json({ error: 'Masjid tidak ditemukan' }, { status: 404 });

  return NextResponse.json({ mosque: serialize(mosque) });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const mosqueId = BigInt(body?.mosqueId || '0');
  if (!mosqueId) return NextResponse.json({ error: 'mosqueId wajib diisi' }, { status: 400 });

  const guard = await requireAction(user, mosqueId, 'mosqueSettings');
  if ('error' in guard) return guard.error;

  const existing = await prisma.mosque.findUnique({ where: { id: mosqueId } });
  if (!existing) return NextResponse.json({ error: 'Masjid tidak ditemukan' }, { status: 404 });

  // "status" (active/suspended) sengaja TIDAK bisa diubah lewat sini — itu hak Super Admin
  // (kelola masjid & langganan), bukan Ketua masjid itu sendiri.
  const data: Record<string, unknown> = {};
  if (typeof body.name === 'string' && body.name.trim()) data.name = body.name.trim();
  if (typeof body.address === 'string') data.address = body.address.trim();
  if (typeof body.logoPath === 'string' || body.logoPath === null) data.logoPath = body.logoPath;
  if (typeof body.timezone === 'string' && body.timezone.trim()) data.timezone = body.timezone.trim();
  if (typeof body.qrisImagePath === 'string' || body.qrisImagePath === null) data.qrisImagePath = body.qrisImagePath;
  if (body.approvalThreshold !== undefined) {
    const n = Number(body.approvalThreshold);
    if (!Number.isInteger(n) || n <= 0) {
      return NextResponse.json({ error: 'Batas persetujuan harus bilangan bulat positif' }, { status: 400 });
    }
    data.approvalThreshold = BigInt(n);
  }
  if (Number.isFinite(Number(body.latitude))) data.latitude = Number(body.latitude);
  if (Number.isFinite(Number(body.longitude))) data.longitude = Number(body.longitude);
  if (Number.isFinite(Number(body.calcMethod))) data.calcMethod = Math.round(Number(body.calcMethod));
  if (body.iqomahDelays && typeof body.iqomahDelays === 'object') {
    data.iqomahDelays = {
      Fajr: Math.max(0, Math.round(Number(body.iqomahDelays.Fajr) || 0)),
      Dhuhr: Math.max(0, Math.round(Number(body.iqomahDelays.Dhuhr) || 0)),
      Asr: Math.max(0, Math.round(Number(body.iqomahDelays.Asr) || 0)),
      Maghrib: Math.max(0, Math.round(Number(body.iqomahDelays.Maghrib) || 0)),
      Isha: Math.max(0, Math.round(Number(body.iqomahDelays.Isha) || 0)),
    };
  }

  const updated = await prisma.mosque.update({ where: { id: mosqueId }, data });

  await writeAuditLog({
    mosqueId,
    userId: user.id,
    action: 'mosque.settings_updated',
    entityType: 'mosque',
    entityId: mosqueId.toString(),
    before: { name: existing.name, approvalThreshold: existing.approvalThreshold.toString() },
    after: { name: updated.name, approvalThreshold: updated.approvalThreshold.toString() },
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ mosque: serialize(updated) });
}
