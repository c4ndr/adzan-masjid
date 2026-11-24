// MySQL DATE (@db.Date) tidak punya zona waktu — nilai JS Date yang dikirim Prisma
// diserialisasi pakai KALENDER UTC dari Date itu. Kalau batas tanggal query dibuat pakai
// constructor LOKAL (new Date(y,m,d) = tengah malam waktu server), di server WIB (UTC+7)
// itu jadi "mundur" satu hari saat dibandingkan ke kolom DATE (tengah malam WIB = jam 17:00
// UTC hari SEBELUMNYA). Semua batas tanggal yang dipakai untuk query/filter kolom DATE
// WAJIB lewat fungsi ini, bukan `new Date(y, m, d)` biasa.
export function utcDateOnly(year: number, monthIndex0: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex0, day));
}
