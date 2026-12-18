'use client';

import { Fredoka } from 'next/font/google';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Landmark } from 'lucide-react';
import type {
  MosqueConfig,
  DisplaySettings,
  DisplayLayout,
  Announcement,
  ContentCategory,
  Hadits,
  PetugasJumat,
  Slide,
  PengurusMasjid,
  JadwalKajian,
  TickerSegment,
} from '@/lib/types';
import { TickerLine } from '@/components/display/ticker-line';
import { DAYS_OF_WEEK, CONTENT_CATEGORY_ORDER, CONTENT_CATEGORY_LABELS } from '@/lib/types';
import {
  fetchPrayerTimes,
  timeStringToDate,
  hasJustPassed,
  formatHijriDate,
  PRAYER_LABELS,
  DEFAULT_IQOMAH_DELAYS,
  type PrayerTimes,
  type HijriDate,
} from '@/lib/prayer-times';
import { DEFAULT_CALC_METHOD } from '@/lib/calc-methods';
import { DEFAULT_ADZAN_BEEP_DATA_URI, defaultAdzanSoundByPrayer } from '@/lib/sound';
import { fetchNearestPhbi, type NearestPhbi } from '@/lib/phbi';
import { useStageScale, useStageCenter } from '@/lib/use-stage-scale';
import { getThemeToken } from '@/lib/theme-tokens';
import { isSlideScheduledNow } from '@/lib/slide-schedule';
import { ThemedStage } from '@/components/display/themed-stage';
import { MediaSlide } from '@/components/display/media-slide';
import { CctvSlide } from '@/components/display/cctv-slide';
import { OrgChart } from '@/components/display/org-chart';

const fredoka = Fredoka({ subsets: ['latin'], weight: ['400', '500', '600', '700'] });

type PrayerKey = keyof typeof PRAYER_LABELS;
const PRAYER_ORDER: PrayerKey[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

const CARD_PRAYER_ORDER: { key: keyof PrayerTimes; label: string }[] = [
  { key: 'Imsak', label: 'Imsak' },
  { key: 'Fajr', label: 'Subuh' },
  { key: 'Sunrise', label: 'Terbit' },
  { key: 'Dhuhr', label: 'Dzuhur' },
  { key: 'Asr', label: 'Ashar' },
  { key: 'Maghrib', label: 'Maghrib' },
  { key: 'Isha', label: 'Isya' },
];

// Bentuk minimal GET /api/display/feed (bagian 7 PRD Tahap 7) — cuma field yang benar-benar
// dipakai di halaman ini (hadits/doa/niat/pengumuman, kartu Khatib/Kajian, ticker INFO,
// dan 4 slide finansial baru: Laporan Jumat/Progres Program/Saldo Pos Dana/QRIS).
const TV_TOKEN_STORAGE_KEY = 'adzan_tv_token';

interface TvFeedContentTicker {
  category: 'hadith' | 'prayer' | 'intention' | 'announcement';
  arabic: string | null;
  latin: string | null;
  translation: string | null;
}

interface TvFeedFund {
  name: string;
  type: 'operational' | 'restricted';
  balance: number;
}

interface TvFeedFridayReport {
  period_start: string;
  period_end: string;
  opening_balance: number;
  income: number;
  expense: number;
  closing_balance: number;
  income_top_categories: { name: string; amount: number }[];
  expense_top_categories: { name: string; amount: number }[];
  restricted_funds: { name: string; balance: number }[];
}

interface TvFeedProgram {
  name: string;
  collected: number;
  target: number;
  used: number;
  budget: number;
}

interface TvFeedSlide {
  type: 'media' | 'friday_report' | 'program_progress' | 'fund_balances' | 'qris' | 'announcement';
  duration_seconds: number;
  program?: TvFeedProgram;
  media_url?: string | null;
  // Fase 4 unifikasi: pindahan Firestore collection "slides" — khusus type 'media'.
  media_type?: 'image' | 'video' | null;
  label?: string | null;
  schedule_enabled?: boolean;
  start_time?: string | null;
  end_time?: string | null;
  announcement_text?: string;
}

interface TvFeed {
  mosque: {
    name: string;
    address: string;
    logo_url: string | null;
    qris_url: string | null;
    // Fase 2 unifikasi: pindahan Firestore mosque/config.
    latitude: number | null;
    longitude: number | null;
    calcMethod: number;
    iqomahDelays: { Fajr: number; Dhuhr: number; Asr: number; Maghrib: number; Isha: number };
  };
  // Fase 2 unifikasi: pindahan Firestore settings/display — bentuknya SENGAJA sama dengan
  // DisplaySettings lama (lib/types.ts). Gambar QRIS sendiri ada di mosque.qris_url di atas
  // (satu gambar per masjid, dipakai slide QRIS rotasi — lihat lib/manajemen/display.ts).
  theme: DisplaySettings | null;
  duties: {
    // Jumat terdekat yang sudah dijadwalkan khatib-nya — muroqi/muadzin (kalau diisi) dijamin
    // untuk TANGGAL JUMAT YANG SAMA, bukan "terdekat" masing-masing sendiri.
    next_friday: { date: string; khatib: string; muroqi: string; muadzin: string } | null;
    imam: string | null;
    muadzin: string | null;
    next_study: { title: string; person: string; when: string } | null;
    today_friday: { khotib: string; muroqi: string; muadzin: string } | null;
  };
  // Fase 3 unifikasi: pindahan Firestore announcements/pengurusMasjid/jadwalKajian.
  announcements: { text: string; isImportant: boolean }[];
  committee: { name: string; role: string; level: number }[];
  weekly_classes: { name: string; teacher: string | null; day_of_week: number; time: string; place: string | null }[];
  content_tickers: TvFeedContentTicker[];
  settings: {
    ticker_mode: 'fund_summary' | 'last_friday_infaq' | 'custom';
    ticker_custom_text: string | null;
    refresh_seconds: number;
  };
  funds: TvFeedFund[];
  last_friday_infaq: { date: string; amount: number } | null;
  friday_report: TvFeedFridayReport | null;
  slides: TvFeedSlide[];
  cctv_cameras: { stream_key: string; name: string; duration_seconds: number }[];
}

const TV_FEED_CATEGORY_MAP: Record<TvFeedContentTicker['category'], ContentCategory> = {
  hadith: 'hadits',
  prayer: 'doa',
  intention: 'niat',
  announcement: 'pengumuman',
};

// 5 kind terakhir (friday_report s.d. announcement) dari display_slides MySQL (Tahap 7) —
// slide "media" dari tabel yang sama SENGAJA belum ikut rotasi di sini: slide media Firestore
// lama (collection "slides", dikelola /admin/slide) sudah mencakup kebutuhan itu dengan
// penjadwalan jam tayang yang belum ada di tabel baru. Lihat laporan ke pemilik.
type StageItem =
  | { kind: 'slide'; slide: Slide }
  | { kind: 'pengurus' }
  | { kind: 'kajian' }
  | { kind: 'friday_report'; durationSeconds: number; report: TvFeedFridayReport }
  | { kind: 'program_progress'; durationSeconds: number; program: TvFeedProgram }
  | { kind: 'fund_balances'; durationSeconds: number; funds: TvFeedFund[] }
  | { kind: 'qris'; durationSeconds: number; url: string }
  | { kind: 'tv_announcement'; durationSeconds: number; text: string }
  | { kind: 'cctv'; durationSeconds: number; streamKey: string; name: string };

const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

const SLIDE_DISPLAY_SEC = 12;
const PENGURUS_DISPLAY_SEC = 15;
const KAJIAN_DISPLAY_SEC = 15;
const VIDEO_MAX_DISPLAY_SEC = 180;
// Lama MINIMAL tiap kategori Kartu Hadits tampil — durasi SEBENARNYA dihitung dari panjang
// teksnya (lihat hadisTickerDurationSec), floor ini cuma jaga-jaga kalau isinya pendek sekali.
const HADITS_CATEGORY_DISPLAY_SEC = 20;
const SPLASH_MAX_WAIT_MS = 8000;
const OFFLINE_RETRY_INTERVAL_MS = 15 * 60 * 1000;
// Jam reload otomatis harian (waktu sistem TV) -- dini hari, saat kemungkinan besar tidak ada
// jamaah yang sedang melihat jadwal/hitung mundur, supaya tidak mengganggu.
const DAILY_RELOAD_HOUR = 3;

const DEFAULT_SETTINGS: DisplaySettings = {
  backgroundType: 'color',
  backgroundColor: '#0f172a',
  backgroundImages: [],
  backgroundSlideshowIntervalSec: 15,
  clockStyle: 'digital',
  accentColor: '#22c55e',
  themeId: 'emerald-classic',
  layoutStyle: 'classic',
  adzanDefaultSoundUrl: '',
  adzanSoundByPrayer: defaultAdzanSoundByPrayer(),
  iqomahBeepUrl: '',
  silentNoticeDurationSec: 90,
  silentNoticeTitle: 'Harap Tenang',
  silentNoticeMessage: 'Sholat akan segera dimulai. Mohon nonaktifkan atau silent HP Anda.',
  kepengurusanEnabled: true,
  committeeDisplayStyle: 'table',
  kajianEnabled: true,
  kasEnabled: true,
  tickerInfoMode: 'all',
  haditsFullscreenEnabled: true,
  silentNoticeEnabled: true,
  phbiEnabled: true,
  fridayBannerEnabled: true,
  fontScale: 1,
  prayerTimesScale: 1,
};

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function AnalogClock({ now, accentColor, size = 288 }: { now: Date; accentColor: string; size?: number }) {
  const seconds = now.getSeconds();
  const minutes = now.getMinutes();
  const hours = now.getHours() % 12;
  const secDeg = seconds * 6;
  const minDeg = minutes * 6 + seconds * 0.1;
  const hourDeg = hours * 30 + minutes * 0.5;

  const border = size * 0.0278;
  const tickTop = size * 0.0278;
  const tickHeight = size * 0.0556;
  const tickWidth = size * 0.0139;
  const tickOriginY = size * 0.4444;
  const hourLen = size * 0.2778;
  const hourWidth = size * 0.0208;
  const minLen = size * 0.3889;
  const minWidth = size * 0.0139;
  const secLen = size * 0.4444;
  const secWidth = size * 0.0069;
  const centerDot = size * 0.0417;

  return (
    <div
      className="relative rounded-full"
      style={{ width: size, height: size, border: `${border}px solid ${accentColor}` }}
    >
      {[...Array(12)].map((_, i) => (
        <div
          key={i}
          className="absolute left-1/2 -translate-x-1/2 bg-white/70"
          style={{
            top: tickTop,
            height: tickHeight,
            width: tickWidth,
            transform: `rotate(${i * 30}deg)`,
            transformOrigin: `50% ${tickOriginY}px`,
          }}
        />
      ))}
      <div
        className="absolute left-1/2 top-1/2 origin-bottom -translate-x-1/2 -translate-y-full rounded bg-white"
        style={{ height: hourLen, width: hourWidth, transform: `translateX(-50%) translateY(-100%) rotate(${hourDeg}deg)` }}
      />
      <div
        className="absolute left-1/2 top-1/2 origin-bottom -translate-x-1/2 -translate-y-full rounded bg-white/90"
        style={{ height: minLen, width: minWidth, transform: `translateX(-50%) translateY(-100%) rotate(${minDeg}deg)` }}
      />
      <div
        className="absolute left-1/2 top-1/2 origin-bottom -translate-x-1/2 -translate-y-full rounded"
        style={{
          height: secLen,
          width: secWidth,
          backgroundColor: accentColor,
          transform: `translateX(-50%) translateY(-100%) rotate(${secDeg}deg)`,
        }}
      />
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
        style={{ width: centerDot, height: centerDot }}
      />
    </div>
  );
}

function IqomahFrame({
  prayerLabel,
  countdown,
  accentColor,
  hadits,
}: {
  prayerLabel: string;
  countdown: string;
  accentColor: string;
  hadits: Hadits | null;
}) {
  return (
    <div className="flex flex-col items-center gap-6">
      <div
        className="relative flex flex-col items-center gap-1 px-14 py-10"
        style={{
          border: `3px solid ${accentColor}`,
          borderRadius: '9999px 9999px 20px 20px',
          boxShadow: `0 0 0 6px rgba(255,255,255,0.08), inset 0 0 0 1px ${accentColor}66`,
        }}
      >
        <span
          className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl"
          style={{ color: accentColor }}
        >
          ✦
        </span>
        <p className="text-sm uppercase tracking-widest text-white/60">Menuju Iqomah</p>
        <p className="text-xl font-semibold" style={{ color: accentColor }}>
          {prayerLabel}
        </p>
        <p className="mt-2 font-mono text-6xl font-bold tabular-nums">{countdown}</p>
      </div>

      {hadits && (
        <div className="max-w-xl text-center">
          <p className="text-xl leading-relaxed text-white/90">{hadits.text}</p>
          {hadits.source && <p className="mt-2 text-sm text-white/60">{hadits.source}</p>}
        </div>
      )}
    </div>
  );
}

function PengurusTable({ items, accentColor }: { items: PengurusMasjid[]; accentColor: string }) {
  return (
    <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 shadow-xl">
      <div className="py-3 text-center text-2xl font-semibold text-black" style={{ backgroundColor: accentColor }}>
        Kepengurusan Masjid
      </div>
      <div className="bg-black/70">
        {items.map((p, i) => (
          <div
            key={p.id}
            className="flex items-center justify-between px-6 py-2.5 text-lg"
            style={{ backgroundColor: i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'transparent' }}
          >
            <span className="font-medium">{p.name}</span>
            <span className="text-white/60">{p.role}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function KajianTable({ items, accentColor }: { items: JadwalKajian[]; accentColor: string }) {
  return (
    <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 shadow-xl">
      <div className="py-3 text-center text-2xl font-semibold text-black" style={{ backgroundColor: accentColor }}>
        Jadwal Kajian
      </div>
      <div className="bg-black/70">
        {items.map((k, i) => (
          <div
            key={k.id}
            className="flex items-center gap-3 px-6 py-2.5 text-lg"
            style={{ backgroundColor: i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'transparent' }}
          >
            <span className="w-20 shrink-0 font-semibold" style={{ color: accentColor }}>
              {k.day}
            </span>
            <span className="min-w-0 flex-1 truncate">
              {k.name}
              {k.teacher && <span className="text-white/60"> — {k.teacher}</span>}
            </span>
            <span className="shrink-0 text-right text-white/70">{k.time}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// 4 kartu di bawah (Tahap 7 PRD bagian 6.10) sengaja dibuat dengan gaya mandiri yang sama
// dengan PengurusTable/KajianTable di atas (bukan ikut sistem token tema ThemedStage) —
// kartu-kartu ini dirender lewat ActiveStageOverlay yang MENIMPA layar apa pun (termasuk
// tema "Tema Lengkap"), jadi tidak bisa ikut warna token tema aktif.
function FridayReportCard({ report, accentColor }: { report: TvFeedFridayReport; accentColor: string }) {
  const periodLabel = `${new Date(report.period_start).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} – ${new Date(report.period_end).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}`;
  const topIncome = report.income_top_categories[0]?.name;
  const topExpense = report.expense_top_categories[0]?.name;
  return (
    <div className="w-[38rem] overflow-hidden rounded-2xl border border-white/15 shadow-xl">
      <div className="py-3 text-center text-2xl font-semibold text-black" style={{ backgroundColor: accentColor }}>
        Laporan Keuangan Pekan Ini
      </div>
      <div className="space-y-3 bg-black/70 p-6">
        <p className="text-center text-sm text-white/60">{periodLabel}</p>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/10 p-3 text-center">
            <p className="text-xs text-white/60">Saldo Jumat Lalu</p>
            <p className="text-xl font-bold">{IDR.format(report.opening_balance)}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3 text-center">
            <p className="text-xs text-white/60">Saldo Hari Ini</p>
            <p className="text-xl font-bold" style={{ color: accentColor }}>{IDR.format(report.closing_balance)}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3 text-center">
            <p className="text-xs text-white/60">Pemasukan{topIncome ? ` (${topIncome})` : ''}</p>
            <p className="text-xl font-bold text-emerald-400">+{IDR.format(report.income)}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3 text-center">
            <p className="text-xs text-white/60">Pengeluaran{topExpense ? ` (${topExpense})` : ''}</p>
            <p className="text-xl font-bold text-red-400">-{IDR.format(report.expense)}</p>
          </div>
        </div>
        {report.restricted_funds.length > 0 && (
          <div className="rounded-xl bg-white/10 p-3">
            <p className="mb-1 text-xs uppercase tracking-wide text-white/60">Dana Terikat</p>
            {report.restricted_funds.map((f) => (
              <div key={f.name} className="flex justify-between text-sm">
                <span>{f.name}</span>
                <span className="font-semibold">{IDR.format(f.balance)}</span>
              </div>
            ))}
          </div>
        )}
        <p className="pt-1 text-center text-sm italic text-white/70">Jazakumullah khairan katsiran atas infaq jamaah.</p>
      </div>
    </div>
  );
}

function ProgramProgressCard({ program, accentColor }: { program: TvFeedProgram; accentColor: string }) {
  const realizedPct = program.budget > 0 ? Math.min(100, (program.used / program.budget) * 100) : 0;
  const collectedPct = program.target > 0 ? Math.min(100, (program.collected / program.target) * 100) : null;
  return (
    <div className="w-[34rem] overflow-hidden rounded-2xl border border-white/15 shadow-xl">
      <div className="py-3 text-center text-2xl font-semibold text-black" style={{ backgroundColor: accentColor }}>
        {program.name}
      </div>
      <div className="space-y-4 bg-black/70 p-6">
        <div>
          <div className="flex justify-between text-sm text-white/70">
            <span>Realisasi {IDR.format(program.used)} / {IDR.format(program.budget)}</span>
            <span>{realizedPct.toFixed(0)}%</span>
          </div>
          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-red-400" style={{ width: `${realizedPct}%` }} />
          </div>
        </div>
        {collectedPct !== null && (
          <div>
            <div className="flex justify-between text-sm text-white/70">
              <span>Terkumpul {IDR.format(program.collected)} / {IDR.format(program.target)}</span>
              <span>{collectedPct.toFixed(0)}%</span>
            </div>
            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full" style={{ width: `${collectedPct}%`, background: accentColor }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FundBalancesCard({ funds, accentColor }: { funds: TvFeedFund[]; accentColor: string }) {
  return (
    <div className="w-[30rem] overflow-hidden rounded-2xl border border-white/15 shadow-xl">
      <div className="py-3 text-center text-2xl font-semibold text-black" style={{ backgroundColor: accentColor }}>
        Saldo Pos Dana
      </div>
      <div className="space-y-2 bg-black/70 p-6">
        {funds.map((f) => (
          <div key={f.name} className="flex items-center justify-between rounded-lg bg-white/10 px-4 py-2.5">
            <span>{f.name}</span>
            <span className="font-semibold">{IDR.format(f.balance)}</span>
          </div>
        ))}
        {funds.length === 0 && <p className="text-center text-white/60">Belum ada pos dana aktif.</p>}
      </div>
    </div>
  );
}

function QrisCard({ url, accentColor }: { url: string; accentColor: string }) {
  return (
    <div className="flex flex-col items-center gap-5 rounded-2xl border p-10 shadow-xl" style={{ borderColor: accentColor, background: 'rgba(0,0,0,0.75)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="QRIS" className="h-80 w-80 rounded-xl bg-white object-contain p-3" />
      <p className="text-xl font-semibold" style={{ color: accentColor }}>Scan untuk berinfaq</p>
    </div>
  );
}

function TvAnnouncementCard({ text, accentColor }: { text: string; accentColor: string }) {
  return (
    <div className="max-w-5xl rounded-2xl border p-12 text-center shadow-xl" style={{ borderColor: accentColor, background: 'rgba(0,0,0,0.75)' }}>
      <p className="text-4xl font-semibold leading-relaxed">{text}</p>
    </div>
  );
}

const PAPER_STARS: [number, number, number][] = [
  [30, 20, 26], [260, 8, 18], [520, 14, 22], [820, 6, 16], [1300, 10, 20], [1560, 4, 24], [1860, 18, 22],
  [24, 700, 20], [1890, 300, 18], [1895, 520, 24], [14, 470, 16], [960, 1056, 16], [400, 1058, 14], [1500, 1056, 18],
  [1250, 196, 16], [700, 198, 14], [1890, 870, 16], [20, 920, 18], [1700, 200, 18], [1120, 688, 14],
];

const PAPER_CLOUDS: { left: number; top: number; width: number; height: number; puffs: { left: number; bottom: number; width: number; height: number }[] }[] = [
  {
    left: 10, top: 196, width: 200, height: 90,
    puffs: [
      { left: 0, bottom: 0, width: 200, height: 52 },
      { left: 36, bottom: 22, width: 80, height: 80 },
      { left: 96, bottom: 26, width: 62, height: 62 },
    ],
  },
  {
    left: 1740, top: 640, width: 190, height: 84,
    puffs: [
      { left: 0, bottom: 0, width: 190, height: 48 },
      { left: 30, bottom: 20, width: 74, height: 74 },
      { left: 90, bottom: 24, width: 58, height: 58 },
    ],
  },
  {
    left: 1080, top: 18, width: 150, height: 66,
    puffs: [
      { left: 0, bottom: 0, width: 150, height: 38 },
      { left: 24, bottom: 16, width: 58, height: 58 },
      { left: 70, bottom: 18, width: 46, height: 46 },
    ],
  },
];

function PaperDecor() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ zIndex: 0 }}>
      {PAPER_STARS.map(([x, y, s], i) => (
        <svg key={i} viewBox="0 0 24 24" className="absolute" style={{ left: x, top: y, width: s, height: s }}>
          <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" fill="#EBC789" />
        </svg>
      ))}
      {PAPER_CLOUDS.map((cloud, i) => (
        <div
          key={i}
          className="absolute"
          style={{
            left: cloud.left,
            top: cloud.top,
            width: cloud.width,
            height: cloud.height,
            filter: 'drop-shadow(0 6px 0 rgba(47,74,107,.15)) drop-shadow(0 10px 14px rgba(47,74,107,.15))',
          }}
        >
          {cloud.puffs.map((p, j) => (
            <i
              key={j}
              className="absolute block rounded-full bg-white"
              style={{ left: p.left, bottom: p.bottom, width: p.width, height: p.height }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function PaperStage({
  mosque,
  now,
  hijri,
  timings,
  nextEvent,
  countdown,
  iqomahDelays,
  tickerSegments,
  marqueeDurationSec,
}: {
  mosque: MosqueConfig | null;
  now: Date;
  hijri: HijriDate | null;
  timings: PrayerTimes | null;
  nextEvent: { type: 'adzan' | 'iqomah'; key: PrayerKey; time: Date } | null;
  countdown: string;
  iqomahDelays: Record<PrayerKey, number>;
  tickerSegments: TickerSegment[];
  marqueeDurationSec: number;
}) {
  const scale = useStageScale();
  const center = useStageCenter();
  const hhmm = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const ss = String(now.getSeconds()).padStart(2, '0');
  const masehi = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const menujuLabel = nextEvent?.type === 'iqomah' ? 'MENUJU IQOMAH' : 'MENUJU ADZAN';
  const nextTimeText = nextEvent ? nextEvent.time.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    // position:'fixed' + translate(-50%,-50%) -- struktur terbukti aman di WebView TV ini (lihat
    // use-stage-scale.ts: useStageCenter). left/top pakai piksel literal dari JS, bukan string
    // '50%', karena persentase CSS itu sendiri yang salah dihitung di sebagian WebView ini.
    <div
      className="overflow-hidden"
      style={{
        position: 'fixed',
        left: center.x,
        top: center.y,
        width: 1920,
        height: 1080,
        overflow: 'hidden',
        background: '#D4E9E9',
        color: '#2F4A6B',
        fontFamily: fredoka.style.fontFamily,
        transform: `translate(-50%, -50%) scale(${scale})`,
        transformOrigin: 'center center',
      }}
      >
        <PaperDecor />

      <div className="absolute flex flex-col" style={{ inset: '34px 64px 34px 64px', gap: 28, zIndex: 2 }}>
        <div className="relative shrink-0" style={{ height: 160 }}>
          <div className="absolute" style={{ inset: '14px -14px -14px 14px', background: '#8EC3C4', borderRadius: 80 }} />
          <div
            className="absolute flex items-center justify-between"
            style={{ inset: 0, background: '#2F4A6B', borderRadius: 80, padding: '0 64px 0 48px' }}
          >
            <div className="flex items-center" style={{ gap: 36 }}>
              <div className="relative shrink-0" style={{ width: 112, height: 112 }}>
                <div
                  className="absolute rounded-full"
                  style={{ left: -14, top: -6, width: 104, height: 104, boxShadow: '26px 12px 0 0 #F2CF95' }}
                />
              </div>
              <div className="flex flex-col" style={{ gap: 6 }}>
                <div className="font-bold text-white" style={{ fontSize: 58, letterSpacing: 1, lineHeight: 1 }}>
                  {mosque?.name ? mosque.name.toUpperCase() : 'NAMA MASJID'}
                </div>
                {mosque?.address && (
                  <div className="font-medium" style={{ fontSize: 26, color: '#C9E2E3' }}>
                    {mosque.address}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-col items-end" style={{ gap: 8 }}>
              <div className="font-semibold text-white" style={{ fontSize: 34 }}>
                {masehi}
              </div>
              {hijri && (
                <div className="font-medium" style={{ fontSize: 30, color: '#F2CF95' }}>
                  {formatHijriDate(hijri)}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0" style={{ gap: 40, height: 440 }}>
          <div
            className="flex min-w-0"
            style={{
              flex: '1.55 1 0',
              background: '#EFCB92',
              borderRadius: 36,
              padding: 18,
              boxShadow: '0 6px 0 rgba(47,74,107,.18), 0 16px 30px rgba(47,74,107,.18)',
            }}
          >
            <div
              className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden"
              style={{ background: '#FFFFFF', borderRadius: 22 }}
            >
              <div className="absolute flex items-end" style={{ left: 36, bottom: 0, gap: 10 }}>
                <div style={{ background: '#E4F1F1', width: 34, height: 170, borderRadius: '17px 17px 0 0' }} />
                <div className="flex flex-col items-center">
                  <div style={{ background: '#E4F1F1', width: 120, height: 90, borderRadius: '60px 60px 8px 8px' }} />
                  <div style={{ background: '#E4F1F1', width: 160, height: 70 }} />
                </div>
                <div style={{ background: '#E4F1F1', width: 34, height: 170, borderRadius: '17px 17px 0 0' }} />
              </div>
              <div className="absolute flex items-end" style={{ right: 40, bottom: 0, gap: 8 }}>
                <div className="flex flex-col items-center">
                  <div style={{ background: '#E4F1F1', width: 70, height: 56, borderRadius: '35px 35px 6px 6px' }} />
                  <div style={{ background: '#E4F1F1', width: 96, height: 60 }} />
                </div>
                <div style={{ background: '#E4F1F1', width: 28, height: 140, borderRadius: '14px 14px 0 0' }} />
              </div>

              <div className="relative font-semibold" style={{ fontSize: 28, letterSpacing: 8, color: '#4C7F82' }}>
                WAKTU SEKARANG
              </div>
              <div className="relative flex items-baseline" style={{ marginTop: 6 }}>
                <span className="font-semibold tabular-nums" style={{ fontSize: 250, color: '#2F4A6B', lineHeight: 1 }}>
                  {hhmm}
                </span>
                <span className="font-semibold tabular-nums" style={{ fontSize: 96, color: '#B9853F', marginLeft: 12 }}>
                  {ss}
                </span>
              </div>
              <div className="relative font-medium" style={{ marginTop: 4, fontSize: 30, color: '#4C7F82' }}>
                Waktu Indonesia Barat
              </div>
            </div>
          </div>

          <div className="relative min-w-0" style={{ flex: '1 1 0' }}>
            <div className="absolute" style={{ inset: '14px -14px -14px 14px', background: '#8EC3C4', borderRadius: 36 }} />
            <div
              className="absolute flex flex-col justify-between overflow-hidden"
              style={{ inset: 0, background: '#2F4A6B', borderRadius: 36, padding: '48px 52px' }}
            >
              <div className="lantern absolute flex flex-col items-center" style={{ right: 58, top: 0 }}>
                <div style={{ width: 3, height: 70, background: '#F2CF95' }} />
                <div style={{ width: 40, height: 22, background: '#F2CF95', borderRadius: '20px 20px 4px 4px' }} />
                <div className="flex items-center justify-center" style={{ width: 56, height: 76, background: '#8EC3C4', borderRadius: 8 }}>
                  <div style={{ width: 24, height: 50, background: '#FFF4DC', borderRadius: '12px 12px 4px 4px' }} />
                </div>
                <div
                  style={{ width: 0, height: 0, borderLeft: '28px solid transparent', borderRight: '28px solid transparent', borderTop: '26px solid #F2CF95' }}
                />
              </div>
              <div className="lantern absolute flex flex-col items-center" style={{ right: 150, top: 0, animationDelay: '-2s' }}>
                <div style={{ width: 3, height: 30, background: '#F2CF95' }} />
                <div style={{ width: 30, height: 16, background: '#F2CF95', borderRadius: '15px 15px 3px 3px' }} />
                <div className="flex items-center justify-center" style={{ width: 40, height: 54, background: '#FFFFFF', borderRadius: 6 }}>
                  <div style={{ width: 16, height: 34, background: '#F2CF95', borderRadius: '8px 8px 3px 3px' }} />
                </div>
                <div
                  style={{ width: 0, height: 0, borderLeft: '20px solid transparent', borderRight: '20px solid transparent', borderTop: '18px solid #F2CF95' }}
                />
              </div>

              <div className="flex flex-col" style={{ gap: 4 }}>
                <div className="font-semibold" style={{ fontSize: 28, letterSpacing: 6, color: '#F2CF95' }}>
                  {menujuLabel}
                </div>
                <div className="font-bold" style={{ fontSize: 96, color: '#FFFFFF', lineHeight: 1.05 }}>
                  {nextEvent ? PRAYER_LABELS[nextEvent.key].toUpperCase() : ''}
                </div>
                <div className="font-medium" style={{ fontSize: 32, color: '#C9E2E3' }}>
                  pukul {nextTimeText}
                </div>
              </div>
              <div className="flex flex-col" style={{ gap: 10 }}>
                <div
                  className="self-start font-semibold tabular-nums"
                  style={{ background: '#F2CF95', color: '#2F4A6B', borderRadius: 22, padding: '6px 30px', fontSize: 92, lineHeight: 1.1 }}
                >
                  {countdown}
                </div>
                {nextEvent?.type === 'adzan' && (
                  <div className="font-medium" style={{ fontSize: 24, color: '#C9E2E3' }}>
                    Iqamah {iqomahDelays[nextEvent.key]} menit setelah adzan
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {timings && (
          <div className="grid shrink-0" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 22, height: 212, alignItems: 'end' }}>
            {CARD_PRAYER_ORDER.map(({ key, label }) => {
              const isNext = nextEvent?.type === 'adzan' && nextEvent.key === key;
              return (
                <div key={key} className="flex flex-col overflow-hidden" style={{ borderRadius: 26, height: isNext ? 212 : 190 }}>
                  <div
                    className="text-center font-semibold uppercase"
                    style={{ background: isNext ? '#F2CF95' : '#8EC3C4', color: '#2F4A6B', fontSize: 30, letterSpacing: 3, padding: '14px 0' }}
                  >
                    {label}
                  </div>
                  <div className="flex flex-1 flex-col items-center justify-center" style={{ background: isNext ? '#2F4A6B' : '#FFFFFF', gap: 2 }}>
                    <span className="font-semibold tabular-nums" style={{ fontSize: isNext ? 76 : 68, color: isNext ? '#FFFFFF' : '#2F4A6B' }}>
                      {timings[key]}
                    </span>
                    {isNext && (
                      <span className="font-semibold" style={{ fontSize: 18, letterSpacing: 3, color: '#F2CF95' }}>
                        BERIKUTNYA
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tickerSegments.length > 0 && (
          <div className="flex shrink-0 items-center overflow-hidden" style={{ height: 72, background: '#F2CF95', borderRadius: 36 }}>
            <div
              className="relative flex h-full shrink-0 items-center font-semibold text-white"
              style={{ background: '#2F4A6B', borderRadius: 36, fontSize: 28, letterSpacing: 4, padding: '0 36px', zIndex: 1 }}
            >
              INFO
            </div>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div
                className="flex w-max whitespace-nowrap font-medium"
                style={{ fontSize: 30, color: '#2F4A6B', animation: `marquee ${marqueeDurationSec}s linear infinite` }}
              >
                <span style={{ paddingRight: 80 }}><TickerLine segments={tickerSegments} /></span>
                <span style={{ paddingRight: 80 }}><TickerLine segments={tickerSegments} /></span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface ActiveStageOverlayProps {
  activeStage: StageItem | null;
  upcomingSlide: Slide | null;
  stageItemsCount: number;
  pengurus: PengurusMasjid[];
  kajian: JadwalKajian[];
  accentColor: string;
  committeeDisplayStyle: 'table' | 'chart';
  fallbackLogoUrl: string | null;
  mosqueName: string;
  onAdvance: () => void;
  deviceToken: string | null;
}

function ActiveStageOverlay({
  activeStage,
  upcomingSlide,
  stageItemsCount,
  pengurus,
  kajian,
  accentColor,
  committeeDisplayStyle,
  fallbackLogoUrl,
  mosqueName,
  onAdvance,
  deviceToken,
}: ActiveStageOverlayProps) {
  if (!activeStage) return null;

  if (activeStage.kind === 'slide') {
    return (
      <div className="absolute inset-0 z-10">
        <MediaSlide
          slide={activeStage.slide}
          upcomingSlide={upcomingSlide}
          stageItemsCount={stageItemsCount}
          onAdvance={onAdvance}
          fallbackLogoUrl={fallbackLogoUrl}
          mosqueName={mosqueName}
        />
      </div>
    );
  }

  if (activeStage.kind === 'pengurus') {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
        {committeeDisplayStyle === 'chart' ? (
          <OrgChart items={pengurus} accentColor={accentColor} />
        ) : (
          <PengurusTable items={pengurus} accentColor={accentColor} />
        )}
      </div>
    );
  }

  if (activeStage.kind === 'kajian') {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
        <KajianTable items={kajian} accentColor={accentColor} />
      </div>
    );
  }

  // 4 kind di bawah: slide finansial baru Tahap 7 PRD (dari display_slides MySQL lewat feed TV).
  if (activeStage.kind === 'friday_report') {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
        <FridayReportCard report={activeStage.report} accentColor={accentColor} />
      </div>
    );
  }

  if (activeStage.kind === 'program_progress') {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
        <ProgramProgressCard program={activeStage.program} accentColor={accentColor} />
      </div>
    );
  }

  if (activeStage.kind === 'fund_balances') {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
        <FundBalancesCard funds={activeStage.funds} accentColor={accentColor} />
      </div>
    );
  }

  if (activeStage.kind === 'qris') {
    return (
      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
        <QrisCard url={activeStage.url} accentColor={accentColor} />
      </div>
    );
  }

  if (activeStage.kind === 'cctv') {
    if (!deviceToken) return null;
    return (
      <div className="absolute inset-0 z-10">
        <CctvSlide
          key={activeStage.streamKey}
          streamKey={activeStage.streamKey}
          name={activeStage.name}
          deviceToken={deviceToken}
          onAdvance={onAdvance}
          stageItemsCount={stageItemsCount}
        />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
      <TvAnnouncementCard text={activeStage.text} accentColor={accentColor} />
    </div>
  );
}

interface TopBarProps {
  layoutStyle: DisplayLayout;
  now: Date;
  mosque: MosqueConfig | null;
  settings: DisplaySettings;
  hijri: HijriDate | null;
}

function TopBar({ layoutStyle, now, mosque, settings, hijri }: TopBarProps) {
  // Tema "paper" & "themed" render header-nya sendiri (lihat PaperStage / ThemedStage).
  if (layoutStyle === 'paper' || layoutStyle === 'themed') return null;

  if (layoutStyle === 'card') {
    const frameStyle = { boxShadow: `0 0 0 2px ${settings.accentColor}55, 0 10px 20px rgba(0,0,0,0.3)` };
    return (
      <div className="relative z-10 flex gap-3 px-6 pt-3">
        <div
          className="flex flex-1 items-center gap-2 rounded-xl bg-white/75 px-4 py-2 text-slate-900 backdrop-blur-md"
          style={frameStyle}
        >
          <div
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-xl"
            style={{ backgroundColor: settings.accentColor }}
          >
            🕌
          </div>
          <div>
            {mosque?.name && <p className="text-3xl font-bold leading-tight">{mosque.name}</p>}
            {mosque?.address && <p className="text-sm text-slate-500">{mosque.address}</p>}
          </div>
        </div>

        <div
          className="flex items-center gap-3 rounded-xl bg-white/75 px-4 py-2 text-right text-slate-900 backdrop-blur-md"
          style={frameStyle}
        >
          <div>
            <p className="text-lg font-medium text-slate-600">
              {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            {hijri && <p className="text-sm text-slate-400">{formatHijriDate(hijri)}</p>}
          </div>
          {settings.clockStyle === 'analog' ? (
            <AnalogClock now={now} accentColor={settings.accentColor} size={64} />
          ) : (
            <p className="font-mono text-4xl font-bold leading-none tabular-nums">
              {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
            </p>
          )}
        </div>
      </div>
    );
  }

  if (layoutStyle === 'card2') {
    return (
      <div className="relative z-10 px-8 pt-6">
        <div
          className="flex items-center gap-4 bg-white/95 px-8 py-5 text-slate-900"
          style={{
            borderRadius: '9999px 9999px 20px 20px',
            boxShadow: `0 0 0 3px ${settings.accentColor}, 0 12px 24px rgba(0,0,0,0.35)`,
          }}
        >
          <div
            className="flex size-14 shrink-0 items-center justify-center rounded-full text-2xl"
            style={{ backgroundColor: settings.accentColor }}
          >
            🕌
          </div>
          <div className="flex-1">
            {mosque?.name && <p className="text-xl font-bold leading-tight">{mosque.name}</p>}
            {mosque?.address && <p className="text-sm text-slate-500">{mosque.address}</p>}
          </div>
          <div className="text-right">
            {settings.clockStyle === 'analog' ? (
              <AnalogClock now={now} accentColor={settings.accentColor} size={70} />
            ) : (
              <p className="font-mono text-3xl font-bold leading-none tabular-nums">
                {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
            <p className="mt-1 text-xs font-medium text-slate-600">
              {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            {hijri && <p className="text-xs text-slate-400">{formatHijriDate(hijri)}</p>}
          </div>
        </div>
      </div>
    );
  }

  if (layoutStyle === 'bigclock') {
    return (
      <div className="relative z-10 flex flex-col items-center gap-2 px-8 pt-6 pb-2">
        {mosque?.name && <h1 className="text-2xl font-medium tracking-wide text-white/80">{mosque.name}</h1>}
        {settings.clockStyle === 'analog' ? (
          <AnalogClock now={now} accentColor={settings.accentColor} size={200} />
        ) : (
          <div className="font-mono text-[6rem] font-bold leading-none tabular-nums">
            {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        )}
        <p className="text-lg text-white/70">
          {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </p>
      </div>
    );
  }

  return (
    <div className="relative z-10 grid grid-cols-3 items-center px-8 pt-8 pb-2">
      <div className="justify-self-start">
        {settings.clockStyle === 'analog' ? (
          <AnalogClock now={now} accentColor={settings.accentColor} size={120} />
        ) : (
          <div className="font-mono text-4xl font-bold leading-none tabular-nums">
            {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        )}
      </div>

      {mosque?.name && (
        <h1 className="justify-self-center text-3xl font-semibold tracking-wide">{mosque.name}</h1>
      )}

      <p className="justify-self-end text-right text-xl text-white/80">
        {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </p>
    </div>
  );
}

interface BottomBarProps {
  layoutStyle: DisplayLayout;
  settings: DisplaySettings;
  timings: PrayerTimes | null;
  iqomahTimes: Record<PrayerKey, Date> | null;
  nextEvent: { type: 'adzan' | 'iqomah'; key: PrayerKey; time: Date } | null;
  countdown: string;
}

function BottomBar({ layoutStyle, settings, timings, iqomahTimes, nextEvent, countdown }: BottomBarProps) {
  if (!timings || !iqomahTimes) return null;

  // Tema "paper" & "themed" render grid jadwalnya sendiri (lihat PaperStage / ThemedStage).
  if (layoutStyle === 'paper' || layoutStyle === 'themed') return null;

  if (layoutStyle === 'card') {
    return (
      <div
        className="absolute inset-x-6 bottom-3 z-20 grid grid-cols-7 gap-3"
        style={{ transform: `scale(${settings.prayerTimesScale || 1})`, transformOrigin: 'center bottom' }}
      >
        {CARD_PRAYER_ORDER.map(({ key, label }) => {
          const isNext = nextEvent?.type === 'adzan' && nextEvent.key === key;
          return (
            <div
              key={key}
              className="flex aspect-square flex-col items-center justify-center rounded-xl text-center"
              style={{
                backgroundColor: isNext ? settings.accentColor : 'rgba(255,255,255,0.6)',
                color: isNext ? '#1e1b06' : '#0f172a',
                border: isNext ? `3px solid ${settings.accentColor}` : '1px solid rgba(255,255,255,0.4)',
              }}
            >
              <p className="text-[2.2rem] font-semibold uppercase tracking-wide opacity-70">{label}</p>
              <p className="font-mono text-[3.375rem] font-bold">{timings[key]}</p>
              {isNext && <p className="text-[2.2rem] font-medium opacity-80">{countdown}</p>}
            </div>
          );
        })}
      </div>
    );
  }

  if (layoutStyle === 'card2') {
    const first = CARD_PRAYER_ORDER.slice(0, 4);
    const second = CARD_PRAYER_ORDER.slice(4);
    const renderRow = (row: typeof CARD_PRAYER_ORDER) => (
      <div className="grid grid-cols-4 gap-3">
        {row.map(({ key, label }) => {
          const isNext = nextEvent?.type === 'adzan' && nextEvent.key === key;
          return (
            <div
              key={key}
              className="rounded-2xl px-3 py-4 text-center"
              style={{
                backgroundColor: isNext ? settings.accentColor : 'rgba(255,255,255,0.95)',
                color: isNext ? '#1e1b06' : '#0f172a',
                boxShadow: isNext ? `0 0 0 3px ${settings.accentColor}` : '0 4px 10px rgba(0,0,0,0.2)',
              }}
            >
              <p className="text-sm font-semibold uppercase tracking-wide opacity-70">{label}</p>
              <p className="font-mono text-2xl font-bold">{timings![key]}</p>
              {isNext && <p className="text-xs font-medium opacity-80">{countdown}</p>}
            </div>
          );
        })}
      </div>
    );
    return (
      <div className="relative z-10 space-y-2 px-8 pb-6">
        {renderRow(first)}
        {renderRow(second)}
      </div>
    );
  }

  if (layoutStyle === 'board') {
    return (
      <div className="relative z-10 px-8 pb-6">
        <div className="mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-white/20">
          {PRAYER_ORDER.map((key) => (
            <div
              key={key}
              className="flex items-center justify-between border-b border-white/10 px-8 py-3 last:border-b-0"
              style={{ backgroundColor: nextEvent?.key === key ? settings.accentColor : 'transparent' }}
            >
              <span className="text-xl font-semibold uppercase tracking-wide">{PRAYER_LABELS[key]}</span>
              <span className="font-mono text-xl">{timings[key]}</span>
              <span className="text-base text-white/70">
                Iqomah {iqomahTimes[key].toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (layoutStyle === 'bigclock') {
    return (
      <div className="relative z-10 flex justify-center gap-8 px-8 pb-6">
        {PRAYER_ORDER.map((key) => (
          <div
            key={key}
            className="text-center"
            style={{ color: nextEvent?.key === key ? settings.accentColor : 'white' }}
          >
            <p className="text-sm uppercase tracking-wide text-white/60">{PRAYER_LABELS[key]}</p>
            <p className="text-2xl font-semibold">{timings[key]}</p>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="relative z-10 grid grid-cols-5 gap-4 px-8 pb-6">
      {PRAYER_ORDER.map((key) => (
        <div
          key={key}
          className="rounded-xl px-6 py-3 text-center"
          style={{ backgroundColor: nextEvent?.key === key ? settings.accentColor : 'rgba(255,255,255,0.1)' }}
        >
          <p className="text-sm uppercase tracking-wide text-white/70">{PRAYER_LABELS[key]}</p>
          <p className="text-[1.95rem] font-semibold">{timings[key]}</p>
          <p className="text-xs text-white/60">
            Iqomah {iqomahTimes[key].toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
      ))}
    </div>
  );
}

// Tampil saat TV baru dinyalakan/direfresh, sampai data masjid, settings, dan jadwal sholat
// selesai dimuat — supaya tidak kelihatan layar polos/kosong sesaat sebelum tampilan utama siap.
// (Sengaja tidak ikut nunggu document.fonts.ready — API itu bisa tidak pernah resolve di
// sebagian WebView TV, jadi lebih aman diandalkan ke font self-hosted next/font yang sudah cepat.)
// Posisi & warna dipaksa lewat inline style (bukan cuma className Tailwind) karena di sebagian
// WebView TV/STB lama, stylesheet Tailwind v4 (pakai CSS modern seperti oklch()) gagal di-parse
// dan diam-diam diabaikan browser — teksnya jadi hitam & rata kiri-atas, bukan putih & center.
// Inline style tidak bergantung ke file CSS eksternal sama sekali, jadi selalu tampil benar.
function SplashScreen({ logoUrl, mosqueName }: { logoUrl: string | null; mosqueName: string }) {
  return (
    <div
      className="relative flex h-screen w-screen items-center justify-center bg-slate-950 text-white"
      style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#020617', color: '#fff', textAlign: 'center' }}
    >
      {logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt={mosqueName || 'Logo Masjid'} className="absolute inset-0 h-full w-full object-cover opacity-60" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.6 }} />
      )}
      <div className="relative z-10 flex flex-col items-center gap-5" style={{ position: 'relative', zIndex: 10, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem', padding: '0 1.5rem' }}>
        {!logoUrl && <Landmark className="size-24 animate-pulse text-white/70" style={{ color: 'rgba(255,255,255,0.7)' }} />}
        <p className="text-2xl font-medium text-white drop-shadow" style={{ color: '#fff', fontSize: '1.5rem', fontWeight: 500, textAlign: 'center' }}>{mosqueName || 'Adzan Masjid'}</p>
        <p className="text-sm text-white/70 drop-shadow" style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.875rem', textAlign: 'center' }}>Memuat tampilan...</p>
      </div>
    </div>
  );
}

// Pemasangan TV tanpa ketik token manual (~/.claude/plans/melodic-puzzling-teacup.md):
// TV ini belum "dikenal" sistem — TAMPILKAN kode pendek + QR, tidak pernah perlu mengetik
// apa pun di sini. Admin yang ketik/scan kode ini di HP-nya sendiri (lewat menu Tampilan TV
// > Perangkat). Begitu admin konfirmasi, TV otomatis dapat token & lanjut sendiri.
function NotPairedScreen({ onPaired }: { onPaired: (token: string) => void }) {
  const [code, setCode] = useState<string | null>(null);
  const [qrSvg, setQrSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  async function requestNewCode() {
    try {
      const res = await fetch('/api/display/pairing-code', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat kode');
      setCode(data.code);
      setError(null);
      const QRCode = (await import('qrcode')).default;
      const url = `${window.location.origin}/manajemen/tampilan?pairCode=${data.code}`;
      // SVG (bukan toDataURL/canvas) -- di sebagian WebView TV, rendering canvas GPU-accelerated
      // gagal diam-diam dan menghasilkan gambar putih polos. SVG murni tidak lewat canvas sama sekali.
      setQrSvg(await QRCode.toString(url, { type: 'svg', margin: 1, width: 200 }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat kode');
    }
  }

  useEffect(() => {
    requestNewCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!code) return;
    clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await fetch(`/api/display/pairing-code/${code}`);
        const data = await res.json();
        if (data.status === 'claimed' && data.token) {
          clearInterval(pollRef.current);
          onPaired(data.token);
        } else if (data.status === 'expired') {
          // Kode ini sudah mati — minta yang baru supaya layar TV selalu menampilkan kode hidup.
          clearInterval(pollRef.current);
          requestNewCode();
        }
      } catch {
        // Gagal poll sesaat (jaringan) — biarkan, coba lagi di interval berikutnya.
      }
    }, 3000);
    return () => clearInterval(pollRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  return (
    <div
      className="flex h-screen w-screen flex-col items-center justify-center gap-6 bg-slate-950 text-center text-white"
      style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1.5rem', backgroundColor: '#020617', color: '#fff', textAlign: 'center', padding: '2rem' }}
    >
      <Landmark className="size-16 text-white/50" style={{ color: 'rgba(255,255,255,0.5)' }} />
      <p className="max-w-md px-6 text-lg text-white/80" style={{ color: 'rgba(255,255,255,0.8)', fontSize: '1.125rem', maxWidth: '28rem' }}>Hubungkan TV ini lewat menu Tampilan TV di HP pengurus</p>

      {error && <p className="text-sm text-red-400" style={{ color: '#f87171', fontSize: '0.875rem' }}>{error}</p>}

      {code && (
        <div className="flex flex-col items-center gap-4" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
          {qrSvg && (
            <div
              role="img"
              aria-label="QR pemasangan"
              className="rounded-xl bg-white p-3"
              style={{ borderRadius: '0.75rem', backgroundColor: '#fff', padding: '0.75rem', display: 'inline-flex', lineHeight: 0 }}
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
          )}
          <p className="text-sm uppercase tracking-widest text-white/50" style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.875rem', textTransform: 'uppercase', letterSpacing: '0.2em' }}>atau ketik kode ini</p>
          <p className="font-mono text-6xl font-bold tracking-[0.3em]" style={{ color: '#fff', fontFamily: 'monospace', fontSize: '3.75rem', fontWeight: 700, letterSpacing: '0.3em' }}>{code}</p>
        </div>
      )}
    </div>
  );
}

export default function DisplayPage() {
  const now = useNow();

  // Reload otomatis sekali sehari (dini hari) -- WebView di TV/STB biasanya dibuka sekali lalu
  // dibiarkan menyala bertahun-tahun tanpa pernah di-restart, jadi tanpa ini pembaruan kode (fitur
  // baru dkk) tidak akan pernah masuk sampai ada yang me-restart manual perangkatnya.
  useEffect(() => {
    if (!now) return;
    if (now.getHours() === DAILY_RELOAD_HOUR && now.getMinutes() === 0 && now.getSeconds() < 2) {
      window.location.reload();
    }
  }, [now]);

  const [mosque, setMosque] = useState<MosqueConfig | null>(null);
  const [settings, setSettings] = useState<DisplaySettings>(DEFAULT_SETTINGS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [hadits, setHadits] = useState<Hadits[]>([]);
  const [petugasJumat, setPetugasJumat] = useState<PetugasJumat[]>([]);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [pengurus, setPengurus] = useState<PengurusMasjid[]>([]);
  const [kajian, setKajian] = useState<JadwalKajian[]>([]);
  const [timings, setTimings] = useState<PrayerTimes | null>(null);
  const [hijri, setHijri] = useState<HijriDate | null>(null);
  const [isOfflineEstimate, setIsOfflineEstimate] = useState(false);
  const [phbi, setPhbi] = useState<NearestPhbi | null>(null);
  const [bgIndex, setBgIndex] = useState(0);
  const [overlayHadits, setOverlayHadits] = useState<Hadits | null>(null);
  const [activeStage, setActiveStage] = useState<StageItem | null>(null);
  const [stageIndex, setStageIndex] = useState(0);
  const [haditsCategoryIndex, setHaditsCategoryIndex] = useState(0);
  const [showSilentNotice, setShowSilentNotice] = useState(false);
  const [mosqueLoaded, setMosqueLoaded] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [splashTimedOut, setSplashTimedOut] = useState(false);
  const [deviceToken, setDeviceToken] = useState<string | null | undefined>(undefined); // undefined = belum dicek
  const [tvFeed, setTvFeed] = useState<TvFeed | null>(null);

  const firedRef = useRef<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement>(null);
  const iqomahBeepRef = useRef<HTMLAudioElement>(null);
  const overlayTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stageCycleRef = useRef(0);
  const stageAdvanceRef = useRef<() => void>(() => {});
  const silentTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTapRef = useRef(0);
  const feedRefreshSecRef = useRef(60);

  function handleDoubleTap() {
    const nowMs = Date.now();
    if (nowMs - lastTapRef.current < 350) {
      lastTapRef.current = 0;
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } else {
      lastTapRef.current = nowMs;
    }
  }

  // Fase 2 unifikasi (~/.claude/plans/melodic-puzzling-teacup.md): mosque/config & settings/display
  // pindah dari Firestore ke feed TV (sama token/mekanisme Tahap 7) — bentuk state `mosque`/
  // `settings` SENGAJA dipertahankan sama supaya ratusan pemakaiannya di bawah tidak berubah.
  useEffect(() => {
    if (!tvFeed) return;
    setMosque({
      name: tvFeed.mosque.name,
      address: tvFeed.mosque.address,
      latitude: tvFeed.mosque.latitude ?? 0,
      longitude: tvFeed.mosque.longitude ?? 0,
      calcMethod: tvFeed.mosque.calcMethod,
      iqomahDelays: tvFeed.mosque.iqomahDelays,
      logoUrl: tvFeed.mosque.logo_url ?? '',
    });
    setMosqueLoaded(true);
  }, [tvFeed]);

  useEffect(() => {
    if (!tvFeed?.theme) return;
    setSettings({ ...DEFAULT_SETTINGS, ...tvFeed.theme });
    setSettingsLoaded(true);
  }, [tvFeed]);

  // Jaring pengaman: jangan sampai layar pembuka nyangkut selamanya kalau ada data yang
  // belum/tidak pernah diisi (misal mosque config baru dibuat tapi koordinat belum diisi).
  useEffect(() => {
    const t = setTimeout(() => setSplashTimedOut(true), SPLASH_MAX_WAIT_MS);
    return () => clearTimeout(t);
  }, []);

  // Fase 3 unifikasi: pengumuman pindah sumber dari Firestore ke feed TV — bentuk state
  // `announcements` DIPERTAHANKAN sama (Announcement[]) supaya pemakaiannya di bawah tidak berubah.
  useEffect(() => {
    if (!tvFeed) return;
    setAnnouncements(
      tvFeed.announcements.map((a, i) => ({
        id: `ann-${i}`,
        text: a.text,
        isImportant: a.isImportant,
        active: true,
        startAt: null,
        endAt: null,
        order: i,
        createdBy: '',
        createdAt: 0,
      }))
    );
  }, [tvFeed]);

  // Tahap 7 PRD: konten hadits/doa/niat/pengumuman pindah sumber dari Firestore "hadits"
  // ke MySQL content_tickers (lewat feed TV) — bentuk state `hadits` SENGAJA dipertahankan
  // sama persis (array Hadits[]) supaya seluruh logika render di bawah (grup per kategori,
  // ticker, dst) tidak perlu diubah sama sekali, cuma sumbernya yang beda.
  useEffect(() => {
    if (!tvFeed) return;
    setHadits(
      tvFeed.content_tickers.map((t, i) => ({
        id: `ct-${i}`,
        // Ketiganya opsional (lihat tab Konten Ticker) — prioritaskan terjemahan (paling gampang
        // dibaca umum), lalu latin, baru arab kalau cuma itu yang diisi.
        text: t.translation || t.latin || t.arabic || '',
        source: '',
        prayer: 'Fajr',
        category: TV_FEED_CATEGORY_MAP[t.category],
        active: true,
        order: i,
        createdBy: '',
        createdAt: 0,
      }))
    );
  }, [tvFeed]);

  // Bagian 7 PRD: baca token pemasangan dari URL (?pair=...) sekali, simpan di localStorage,
  // lalu bersihkan dari alamat — selanjutnya token dibaca dari localStorage saja tiap TV
  // dinyalakan ulang. Tanpa token sama sekali -> NotPairedScreen (lihat return di bawah).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pairToken = params.get('pair');
    if (pairToken) {
      try {
        localStorage.setItem(TV_TOKEN_STORAGE_KEY, pairToken);
      } catch {
        // Private mode/localStorage diblokir — token tetap dipakai untuk sesi ini saja.
      }
      const url = new URL(window.location.href);
      url.searchParams.delete('pair');
      window.history.replaceState({}, '', url.toString());
    }
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(TV_TOKEN_STORAGE_KEY);
    } catch {
      // ignore
    }
    setDeviceToken(pairToken || stored || null);
  }, []);

  // Poll /api/display/feed tiap `refresh_seconds` (dari feed itu sendiri, default 60 detik
  // sebelum pengambilan pertama). Kalau gagal (internet putus), feed TERAKHIR tetap dipakai —
  // jam & jadwal sholat tetap berjalan terlepas dari ini (PRD bagian 7 "Perilaku TV").
  useEffect(() => {
    if (!deviceToken) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const res = await fetch('/api/display/feed', { headers: { Authorization: `Bearer ${deviceToken}` } });
        if (res.status === 401) {
          // Token dicabut/tidak valid lagi — kembali ke layar "belum terhubung".
          try {
            localStorage.removeItem(TV_TOKEN_STORAGE_KEY);
          } catch {
            // ignore
          }
          if (!cancelled) setDeviceToken(null);
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as TvFeed;
          if (!cancelled) {
            setTvFeed(data);
            feedRefreshSecRef.current = data.settings.refresh_seconds || 60;
          }
        }
      } catch {
        // Gagal ambil (offline dll.) — sengaja tidak mengubah tvFeed, biarkan data lama dipakai.
      } finally {
        if (!cancelled) timer = setTimeout(poll, feedRefreshSecRef.current * 1000);
      }
    }
    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [deviceToken]);

  // Fase 3 unifikasi: petugas Jumat pindah ke duty_schedules MySQL (lewat feed). Feed cuma
  // mengirim jadwal HARI INI (yang dibutuhkan banner Jumat), jadi array ini isinya 0 atau 1
  // entri — bentuknya tetap PetugasJumat[] supaya `jumatIni` di bawah tidak perlu diubah.
  // Dep `now?.toDateString()` (bukan `now`) — supaya efek ini cuma jalan saat TANGGAL berganti,
  // bukan tiap detik ikut jam. (Tidak pakai variabel `dateKey` yang isinya sama karena itu
  // dideklarasikan jauh di bawah — kena temporal dead zone saat dep array dievaluasi di sini.)
  useEffect(() => {
    if (!now) return;
    const duty = tvFeed?.duties.today_friday;
    setPetugasJumat(
      duty
        ? [{ id: 'duty-today', date: now.getTime(), khotib: duty.khotib, muroqi: duty.muroqi, muadzin: duty.muadzin, createdBy: '', createdAt: 0 }]
        : []
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tvFeed, now?.toDateString()]);

  // Fase 4 unifikasi: slide media (gambar/video + jadwal jam tayang manual) pindah sumber dari
  // Firestore "slides" ke feed TV — bentuk state `slides` DIPERTAHANKAN sama (Slide[]) supaya
  // visibleSlides/isSlideScheduledNow/MediaSlide di bawah tidak perlu diubah sama sekali. Feed
  // cuma mengirim slide yang isActive (dicek di buildDisplayFeed), jadi tidak perlu filter lagi.
  useEffect(() => {
    if (!tvFeed) return;
    const media = tvFeed.slides.filter((s) => s.type === 'media' && s.media_url);
    setSlides(
      media.map((s, i) => ({
        id: `media-${i}`,
        mediaUrl: s.media_url ?? '',
        mediaType: s.media_type ?? 'image',
        label: s.label ?? '',
        active: true,
        order: i,
        createdBy: '',
        createdAt: 0,
        scheduleEnabled: s.schedule_enabled ?? false,
        startTime: s.start_time ?? '',
        endTime: s.end_time ?? '',
        durationSeconds: s.duration_seconds,
      }))
    );
  }, [tvFeed]);

  // Fase 3 unifikasi: pengurus masjid & jadwal kajian mingguan pindah sumber dari Firestore ke
  // feed TV — bentuk state keduanya DIPERTAHANKAN sama supaya PengurusTable/KajianTable dan
  // logika "kajian terdekat" di bawah tidak perlu diubah sama sekali.
  useEffect(() => {
    if (!tvFeed) return;
    setPengurus(
      tvFeed.committee.map((c, i) => ({ id: `cm-${i}`, name: c.name, role: c.role, level: c.level, order: i, createdBy: '', createdAt: 0 }))
    );
  }, [tvFeed]);

  useEffect(() => {
    if (!tvFeed) return;
    setKajian(
      tvFeed.weekly_classes.map((k, i) => ({
        id: `wc-${i}`,
        name: k.name,
        teacher: k.teacher ?? '',
        // day_of_week 0-6 ala getDay() -> nama hari, indeks DAYS_OF_WEEK memang 0 = Ahad.
        day: DAYS_OF_WEEK[k.day_of_week] ?? 'Ahad',
        time: k.time,
        place: k.place ?? '',
        active: true,
        createdBy: '',
        createdAt: 0,
      }))
    );
  }, [tvFeed]);

  // Slide dengan jadwal jam manual (scheduleEnabled) hanya ikut rotasi selama jam tayangnya;
  // dicek ulang tiap detik karena bergantung pada `now`.
  const visibleSlides = useMemo(
    () => (now ? slides.filter((s) => isSlideScheduledNow(s, now)) : slides),
    [slides, now]
  );

  // Tahap 7 PRD: 4 slide finansial baru (display_slides MySQL, lewat feed) ditambahkan ke
  // rotasi yang sudah ada — "friday_report"/"qris" di-skip kalau datanya memang kosong
  // (di luar jendela BR-53 / belum ada gambar QRIS) daripada tampil kosong.
  const tvFeedStageItems = useMemo<StageItem[]>(() => {
    if (!tvFeed) return [];
    const items: StageItem[] = [];
    for (const s of tvFeed.slides) {
      if (s.type === 'friday_report' && tvFeed.friday_report) {
        items.push({ kind: 'friday_report', durationSeconds: s.duration_seconds, report: tvFeed.friday_report });
      } else if (s.type === 'program_progress' && s.program) {
        items.push({ kind: 'program_progress', durationSeconds: s.duration_seconds, program: s.program });
      } else if (s.type === 'fund_balances') {
        items.push({ kind: 'fund_balances', durationSeconds: s.duration_seconds, funds: tvFeed.funds });
      } else if (s.type === 'qris' && tvFeed.mosque.qris_url) {
        items.push({ kind: 'qris', durationSeconds: s.duration_seconds, url: tvFeed.mosque.qris_url });
      } else if (s.type === 'announcement' && s.announcement_text) {
        items.push({ kind: 'tv_announcement', durationSeconds: s.duration_seconds, text: s.announcement_text });
      }
      // type === 'media' sengaja belum diikutkan — lihat komentar di deklarasi StageItem.
    }
    // CCTV bukan row display_slides (sama seperti pengurus/kajian di bawah) — cuma kamera yang
    // ditoggle "sertakan di slide TV" lewat /manajemen/cctv yang sampai di sini.
    for (const c of tvFeed.cctv_cameras) {
      items.push({ kind: 'cctv', durationSeconds: c.duration_seconds, streamKey: c.stream_key, name: c.name });
    }
    return items;
  }, [tvFeed]);

  const rawStageItems = useMemo<StageItem[]>(() => {
    const items: StageItem[] = visibleSlides.map((slide) => ({ kind: 'slide', slide }));
    if (settings.kepengurusanEnabled && pengurus.length > 0) {
      items.push({ kind: 'pengurus' });
    }
    if (settings.kajianEnabled && kajian.length > 0) {
      items.push({ kind: 'kajian' });
    }
    items.push(...tvFeedStageItems);
    return items;
  }, [visibleSlides, pengurus, kajian, settings.kepengurusanEnabled, settings.kajianEnabled, tvFeedStageItems]);

  // `visibleSlides` (lewat isSlideScheduledNow) dihitung ulang TIAP DETIK ikut `now` (dipakai
  // juga buat jam berjalan) — jadi rawStageItems di atas dapat array literal BARU tiap detik
  // walau isinya persis sama. Kalau stageItems langsung dipakai apa adanya sebagai dependency
  // effect rotasi di bawah, effect itu akan ke-reset tiap detik juga (teardown+pasang timer
  // baru), dan `delayTimer`-nya TIDAK PERNAH sempat menyala — slide/pengurus/kajian yang
  // sedang tampil jadi macet selamanya di item yang sama (video tetap lanjut karena dipicu
  // onEnded langsung, bukan lewat timer ini, makanya bug ini gampang lolos tanpa disadari).
  // Stabilkan di sini: cuma ganti reference kalau ISINYA benar-benar berubah (dibanding JSON),
  // bukan tiap kali factory-nya dipanggil ulang.
  const stageItemsSignatureRef = useRef('');
  const stageItemsRef = useRef<StageItem[]>([]);
  const stageItems = useMemo(() => {
    const signature = JSON.stringify(rawStageItems);
    if (signature === stageItemsSignatureRef.current) return stageItemsRef.current;
    stageItemsSignatureRef.current = signature;
    stageItemsRef.current = rawStageItems;
    return rawStageItems;
  }, [rawStageItems]);

  useEffect(() => {
    if (stageItems.length === 0) return;

    let cancelled = false;
    let delayTimer: ReturnType<typeof setTimeout> | undefined;

    function advance() {
      if (cancelled) return;
      clearTimeout(delayTimer);
      showNext();
    }

    function showNext() {
      if (cancelled) return;
      const idx = stageCycleRef.current % stageItems.length;
      stageCycleRef.current += 1;
      const item = stageItems[idx];
      setActiveStage(item);
      setStageIndex(idx);

      if (item.kind === 'slide' && item.slide.mediaType === 'video') {
        if (stageItems.length > 1) {
          // Durasi mengikuti video itu sendiri lewat onEnded (lihat render).
          // Backstop kalau video gagal/macet supaya rotasi tidak tersangkut selamanya.
          delayTimer = setTimeout(advance, VIDEO_MAX_DISPLAY_SEC * 1000);
        }
        // Kalau cuma 1 item di rotasi, video dibiarkan loop selamanya (lihat render) — tidak dijadwalkan apa pun.
      } else {
        const durationSec =
          item.kind === 'pengurus'
            ? PENGURUS_DISPLAY_SEC
            : item.kind === 'kajian'
              ? KAJIAN_DISPLAY_SEC
              : item.kind === 'friday_report' ||
                  item.kind === 'program_progress' ||
                  item.kind === 'fund_balances' ||
                  item.kind === 'qris' ||
                  item.kind === 'tv_announcement' ||
                  item.kind === 'cctv'
                ? item.durationSeconds
                // Gambar (video sudah ditangani cabang di atas) -- dulu SELALU SLIDE_DISPLAY_SEC
                // (12 detik) tetap, mengabaikan "Durasi (detik)" yang diisi admin saat nambah
                // slide gambar (nilainya tersimpan di DB tapi tidak pernah dibaca lagi di sini).
                : item.kind === 'slide'
                  ? item.slide.durationSeconds || SLIDE_DISPLAY_SEC
                  : SLIDE_DISPLAY_SEC;
        delayTimer = setTimeout(advance, durationSec * 1000);
      }
    }

    stageAdvanceRef.current = advance;
    delayTimer = setTimeout(showNext, 8000);

    return () => {
      cancelled = true;
      clearTimeout(delayTimer);
    };
  }, [stageItems]);

  useEffect(() => {
    // Semua ukuran di halaman ini pakai rem, yang besarnya tetap (bukan relatif layar) secara bawaan.
    // Supaya proporsinya SAMA di TV ukuran berapa pun (bukan cuma TV yang dipakai waktu desain),
    // skala root font-size ikut lebar layar sungguhan (dibanding referensi 1920px), dikalikan fontScale admin.
    const REFERENCE_WIDTH = 1920;
    function applyScale() {
      const viewportScale = window.innerWidth / REFERENCE_WIDTH;
      document.documentElement.style.fontSize = `${viewportScale * (settings.fontScale || 1) * 100}%`;
    }
    applyScale();
    window.addEventListener('resize', applyScale);
    return () => {
      window.removeEventListener('resize', applyScale);
      document.documentElement.style.fontSize = '';
    };
  }, [settings.fontScale]);

  const refreshPrayerTimes = useCallback(() => {
    if (!mosque || !mosque.latitude || !mosque.longitude) return;
    fetchPrayerTimes(mosque.latitude, mosque.longitude, mosque.calcMethod ?? DEFAULT_CALC_METHOD)
      .then(({ timings, hijri, offline }) => {
        setTimings(timings);
        setHijri(hijri);
        setIsOfflineEstimate(!!offline);
      })
      .catch(() => {});
  }, [mosque]);

  const dateKey = now?.toDateString() ?? '';
  useEffect(() => {
    refreshPrayerTimes();
  }, [refreshPrayerTimes, dateKey]);

  // Selagi masih mode offline, coba lagi berkala ke Aladhan — begitu internet nyala lagi di
  // tengah hari, layar otomatis balik ke data online tanpa perlu nunggu pergantian hari atau
  // di-refresh manual (lihat pertanyaan pemilik: "gimana caranya online lagi").
  useEffect(() => {
    if (!isOfflineEstimate) return;
    const id = setInterval(refreshPrayerTimes, OFFLINE_RETRY_INTERVAL_MS);
    return () => clearInterval(id);
  }, [isOfflineEstimate, refreshPrayerTimes]);

  useEffect(() => {
    if (!hijri || !now) return;
    fetchNearestPhbi(hijri, now)
      .then(setPhbi)
      .catch(() => {});
  }, [hijri, dateKey]);

  // Gabungan semua konten ticker (ContentTicker MySQL: Hadits/Doa/Niat/Pengumuman) + Pengumuman
  // (Announcement MySQL, Konten TV) dikelompokkan per kategori — SATU sumber dipakai bareng oleh
  // ticker bawah (klasik/kertas, di bawah) dan Kartu Hadits tema "Tema Lengkap" (lihat bagian
  // bawah file), supaya Pengumuman dari Konten TV ikut tampil di kedua tempat, bukan cuma ticker
  // klasik seperti sebelumnya (Tema Lengkap sebelumnya tidak pernah menampilkannya sama sekali).
  const contentByCategory = useMemo(() => {
    const groups: Record<ContentCategory, Hadits[]> = { hadits: [], doa: [], niat: [], pengumuman: [] };
    for (const h of hadits) groups[h.category].push(h);
    announcements.forEach((a, i) => {
      groups.pengumuman.push({
        id: `ann-${i}`,
        text: a.text,
        source: '',
        prayer: 'Fajr',
        category: 'pengumuman',
        active: true,
        order: groups.pengumuman.length,
        createdBy: '',
        createdAt: 0,
        isImportant: a.isImportant,
      });
    });
    return groups;
  }, [hadits, announcements]);

  // 'all' = semua kategori ikut, 'none' = tidak ada, atau satu kategori spesifik saja.
  const activeTickerCategories = useMemo(
    () =>
      settings.tickerInfoMode === 'none'
        ? []
        : settings.tickerInfoMode === 'all'
          ? CONTENT_CATEGORY_ORDER
          : [settings.tickerInfoMode],
    [settings.tickerInfoMode]
  );

  // Ticker klasik/"Kertas Pastel" — satu baris gabungan semua kategori aktif. Dipertahankan
  // sebagai segmen (bukan string polos) supaya pengumuman yang ditandai penting bisa dikasih
  // gaya berkedip sendiri (lihat TickerLine) di tengah teks berjalan lainnya.
  const tickerSegments: TickerSegment[] = useMemo(
    () =>
      activeTickerCategories
        .flatMap((c) => contentByCategory[c])
        .map((h) => ({ text: h.text + (h.source ? ` — ${h.source}` : ''), important: !!h.isImportant })),
    [activeTickerCategories, contentByCategory]
  );

  const tickerText = tickerSegments.map((s) => s.text).join('     •     ');
  const marqueeDurationSec = Math.max(20, tickerText.length * 0.15);

  useEffect(() => {
    if (settings.backgroundType !== 'image' || settings.backgroundImages.length < 2) return;
    const id = setInterval(
      () => setBgIndex((i) => (i + 1) % settings.backgroundImages.length),
      (settings.backgroundSlideshowIntervalSec || 15) * 1000
    );
    return () => clearInterval(id);
  }, [settings.backgroundType, settings.backgroundImages, settings.backgroundSlideshowIntervalSec]);

  // Fase 4 unifikasi: ticker kas layout classic/paper pindah dari Firestore collection "kas"
  // (ledger uji coba, sudah usang) ke saldo pos dana ASLI (tvFeed.funds, sistem keuangan PRD) —
  // cuma total per pos dana, BUKAN rincian transaksi satuan (BR-51: tidak ada data transaksi
  // per baris yang boleh tampil di TV, beda dari ledger lama yang menampilkan tiap transaksi).
  const kasText = useMemo(() => {
    if (!tvFeed || tvFeed.funds.length === 0) return '';
    const items = tvFeed.funds.map((f) => `${f.name}: ${IDR.format(f.balance)}`);
    return `Kas Masjid — ${items.join('     •     ')}`;
  }, [tvFeed]);
  const kasMarqueeDurationSec = Math.max(20, kasText.length * 0.15);

  const jumatIni = useMemo(() => {
    if (!now || now.getDay() !== 5) return null;
    return petugasJumat.find((p) => new Date(p.date).toDateString() === now.toDateString()) ?? null;
  }, [now, petugasJumat]);

  // Tahap 7 PRD: kartu "Khatib Jumat" & "Kajian Berikutnya" tema "Tema Lengkap" pindah sumber
  // dari Firestore petugasJumat/jadwalKajian (upcomingJumat/upcomingKajian, dihapus) ke
  // duty_schedules MySQL lewat feed TV — sesuai 6.10 "Kartu info ... dari duty_schedules".
  // Hitung Mundur PHBI bersifat opsional (muncul kalau datanya ada) — detail Kas TIDAK
  // dimasukkan sebagai baris di sini karena tidak ada ruang untuk rinciannya.
  const themedInfoRows = useMemo(() => {
    const nextStudy = tvFeed?.duties.next_study ?? null;
    const rows: { label: string; value: string; note?: string }[] = [];
    // Tiap Jumat bisa punya "paket" petugas beda (khatib+muroqi+muadzin) — cuma ditampilkan
    // mulai Kamis jam 14:00 s.d. Jumat jam 14:00 (jendela 24 jam sebelum Jumat itu sendiri);
    // di luar jendela itu kartu dipakai buat info lain saja (Kajian Berikutnya/PHBI).
    const nextFriday = tvFeed?.duties.next_friday ?? null;
    if (settings.fridayBannerEnabled && nextFriday && now) {
      const friday = new Date(nextFriday.date);
      const windowEnd = new Date(friday);
      windowEnd.setHours(14, 0, 0, 0);
      const windowStart = new Date(friday);
      windowStart.setDate(windowStart.getDate() - 1);
      windowStart.setHours(14, 0, 0, 0);
      if (now >= windowStart && now < windowEnd) {
        rows.push({ label: 'Khatib Jumat', value: nextFriday.khatib || 'Belum dijadwalkan' });
        if (nextFriday.muroqi) rows.push({ label: 'Muroqi', value: nextFriday.muroqi });
        if (nextFriday.muadzin) rows.push({ label: 'Muadzin', value: nextFriday.muadzin });
      }
    }
    rows.push({
      label: 'Kajian Berikutnya',
      value: nextStudy?.title || nextStudy?.person || 'Belum ada jadwal',
      note: nextStudy?.when,
    });
    if (settings.phbiEnabled && phbi && phbi.daysUntil >= 0) {
      rows.push({
        label: 'Hitung Mundur PHBI',
        value: phbi.name,
        note: phbi.daysUntil === 0 ? 'Hari Ini' : `-${phbi.daysUntil} Hari`,
      });
    }
    return rows;
  }, [tvFeed, phbi, now, settings.fridayBannerEnabled, settings.phbiEnabled]);

  // Tahap 7 PRD bagian 6.10/7: ticker INFO tema "Tema Lengkap" ikut `ticker_mode` (saldo/infaq/
  // teks custom) DITAMBAH Pengumuman (dari Konten Ticker maupun Konten TV, lihat contentByCategory
  // di atas) kalau kategori itu aktif di "Ticker Info bawah" — supaya Pengumuman tidak lagi ikut
  // bergilir bareng Hadits/Doa/Niat di Kartu Hadits (bikin keduanya "bertabrakan" di satu tempat),
  // melainkan tempatnya sendiri di running text paling bawah, terpisah dari Kartu Hadits di atas.
  const themedTickerSegments: TickerSegment[] = useMemo(() => {
    if (!tvFeed) return [];
    const mode = tvFeed.settings.ticker_mode;
    let financialText = '';
    if (mode === 'custom') {
      financialText = tvFeed.settings.ticker_custom_text || '';
    } else if (mode === 'last_friday_infaq') {
      const lf = tvFeed.last_friday_infaq;
      if (lf) {
        const dateLabel = new Date(lf.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
        financialText = `Infaq Jumat terakhir (${dateLabel}): ${IDR.format(lf.amount)}`;
      }
    } else {
      financialText = tvFeed.funds.map((f) => `${f.name}: ${IDR.format(f.balance)}`).join('     •     ');
    }

    const segments: TickerSegment[] = [];
    if (financialText) segments.push({ text: financialText, important: false });
    if (activeTickerCategories.includes('pengumuman')) {
      for (const h of contentByCategory.pengumuman) {
        segments.push({ text: h.text + (h.source ? ` — ${h.source}` : ''), important: !!h.isImportant });
      }
    }
    return segments;
  }, [tvFeed, activeTickerCategories, contentByCategory]);
  const themedTickerText = themedTickerSegments.map((s) => s.text).join('     •     ');
  const themedMarqueeDurationSec = Math.max(20, themedTickerText.length * 0.15);

  // Kartu Hadits tema "Tema Lengkap" dibuat running text font besar (bukan kutipan statis kecil) —
  // supaya tetap terbaca dari jarak jauh/TV dipasang tinggi. Kontennya digilir PER KATEGORI
  // (Hadits/Doa/Niat SAJA — Pengumuman sengaja TIDAK ikut di sini, lihat themedTickerText di
  // atas) biar label kartu selalu sesuai isi yang sedang tampil, bukan dicampur jadi satu teks
  // panjang dengan label "Hadits" yang bisa salah kalau isinya ternyata Doa/Pengumuman.
  const nonEmptyHaditsCategories = useMemo(
    () => activeTickerCategories.filter((c) => c !== 'pengumuman' && contentByCategory[c].length > 0),
    [activeTickerCategories, contentByCategory]
  );

  const activeHaditsCategory: ContentCategory =
    nonEmptyHaditsCategories.length > 0
      ? nonEmptyHaditsCategories[haditsCategoryIndex % nonEmptyHaditsCategories.length]
      : 'hadits';
  const hadisTickerLabel = CONTENT_CATEGORY_LABELS[activeHaditsCategory];

  const hadisTickerText = useMemo(
    () =>
      nonEmptyHaditsCategories.length > 0
        ? contentByCategory[activeHaditsCategory]
            .map((h) => h.text + (h.source ? ` — ${h.source}` : ''))
            .join('     •     ')
        : '',
    [nonEmptyHaditsCategories, contentByCategory, activeHaditsCategory]
  );
  const hadisTickerDurationSec = Math.max(HADITS_CATEGORY_DISPLAY_SEC, hadisTickerText.length * 0.15);

  // Ganti kategori (Hadits -> Doa -> Niat -> ulang) PERSIS setelah teks kategori yang sedang
  // tampil selesai satu putaran penuh marquee-nya (hadisTickerDurationSec, dihitung dari
  // panjang teks gabungan kategori itu) — BUKAN jangka waktu tetap. Sebelumnya dipatok 20
  // detik rata (HADITS_CATEGORY_DISPLAY_SEC) untuk SEMUA kategori, jadi kategori yang isinya
  // banyak/panjang (misal 3 hadits digabung jadi satu teks berjalan) kepotong di tengah
  // sebelum semua isinya sempat lewat, lalu "dipaksa" ganti ke kategori lain — makanya
  // hadits/doa yang isinya lebih dari satu item kelihatan tidak pernah "selesai satu per
  // satu". setTimeout (bukan setInterval) dibuat ulang tiap kali kategori/isinya berubah,
  // dijadwalkan sesuai durasi kategori yang SEDANG tampil saat itu.
  useEffect(() => {
    if (nonEmptyHaditsCategories.length <= 1) return;
    const id = setTimeout(() => setHaditsCategoryIndex((i) => i + 1), hadisTickerDurationSec * 1000);
    return () => clearTimeout(id);
  }, [nonEmptyHaditsCategories.length, haditsCategoryIndex, hadisTickerDurationSec]);

  // Tema "Tema Lengkap": slide ikut berotasi tapi SELALU dalam kotak media yang disediakan,
  // tidak pernah menutupi seluruh layar (lihat MediaBox di themed-stage.tsx).
  const currentSlide = activeStage?.kind === 'slide' ? activeStage.slide : visibleSlides[0] ?? null;
  const slideIndex =
    activeStage?.kind === 'slide' ? Math.max(0, visibleSlides.findIndex((s) => s.id === activeStage.slide.id)) : 0;

  // Media berikutnya di rotasi — disiapkan/dibuffer dari sekarang (lihat MediaSlide) supaya panel
  // media tidak pernah terlihat kosong/macet pas giliran berganti.
  const upcomingStage = stageItems.length > 1 ? stageItems[(stageIndex + 1) % stageItems.length] : null;
  const upcomingSlide = upcomingStage?.kind === 'slide' ? upcomingStage.slide : null;
  const fallbackLogoUrl = mosque?.logoUrl || null;
  const mosqueName = mosque?.name || '';

  const iqomahDelays = mosque?.iqomahDelays ?? DEFAULT_IQOMAH_DELAYS;

  const iqomahTimes = useMemo(() => {
    if (!timings || !now) return null;
    const result = {} as Record<PrayerKey, Date>;
    for (const key of PRAYER_ORDER) {
      const adzan = timeStringToDate(timings[key], now);
      result[key] = new Date(adzan.getTime() + iqomahDelays[key] * 60000);
    }
    return result;
  }, [timings, now, iqomahDelays]);

  const nextEvent = useMemo(() => {
    if (!timings || !iqomahTimes || !now) return null;
    type Event = { type: 'adzan' | 'iqomah'; key: PrayerKey; time: Date };
    const events: Event[] = [];
    for (const key of PRAYER_ORDER) {
      events.push({ type: 'adzan', key, time: timeStringToDate(timings[key], now) });
      events.push({ type: 'iqomah', key, time: iqomahTimes[key] });
    }
    events.sort((a, b) => a.time.getTime() - b.time.getTime());
    const upcoming = events.find((e) => e.time.getTime() > now.getTime());
    if (upcoming) return upcoming;
    const tomorrowFajr = timeStringToDate(timings.Fajr, new Date(now.getTime() + 86400000));
    return { type: 'adzan' as const, key: 'Fajr' as PrayerKey, time: tomorrowFajr };
  }, [timings, iqomahTimes, now]);

  const countdown = useMemo(() => {
    if (!nextEvent || !now) return '';
    const diff = Math.max(0, nextEvent.time.getTime() - now.getTime());
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    // Iqamah biasanya tinggal hitungan menit -- tampilkan "00:" jam cuma bikin angka
    // kelihatan nggak center (dominan ke kanan). Jam cuma muncul kalau memang > 0.
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }, [nextEvent, now]);

  // Dipakai khusus progress bar kartu jam tema "Tema Lengkap" — seberapa jauh waktu sudah
  // berjalan dari event (adzan/iqomah) sebelumnya menuju event berikutnya.
  const prevEventTime = useMemo(() => {
    if (!timings || !iqomahTimes || !now) return null;
    const times: Date[] = [];
    for (const key of PRAYER_ORDER) {
      times.push(timeStringToDate(timings[key], now));
      times.push(iqomahTimes[key]);
    }
    times.sort((a, b) => a.getTime() - b.getTime());
    const past = times.filter((t) => t.getTime() <= now.getTime());
    if (past.length > 0) return past[past.length - 1];
    return new Date(now.getTime() - 6 * 3600000);
  }, [timings, iqomahTimes, now]);

  const mainProgress = useMemo(() => {
    if (!nextEvent || !prevEventTime || !now) return 0;
    const total = nextEvent.time.getTime() - prevEventTime.getTime();
    if (total <= 0) return 0;
    return (now.getTime() - prevEventTime.getTime()) / total;
  }, [nextEvent, prevEventTime, now]);

  const iqomahProgress = useMemo(() => {
    if (!nextEvent || nextEvent.type !== 'iqomah' || !timings || !now) return 0;
    const adzanTime = timeStringToDate(timings[nextEvent.key], now);
    const total = nextEvent.time.getTime() - adzanTime.getTime();
    if (total <= 0) return 0;
    return (now.getTime() - adzanTime.getTime()) / total;
  }, [nextEvent, timings, now]);

  // Sekali per adzan per hari: bunyikan suara & tampilkan hadits fullscreen sesaat.
  // Sekali per iqomah per hari: tampilkan pemberitahuan "Harap Tenang" fullscreen.
  useEffect(() => {
    if (!timings || !iqomahTimes || !now) return;
    for (const key of PRAYER_ORDER) {
      const adzanTime = timeStringToDate(timings[key], now);
      const fireKeyAdzan = `${dateKey}-${key}-adzan`;
      if (hasJustPassed(now, adzanTime) && !firedRef.current.has(fireKeyAdzan)) {
        firedRef.current.add(fireKeyAdzan);

        const soundSetting = settings.adzanSoundByPrayer[key];
        if (soundSetting.mode !== 'off' && audioRef.current) {
          const url = soundSetting.mode === 'custom' ? soundSetting.url : settings.adzanDefaultSoundUrl;
          audioRef.current.src = url || DEFAULT_ADZAN_BEEP_DATA_URI;
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch(() => {});
        }

        // Sejak Tahap 7 (content_tickers MySQL) hadits tidak lagi ditandai per-sholat seperti
        // Firestore dulu (skema PRD tidak punya field itu) — dipilih dari kategori "hadits" saja.
        const forThisPrayer = hadits.filter((h) => h.category === 'hadits');
        if (settings.haditsFullscreenEnabled && forThisPrayer.length > 0) {
          const dayIndex = Math.floor(now.getTime() / 86400000);
          const pick = forThisPrayer[dayIndex % forThisPrayer.length];
          setOverlayHadits(pick);
          clearTimeout(overlayTimeoutRef.current);
          overlayTimeoutRef.current = setTimeout(() => setOverlayHadits(null), 45000);
        }
      }

      const iqomahTime = iqomahTimes[key];
      const fireKeyIqomah = `${dateKey}-${key}-iqomah`;
      if (hasJustPassed(now, iqomahTime) && !firedRef.current.has(fireKeyIqomah)) {
        firedRef.current.add(fireKeyIqomah);
        if (settings.silentNoticeEnabled) {
          setShowSilentNotice(true);
          clearTimeout(silentTimeoutRef.current);
          silentTimeoutRef.current = setTimeout(
            () => setShowSilentNotice(false),
            (settings.silentNoticeDurationSec || 90) * 1000
          );
        }

        // Beep 2x saat hitung mundur iqomah selesai (waktu sholat tiba) — audio terpisah dari suara
        // adzan supaya tidak saling memotong kalau jarak adzan-iqomah disetel sangat pendek.
        const beep = iqomahBeepRef.current;
        if (beep) {
          beep.src = settings.iqomahBeepUrl || DEFAULT_ADZAN_BEEP_DATA_URI;
          const playOnce = () => beep.play().catch(() => {});
          const playSecond = () => {
            beep.removeEventListener('ended', playSecond);
            beep.currentTime = 0;
            playOnce();
          };
          beep.addEventListener('ended', playSecond);
          beep.currentTime = 0;
          playOnce();
        }
      }
    }
  }, [
    now,
    timings,
    iqomahTimes,
    dateKey,
    settings.adzanSoundByPrayer,
    settings.adzanDefaultSoundUrl,
    settings.iqomahBeepUrl,
    settings.silentNoticeDurationSec,
    settings.silentNoticeEnabled,
    settings.haditsFullscreenEnabled,
    hadits,
  ]);

  const isThemed = settings.layoutStyle === 'themed';
  const themedToken = isThemed ? (getThemeToken(settings.themeId) ?? getThemeToken('g1')!) : null;

  const bgStyle = themedToken
    ? { background: themedToken.screenBackground ?? themedToken.bg }
    : settings.backgroundType === 'image' && settings.backgroundImages.length > 0
      ? {
          backgroundImage: `url(${settings.backgroundImages[bgIndex % settings.backgroundImages.length]})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : { backgroundColor: settings.backgroundColor };

  if (!now) return <SplashScreen logoUrl={fallbackLogoUrl} mosqueName={mosqueName} />;

  // Bagian 7 PRD: belum dicek sama sekali (baru nyala) -> tetap layar pembuka biasa;
  // sudah dicek dan memang tidak ada token tersimpan -> NotPairedScreen.
  if (deviceToken === undefined) return <SplashScreen logoUrl={fallbackLogoUrl} mosqueName={mosqueName} />;
  if (deviceToken === null) {
    return (
      <NotPairedScreen
        onPaired={(token) => {
          try {
            localStorage.setItem(TV_TOKEN_STORAGE_KEY, token);
          } catch {
            // Private mode/localStorage diblokir — token tetap dipakai untuk sesi ini saja.
          }
          setDeviceToken(token);
        }}
      />
    );
  }

  const hasCoords = !!(mosque && mosque.latitude && mosque.longitude);
  const showSplash = !splashTimedOut && (!mosqueLoaded || !settingsLoaded || (hasCoords && !timings));

  if (showSplash) return <SplashScreen logoUrl={fallbackLogoUrl} mosqueName={mosqueName} />;

  const isPaper = settings.layoutStyle === 'paper';
  const themedScreen: 'utama' | 'iqomah' = nextEvent?.type === 'iqomah' ? 'iqomah' : 'utama';

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden text-white"
      style={bgStyle}
      onClick={handleDoubleTap}
    >
      {!isPaper && !isThemed && <div className="absolute inset-0 bg-black/40" />}
      <audio ref={audioRef} className="hidden" />
      <audio ref={iqomahBeepRef} className="hidden" />

      {isOfflineEstimate && (
        <div className="absolute right-1 top-1 z-50 rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-white/60">
          Mode offline (estimasi)
        </div>
      )}

      <TopBar layoutStyle={settings.layoutStyle} now={now} mosque={mosque} settings={settings} hijri={hijri} />

      {kasText && !isThemed && settings.kasEnabled && (
        <div className="relative z-10 mx-8 mt-2 overflow-hidden rounded-xl bg-black/30 py-2">
          <div
            className="flex w-max whitespace-nowrap text-lg font-medium text-white/90"
            style={{ animation: `marquee ${kasMarqueeDurationSec}s linear infinite` }}
          >
            <span className="pr-24">{kasText}</span>
            <span className="pr-24">{kasText}</span>
          </div>
        </div>
      )}

      <div className="relative z-10 flex flex-1 items-center justify-center overflow-hidden px-8">
        {settings.layoutStyle === 'card' && settings.phbiEnabled && phbi && phbi.daysUntil >= 0 && (
          <div className="absolute left-4 top-4 z-20 rounded-xl bg-pink-600/90 px-[2.25rem] py-[1.125rem] text-center text-[2.25rem] text-white shadow-lg">
            <span className="font-semibold">{phbi.name}</span>
            <span className="ml-2">{phbi.daysUntil === 0 ? 'Hari Ini' : `-${phbi.daysUntil} Hari`}</span>
          </div>
        )}

        {isPaper ? (
          <PaperStage
            mosque={mosque}
            now={now}
            hijri={hijri}
            timings={timings}
            nextEvent={nextEvent}
            countdown={countdown}
            iqomahDelays={iqomahDelays}
            tickerSegments={tickerSegments}
            marqueeDurationSec={marqueeDurationSec}
          />
        ) : isThemed ? (
          <ThemedStage
            themeId={settings.themeId}
            screen={themedScreen}
            mosque={mosque}
            now={now}
            hijri={hijri}
            timings={timings}
            nextEvent={nextEvent}
            countdown={countdown}
            mainProgress={mainProgress}
            iqomahProgress={iqomahProgress}
            hadisText={hadisTickerText}
            hadisLabel={hadisTickerLabel}
            hadisDurationSec={hadisTickerDurationSec}
            infoRows={themedInfoRows}
            currentSlide={currentSlide}
            upcomingSlide={upcomingSlide}
            slideIndex={slideIndex}
            slideCount={visibleSlides.length}
            tickerSegments={themedTickerSegments}
            marqueeDurationSec={themedMarqueeDurationSec}
            stageItemsCount={stageItems.length}
            onAdvance={() => stageAdvanceRef.current()}
            fallbackLogoUrl={fallbackLogoUrl}
          />
        ) : (
          !activeStage &&
          timings &&
          nextEvent &&
          nextEvent.type !== 'iqomah' && (
            <p className="text-[4.5rem] font-semibold" style={{ color: settings.accentColor }}>
              Adzan {PRAYER_LABELS[nextEvent.key]} dalam {countdown}
            </p>
          )
        )}

        {(!isThemed || activeStage?.kind !== 'slide') && (
          <ActiveStageOverlay
            activeStage={activeStage}
            upcomingSlide={upcomingSlide}
            stageItemsCount={stageItems.length}
            pengurus={pengurus}
            kajian={kajian}
            accentColor={settings.accentColor}
            committeeDisplayStyle={settings.committeeDisplayStyle}
            fallbackLogoUrl={fallbackLogoUrl}
            mosqueName={mosqueName}
            onAdvance={() => stageAdvanceRef.current()}
            deviceToken={deviceToken ?? null}
          />
        )}

        {/* Tetap di atas overlay (bukan menggantinya) supaya <video> tidak pernah unmount — unmount/remount
            video saat iqomah pernah bikin video macet di WebView sampai halaman direfresh manual. */}
        {!isPaper && !isThemed && nextEvent?.type === 'iqomah' && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/90">
            <IqomahFrame
              prayerLabel={PRAYER_LABELS[nextEvent.key]}
              countdown={countdown}
              accentColor={settings.accentColor}
              hadits={hadits.find((h) => h.category === 'hadits') ?? null}
            />
          </div>
        )}

        {settings.layoutStyle === 'card' && (
          <BottomBar
            layoutStyle={settings.layoutStyle}
            settings={settings}
            timings={timings}
            iqomahTimes={iqomahTimes}
            nextEvent={nextEvent}
            countdown={countdown}
          />
        )}
      </div>

      {settings.layoutStyle !== 'card' && (
        <BottomBar
          layoutStyle={settings.layoutStyle}
          settings={settings}
          timings={timings}
          iqomahTimes={iqomahTimes}
          nextEvent={nextEvent}
          countdown={countdown}
        />
      )}

      {jumatIni && !isThemed && settings.fridayBannerEnabled && (
        <div className="relative z-10 border-t border-white/10 bg-black/40 px-8 py-3 text-center text-xl">
          <span className="font-semibold" style={{ color: settings.accentColor }}>
            Jumat Ini
          </span>
          {' — '}Khotib: {jumatIni.khotib}
          {jumatIni.muroqi && <> &middot; Muroqi: {jumatIni.muroqi}</>}
          {jumatIni.muadzin && <> &middot; Muadzin: {jumatIni.muadzin}</>}
        </div>
      )}

      {/* Tema "paper" & "themed" render running text-nya sendiri. */}
      {tickerSegments.length > 0 && !isPaper && !isThemed && (
        <div className="relative z-10 overflow-hidden border-t border-white/10 bg-black/50 py-6">
          <div
            className="flex w-max whitespace-nowrap text-4xl font-medium"
            style={{ animation: `marquee ${marqueeDurationSec}s linear infinite` }}
          >
            <span className="pr-24"><TickerLine segments={tickerSegments} /></span>
            <span className="pr-24"><TickerLine segments={tickerSegments} /></span>
          </div>
        </div>
      )}

      {overlayHadits && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/90 p-16 text-center">
          <div>
            <p className="text-5xl leading-relaxed">{overlayHadits.text}</p>
            {overlayHadits.source && <p className="mt-6 text-2xl text-white/60">{overlayHadits.source}</p>}
          </div>
        </div>
      )}

      {showSilentNotice && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black p-16 text-center">
          <p className="text-2xl uppercase tracking-widest text-white/60">Mohon Perhatian</p>
          <p className="text-7xl font-bold" style={{ color: settings.accentColor }}>
            {settings.silentNoticeTitle}
          </p>
          <p className="max-w-2xl text-3xl">{settings.silentNoticeMessage}</p>
        </div>
      )}
    </div>
  );
}
