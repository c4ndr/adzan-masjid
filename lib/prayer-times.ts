export interface PrayerTimes {
  Imsak: string;
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Sunset: string;
  Maghrib: string;
  Isha: string;
}

export const PRAYER_LABELS: Record<keyof Omit<PrayerTimes, 'Sunrise' | 'Sunset' | 'Imsak'>, string> = {
  Fajr: 'Subuh',
  Dhuhr: 'Dzuhur',
  Asr: 'Ashar',
  Maghrib: 'Maghrib',
  Isha: 'Isya',
};

export const DEFAULT_IQOMAH_DELAYS = {
  Fajr: 20,
  Dhuhr: 10,
  Asr: 10,
  Maghrib: 5,
  Isha: 10,
};

export interface HijriDate {
  day: number;
  month: number;
  year: number;
}

export const HIJRI_MONTHS_ID = [
  'Muharram',
  'Safar',
  'Rabiul Awal',
  'Rabiul Akhir',
  'Jumadil Awal',
  'Jumadil Akhir',
  'Rajab',
  "Sya'ban",
  'Ramadhan',
  'Syawal',
  'Dzulkaidah',
  'Dzulhijjah',
];

export function formatHijriDate(h: HijriDate): string {
  return `${h.day} ${HIJRI_MONTHS_ID[h.month - 1]} ${h.year} H`;
}

export async function fetchPrayerTimes(
  latitude: number,
  longitude: number,
  calcMethod: number,
  date = new Date()
): Promise<{ timings: PrayerTimes; hijri: HijriDate }> {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const url = `https://api.aladhan.com/v1/timings/${day}-${month}-${year}?latitude=${latitude}&longitude=${longitude}&method=${calcMethod}`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Aladhan API error: ${res.status}`);
  const json = await res.json();
  const hijri = json.data.date.hijri;
  return {
    timings: json.data.timings as PrayerTimes,
    hijri: { day: parseInt(hijri.day, 10), month: hijri.month.number, year: parseInt(hijri.year, 10) },
  };
}

// Beda dari fetchPrayerTimes (butuh lat/lng masjid) — ini cuma konversi kalender Masehi->Hijriah
// polos, dipakai Dashboard /manajemen yang tidak perlu/punya koordinat masjid.
export async function fetchHijriDate(date = new Date()): Promise<HijriDate> {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const res = await fetch(`https://api.aladhan.com/v1/gToH/${day}-${month}-${year}`);
  if (!res.ok) throw new Error(`Aladhan API error: ${res.status}`);
  const json = await res.json();
  const hijri = json.data.hijri;
  return { day: parseInt(hijri.day, 10), month: hijri.month.number, year: parseInt(hijri.year, 10) };
}

export function timeStringToDate(hhmm: string, base = new Date()): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(base);
  d.setHours(h, m, 0, 0);
  return d;
}

export function hasJustPassed(now: Date, target: Date, graceSeconds = 2): boolean {
  const diff = now.getTime() - target.getTime();
  return diff >= 0 && diff < graceSeconds * 1000;
}
