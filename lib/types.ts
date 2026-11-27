
export interface IqomahDelays {
  Fajr: number;
  Dhuhr: number;
  Asr: number;
  Maghrib: number;
  Isha: number;
}

export interface MosqueConfig {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  calcMethod: number; // Aladhan calculation method id
  iqomahDelays: IqomahDelays;
  /** Logo/foto masjid — dipakai di layar pembuka & sebagai gambar cadangan kalau media gagal dimuat. */
  logoUrl: string;
}

export type DisplayLayout = 'classic' | 'bigclock' | 'board' | 'card' | 'card2' | 'paper' | 'themed';

export type PrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export type AdzanSoundMode = 'auto' | 'off' | 'custom';

export interface AdzanSoundSetting {
  mode: AdzanSoundMode;
  url: string;
}

export interface DisplaySettings {
  backgroundType: 'color' | 'image';
  backgroundColor: string;
  backgroundImages: string[];
  backgroundSlideshowIntervalSec: number;
  clockStyle: 'digital' | 'analog';
  accentColor: string;
  themeId: string;
  layoutStyle: DisplayLayout;
  adzanDefaultSoundUrl: string;
  adzanSoundByPrayer: Record<PrayerName, AdzanSoundSetting>;
  iqomahBeepUrl: string;
  qrisEnabled: boolean;
  qrisImageUrl: string;
  qrisLabel: string;
  silentNoticeDurationSec: number;
  silentNoticeTitle: string;
  silentNoticeMessage: string;
  kepengurusanEnabled: boolean;
  kepengurusanDisplayMode: 'slideshow' | 'fixed';
  // Cuma berlaku saat kepengurusanDisplayMode 'slideshow' — mode 'fixed' (pojok layar, ruang
  // sempit) selalu pakai tabel datar berapa pun nilai ini.
  committeeDisplayStyle: 'table' | 'chart';
  kajianEnabled: boolean;
  kajianDisplayMode: 'slideshow' | 'fixed';
  kasEnabled: boolean;
  tickerInfoEnabled: boolean;
  haditsFullscreenEnabled: boolean;
  silentNoticeEnabled: boolean;
  phbiEnabled: boolean;
  fridayBannerEnabled: boolean;
  fontScale: number;
  prayerTimesScale: number;
}

export interface Announcement {
  id: string;
  text: string;
  active: boolean;
  startAt: number | null;
  endAt: number | null;
  order: number;
  createdBy: string;
  createdAt: number;
}

export type ContentCategory = 'hadits' | 'doa' | 'niat' | 'pengumuman';

export const CONTENT_CATEGORY_ORDER: ContentCategory[] = ['hadits', 'doa', 'niat', 'pengumuman'];

export const CONTENT_CATEGORY_LABELS: Record<ContentCategory, string> = {
  hadits: 'Hadits',
  doa: 'Doa',
  niat: 'Niat',
  pengumuman: 'Pengumuman',
};

export interface Hadits {
  id: string;
  text: string;
  source: string;
  prayer: PrayerName;
  /** Kategori konten teks berjalan — menentukan label otomatis di kartu (Hadits/Doa/Niat/Pengumuman). */
  category: ContentCategory;
  active: boolean;
  order: number;
  createdBy: string;
  createdAt: number;
}

export type KasEntryType = 'in' | 'out';

export interface KasEntry {
  id: string;
  type: KasEntryType;
  amount: number;
  description: string;
  date: number;
  createdBy: string;
  createdAt: number;
}

export type SlideMediaType = 'image' | 'video';

export interface Slide {
  id: string;
  mediaUrl: string;
  mediaType: SlideMediaType;
  label: string;
  active: boolean;
  order: number;
  createdBy: string;
  createdAt: number;
  /** Jadwal jam tayang manual (opsional). Kalau scheduleEnabled false, slide tampil kapan saja (seperti biasa). */
  scheduleEnabled: boolean;
  /** Format "HH:mm". Berlaku tiap hari; kalau startTime > endTime berarti lintas tengah malam. */
  startTime: string;
  endTime: string;
}

export interface PengurusMasjid {
  id: string;
  name: string;
  role: string;
  level: number;
  order: number;
  createdBy: string;
  createdAt: number;
}

export interface PetugasJumat {
  id: string;
  date: number;
  khotib: string;
  muroqi: string;
  muadzin: string;
  createdBy: string;
  createdAt: number;
}

export type DayOfWeek = 'Ahad' | 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | "Jum'at" | 'Sabtu';

export const DAYS_OF_WEEK: DayOfWeek[] = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu'];

export interface JadwalKajian {
  id: string;
  name: string;
  teacher: string;
  day: DayOfWeek;
  time: string;
  place: string;
  active: boolean;
  createdBy: string;
  createdAt: number;
}
