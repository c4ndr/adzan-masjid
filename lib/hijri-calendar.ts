import type { HijriDate } from './prayer-times';

// Konversi kalender Masehi<->Hijriah TANPA internet — dipakai cuma sebagai cadangan kalau
// api.aladhan.com (sumber utama) tidak terjangkau. Ini algoritma tabular/aritmetik kalender
// Islam (epoch Julian Day 1948440 = 1 Muharram 1 H), estimasi standar yang dipakai banyak
// pustaka offline serupa — BUKAN kalender resmi hasil rukyatul hilal Kemenag, jadi tanggalnya
// bisa selisih ±1 hari dari pengumuman resmi. Begitu internet tersambung lagi, Aladhan (sumber
// yang dipakai Kemenag) kembali jadi acuan utama.
function gregorianToJulianDay(year: number, month: number, day: number): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return (
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

function julianDayToGregorian(jd: number): { year: number; month: number; day: number } {
  let l = jd + 68569;
  const n = Math.floor((4 * l) / 146097);
  l = l - Math.floor((146097 * n + 3) / 4);
  const i = Math.floor((4000 * (l + 1)) / 1461001);
  l = l - Math.floor((1461 * i) / 4) + 31;
  const j = Math.floor((80 * l) / 2447);
  const day = l - Math.floor((2447 * j) / 80);
  l = Math.floor(j / 11);
  const month = j + 2 - 12 * l;
  const year = 100 * (n - 49) + i + l;
  return { year, month, day };
}

export function gregorianToHijri(date: Date): HijriDate {
  const jd = gregorianToJulianDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return { day, month, year };
}

export function hijriToGregorian(h: HijriDate): Date {
  const jd =
    Math.floor((11 * h.year + 3) / 30) +
    354 * h.year +
    30 * h.month -
    Math.floor((h.month - 1) / 2) +
    h.day +
    1948440 -
    385;
  const { year, month, day } = julianDayToGregorian(jd);
  return new Date(year, month - 1, day);
}
