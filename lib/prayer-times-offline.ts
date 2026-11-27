import { CalculationMethod, Coordinates, PrayerTimes as AdhanPrayerTimes } from 'adhan';
import type { PrayerTimes } from './prayer-times';

// Cadangan OFFLINE kalau api.aladhan.com (sumber utama) tidak terjangkau — dihitung murni
// astronomis di perangkat sendiri (paket "adhan"), tidak butuh internet sama sekali. Dipetakan
// dari CALC_METHODS (lib/calc-methods.ts, angka ID gaya Aladhan) ke parameter astronomis
// terdekat. Kemenag RI & JAKIM Malaysia sama-sama pakai standar kawasan MABIMS (sudut Subuh
// 20°, Isya 18°) — "adhan" tidak punya preset bernama keduanya, jadi dibuat manual lewat
// CalculationMethod.Other(). HASILNYA ESTIMASI, bisa beda beberapa menit dari Aladhan — cukup
// akurat buat jaga tampilan tetap jalan saat tidak ada internet, bukan pengganti permanen.
const MABIMS_FAJR_ISHA = { fajrAngle: 20, ishaAngle: 18 };

function paramsForCalcMethod(calcMethod: number) {
  switch (calcMethod) {
    case 3: // Muslim World League
      return CalculationMethod.MuslimWorldLeague();
    case 2: // ISNA (Amerika Utara)
      return CalculationMethod.NorthAmerica();
    case 4: // Umm Al-Qura, Makkah
      return CalculationMethod.UmmAlQura();
    case 11: // Singapura (MUIS)
      return CalculationMethod.Singapore();
    case 17: // JAKIM Malaysia — MABIMS, lihat komentar di atas
    case 20: // Kemenag RI — MABIMS, lihat komentar di atas
    default: {
      const params = CalculationMethod.Other();
      params.fajrAngle = MABIMS_FAJR_ISHA.fajrAngle;
      params.ishaAngle = MABIMS_FAJR_ISHA.ishaAngle;
      return params;
    }
  }
}

function toHHmm(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

// Imsak tidak dihitung "adhan" (bukan bagian baku lima waktu) — konvensi umum Indonesia:
// 10 menit sebelum Subuh, sama seperti default Aladhan API kalau tidak diatur lain.
const IMSAK_OFFSET_MINUTES = 10;

export function computeOfflinePrayerTimes(
  latitude: number,
  longitude: number,
  calcMethod: number,
  date = new Date()
): PrayerTimes {
  const coordinates = new Coordinates(latitude, longitude);
  const params = paramsForCalcMethod(calcMethod);
  const times = new AdhanPrayerTimes(coordinates, date, params);

  const imsak = new Date(times.fajr.getTime() - IMSAK_OFFSET_MINUTES * 60 * 1000);

  return {
    Imsak: toHHmm(imsak),
    Fajr: toHHmm(times.fajr),
    Sunrise: toHHmm(times.sunrise),
    Dhuhr: toHHmm(times.dhuhr),
    Asr: toHHmm(times.asr),
    Sunset: toHHmm(times.sunset),
    Maghrib: toHHmm(times.maghrib),
    Isha: toHHmm(times.isha),
  };
}
