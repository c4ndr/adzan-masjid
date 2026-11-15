import type { HijriDate } from './prayer-times';

export interface Phbi {
  name: string;
  hijriMonth: number;
  hijriDay: number;
}

export const PHBI_LIST: Phbi[] = [
  { name: 'Tahun Baru Islam', hijriMonth: 1, hijriDay: 1 },
  { name: 'Maulid Nabi Muhammad SAW', hijriMonth: 3, hijriDay: 12 },
  { name: "Isra Mi'raj", hijriMonth: 7, hijriDay: 27 },
  { name: 'Awal Ramadhan', hijriMonth: 9, hijriDay: 1 },
  { name: "Nuzulul Qur'an", hijriMonth: 9, hijriDay: 17 },
  { name: 'Idul Fitri', hijriMonth: 10, hijriDay: 1 },
  { name: 'Idul Adha', hijriMonth: 12, hijriDay: 10 },
];

export interface NearestPhbi {
  name: string;
  date: Date;
  daysUntil: number;
}

function dateOnly(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export async function fetchNearestPhbi(todayHijri: HijriDate, now: Date): Promise<NearestPhbi | null> {
  const results = await Promise.all(
    PHBI_LIST.map(async (phbi) => {
      const isUpcomingThisYear =
        phbi.hijriMonth > todayHijri.month ||
        (phbi.hijriMonth === todayHijri.month && phbi.hijriDay >= todayHijri.day);
      const targetYear = isUpcomingThisYear ? todayHijri.year : todayHijri.year + 1;
      const dateStr = `${String(phbi.hijriDay).padStart(2, '0')}-${String(phbi.hijriMonth).padStart(2, '0')}-${targetYear}`;

      try {
        const res = await fetch(`https://api.aladhan.com/v1/hToG/${dateStr}`);
        if (!res.ok) return null;
        const json = await res.json();
        const g = json.data.gregorian;
        const date = new Date(parseInt(g.year, 10), Number(g.month.number) - 1, parseInt(g.day, 10));
        return { name: phbi.name, date };
      } catch {
        return null;
      }
    })
  );

  const valid = results.filter((r): r is { name: string; date: Date } => r !== null);
  if (valid.length === 0) return null;

  const today = dateOnly(now).getTime();
  const withDays = valid.map((r) => ({
    ...r,
    daysUntil: Math.round((dateOnly(r.date).getTime() - today) / 86400000),
  }));

  withDays.sort((a, b) => a.daysUntil - b.daysUntil);
  return withDays[0];
}
