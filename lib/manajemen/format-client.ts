// Util murni, aman dipakai di client component — jangan import dari lib/manajemen/finance.ts
// di sana (lib itu tarik Prisma lewat lib/db, bukan buat jalan di browser).
export function formatRupiah(amount: number | string): string {
  const n = typeof amount === 'string' ? Number(amount) : amount;
  return `Rp ${n.toLocaleString('id-ID')}`;
}
