'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot, collection, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type {
  MosqueConfig,
  DisplaySettings,
  DisplayLayout,
  Announcement,
  Hadits,
  KasEntry,
  PetugasJumat,
  Slide,
  PengurusMasjid,
  JadwalKajian,
} from '@/lib/types';
import { DAYS_OF_WEEK } from '@/lib/types';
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

type StageItem = { kind: 'slide'; slide: Slide } | { kind: 'pengurus' } | { kind: 'kajian' };

const IDR = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

const SLIDE_DISPLAY_SEC = 12;
const PENGURUS_DISPLAY_SEC = 15;
const KAJIAN_DISPLAY_SEC = 15;
const VIDEO_MAX_DISPLAY_SEC = 180;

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
  qrisEnabled: false,
  qrisImageUrl: '',
  qrisLabel: '',
  silentNoticeDurationSec: 90,
  silentNoticeTitle: 'Harap Tenang',
  silentNoticeMessage: 'Sholat akan segera dimulai. Mohon nonaktifkan atau silent HP Anda.',
  kepengurusanEnabled: true,
  kepengurusanDisplayMode: 'slideshow',
  kajianEnabled: true,
  kajianDisplayMode: 'slideshow',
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

function PengurusTable({
  items,
  accentColor,
  compact = false,
}: {
  items: PengurusMasjid[];
  accentColor: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-white/15 shadow-xl ${compact ? 'w-[24rem]' : 'w-full max-w-xl'}`}
    >
      <div
        className={`text-center font-semibold text-black ${compact ? 'py-2 text-xl' : 'py-3 text-2xl'}`}
        style={{ backgroundColor: accentColor }}
      >
        Kepengurusan Masjid
      </div>
      <div className="bg-black/70">
        {items.map((p, i) => (
          <div
            key={p.id}
            className={`flex items-center justify-between ${compact ? 'px-4 py-2 text-base' : 'px-6 py-2.5 text-lg'}`}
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

function KajianTable({
  items,
  accentColor,
  compact = false,
}: {
  items: JadwalKajian[];
  accentColor: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-white/15 shadow-xl ${compact ? 'w-[27rem]' : 'w-full max-w-2xl'}`}
    >
      <div
        className={`text-center font-semibold text-black ${compact ? 'py-2 text-xl' : 'py-3 text-2xl'}`}
        style={{ backgroundColor: accentColor }}
      >
        Jadwal Kajian
      </div>
      <div className="bg-black/70">
        {items.map((k, i) => (
          <div
            key={k.id}
            className={`flex items-center gap-3 ${compact ? 'px-4 py-2 text-base' : 'px-6 py-2.5 text-lg'}`}
            style={{ backgroundColor: i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'transparent' }}
          >
            <span
              className={`shrink-0 font-semibold ${compact ? 'w-[4.5rem]' : 'w-20'}`}
              style={{ color: accentColor }}
            >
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

interface TopBarProps {
  layoutStyle: DisplayLayout;
  now: Date;
  mosque: MosqueConfig | null;
  settings: DisplaySettings;
  hijri: HijriDate | null;
}

function TopBar({ layoutStyle, now, mosque, settings, hijri }: TopBarProps) {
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
              {isNext && <p className="text-[2.2rem] font-medium opacity-80">-{countdown}</p>}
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
              {isNext && <p className="text-xs font-medium opacity-80">-{countdown}</p>}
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

export default function DisplayPage() {
  const now = useNow();
  const [mosque, setMosque] = useState<MosqueConfig | null>(null);
  const [settings, setSettings] = useState<DisplaySettings>(DEFAULT_SETTINGS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [hadits, setHadits] = useState<Hadits[]>([]);
  const [kas, setKas] = useState<KasEntry[]>([]);
  const [petugasJumat, setPetugasJumat] = useState<PetugasJumat[]>([]);
  const [slides, setSlides] = useState<Slide[]>([]);
  const [pengurus, setPengurus] = useState<PengurusMasjid[]>([]);
  const [kajian, setKajian] = useState<JadwalKajian[]>([]);
  const [timings, setTimings] = useState<PrayerTimes | null>(null);
  const [hijri, setHijri] = useState<HijriDate | null>(null);
  const [phbi, setPhbi] = useState<NearestPhbi | null>(null);
  const [bgIndex, setBgIndex] = useState(0);
  const [overlayHadits, setOverlayHadits] = useState<Hadits | null>(null);
  const [activeStage, setActiveStage] = useState<StageItem | null>(null);
  const [showSilentNotice, setShowSilentNotice] = useState(false);

  const firedRef = useRef<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement>(null);
  const overlayTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stageCycleRef = useRef(0);
  const stageAdvanceRef = useRef<() => void>(() => {});
  const silentTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastTapRef = useRef(0);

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

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'mosque', 'config'), (snap) => {
      if (snap.exists()) setMosque(snap.data() as MosqueConfig);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'display'), (snap) => {
      if (snap.exists()) setSettings({ ...DEFAULT_SETTINGS, ...(snap.data() as Partial<DisplaySettings>) });
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'announcements'), orderBy('order', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Announcement);
      setAnnouncements(all.filter((a) => a.active));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'hadits'), orderBy('order', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Hadits);
      setHadits(all.filter((h) => h.active));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'kas'), orderBy('date', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setKas(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as KasEntry));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'petugasJumat'), orderBy('date', 'desc'));
    const unsub = onSnapshot(q, (snap) => {
      setPetugasJumat(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PetugasJumat));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'slides'), orderBy('order', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs.map((d) => {
        const data = d.data() as Partial<Slide> & { imageUrl?: string };
        return {
          id: d.id,
          ...data,
          mediaUrl: data.mediaUrl ?? data.imageUrl ?? '',
          mediaType: data.mediaType ?? 'image',
        } as Slide;
      });
      setSlides(all.filter((s) => s.active));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const q = query(collection(db, 'pengurusMasjid'), orderBy('order', 'asc'));
    const unsub = onSnapshot(q, (snap) => {
      setPengurus(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as PengurusMasjid));
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'jadwalKajian'), (snap) => {
      const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as JadwalKajian);
      const active = all.filter((k) => k.active);
      active.sort((a, b) => DAYS_OF_WEEK.indexOf(a.day) - DAYS_OF_WEEK.indexOf(b.day));
      setKajian(active);
    });
    return unsub;
  }, []);

  const stageItems = useMemo<StageItem[]>(() => {
    const items: StageItem[] = slides.map((slide) => ({ kind: 'slide', slide }));
    if (settings.kepengurusanEnabled && pengurus.length > 0 && settings.kepengurusanDisplayMode !== 'fixed') {
      items.push({ kind: 'pengurus' });
    }
    if (settings.kajianEnabled && kajian.length > 0 && settings.kajianDisplayMode !== 'fixed') {
      items.push({ kind: 'kajian' });
    }
    return items;
  }, [
    slides,
    pengurus,
    kajian,
    settings.kepengurusanEnabled,
    settings.kepengurusanDisplayMode,
    settings.kajianEnabled,
    settings.kajianDisplayMode,
  ]);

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
      const item = stageItems[stageCycleRef.current % stageItems.length];
      stageCycleRef.current += 1;
      setActiveStage(item);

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

  const dateKey = now?.toDateString() ?? '';
  useEffect(() => {
    if (!mosque || !mosque.latitude || !mosque.longitude) return;
    fetchPrayerTimes(mosque.latitude, mosque.longitude, mosque.calcMethod ?? DEFAULT_CALC_METHOD)
      .then(({ timings, hijri }) => {
        setTimings(timings);
        setHijri(hijri);
      })
      .catch(() => {});
  }, [mosque, dateKey]);

  useEffect(() => {
    if (!hijri || !now) return;
    fetchNearestPhbi(hijri, now)
      .then(setPhbi)
      .catch(() => {});
  }, [hijri, dateKey]);

  const tickerItems = useMemo(
    () => [
      ...announcements.map((a) => a.text),
      ...hadits.map((h) => h.text + (h.source ? ` — ${h.source}` : '')),
    ],
    [announcements, hadits]
  );

  const tickerText = tickerItems.join('     •     ');
  const marqueeDurationSec = Math.max(20, tickerText.length * 0.15);

  useEffect(() => {
    if (settings.backgroundType !== 'image' || settings.backgroundImages.length < 2) return;
    const id = setInterval(
      () => setBgIndex((i) => (i + 1) % settings.backgroundImages.length),
      (settings.backgroundSlideshowIntervalSec || 15) * 1000
    );
    return () => clearInterval(id);
  }, [settings.backgroundType, settings.backgroundImages, settings.backgroundSlideshowIntervalSec]);

  const saldo = useMemo(
    () => kas.reduce((sum, e) => sum + (e.type === 'in' ? e.amount : -e.amount), 0),
    [kas]
  );

  const kasText = useMemo(() => {
    if (kas.length === 0) return '';
    const items = kas.map(
      (e) =>
        `${e.type === 'in' ? 'Masuk' : 'Keluar'} ${new Date(e.date).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
        })} - ${e.description}: ${IDR.format(e.amount)}`
    );
    return `Kas Masjid — Total Saldo: ${IDR.format(saldo)}     •     ${items.join('     •     ')}`;
  }, [kas, saldo]);
  const kasMarqueeDurationSec = Math.max(20, kasText.length * 0.15);

  const jumatIni = useMemo(() => {
    if (!now || now.getDay() !== 5) return null;
    return petugasJumat.find((p) => new Date(p.date).toDateString() === now.toDateString()) ?? null;
  }, [now, petugasJumat]);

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
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [nextEvent, now]);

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

        const forThisPrayer = hadits.filter((h) => h.prayer === key);
        if (forThisPrayer.length > 0) {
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
        setShowSilentNotice(true);
        clearTimeout(silentTimeoutRef.current);
        silentTimeoutRef.current = setTimeout(
          () => setShowSilentNotice(false),
          (settings.silentNoticeDurationSec || 90) * 1000
        );
      }
    }
  }, [
    now,
    timings,
    iqomahTimes,
    dateKey,
    settings.adzanSoundByPrayer,
    settings.adzanDefaultSoundUrl,
    settings.silentNoticeDurationSec,
    hadits,
  ]);

  const bgStyle =
    settings.backgroundType === 'image' && settings.backgroundImages.length > 0
      ? {
          backgroundImage: `url(${settings.backgroundImages[bgIndex % settings.backgroundImages.length]})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : { backgroundColor: settings.backgroundColor };

  if (!now) return <div className="h-screen w-screen" style={bgStyle} />;

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden text-white"
      style={bgStyle}
      onClick={handleDoubleTap}
    >
      <div className="absolute inset-0 bg-black/40" />
      <audio ref={audioRef} className="hidden" />

      <TopBar layoutStyle={settings.layoutStyle} now={now} mosque={mosque} settings={settings} hijri={hijri} />

      {kasText && (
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
        <div className="absolute left-4 top-4 z-20 flex flex-col items-start gap-3">
          {settings.layoutStyle === 'card' && phbi && phbi.daysUntil >= 0 && (
            <div className="rounded-xl bg-pink-600/90 px-[2.25rem] py-[1.125rem] text-center text-[2.25rem] text-white shadow-lg">
              <span className="font-semibold">{phbi.name}</span>
              <span className="ml-2">{phbi.daysUntil === 0 ? 'Hari Ini' : `-${phbi.daysUntil} Hari`}</span>
            </div>
          )}

          {settings.kepengurusanEnabled && settings.kepengurusanDisplayMode === 'fixed' && pengurus.length > 0 && (
            <PengurusTable items={pengurus} accentColor={settings.accentColor} compact />
          )}
        </div>

        {nextEvent?.type === 'iqomah' ? (
          <IqomahFrame
            prayerLabel={PRAYER_LABELS[nextEvent.key]}
            countdown={countdown}
            accentColor={settings.accentColor}
            hadits={hadits.find((h) => h.prayer === nextEvent.key) ?? null}
          />
        ) : (
          <>
            {!activeStage && timings && nextEvent && (
              <p className="text-[4.5rem] font-semibold" style={{ color: settings.accentColor }}>
                Adzan {PRAYER_LABELS[nextEvent.key]} dalam {countdown}
              </p>
            )}

            {activeStage?.kind === 'slide' && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black">
                {activeStage.slide.mediaType === 'video' ? (
                  <video
                    key={activeStage.slide.id}
                    src={activeStage.slide.mediaUrl}
                    className="h-full w-full object-cover"
                    autoPlay
                    muted
                    loop={stageItems.length <= 1}
                    playsInline
                    onEnded={stageItems.length > 1 ? () => stageAdvanceRef.current() : undefined}
                    onError={() => stageAdvanceRef.current()}
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeStage.slide.mediaUrl}
                    alt={activeStage.slide.label || 'Slide'}
                    className="h-full w-full object-contain"
                  />
                )}
              </div>
            )}

            {activeStage?.kind === 'pengurus' && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
                <PengurusTable items={pengurus} accentColor={settings.accentColor} />
              </div>
            )}

            {activeStage?.kind === 'kajian' && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-10">
                <KajianTable items={kajian} accentColor={settings.accentColor} />
              </div>
            )}
          </>
        )}

        <div className="absolute right-4 top-4 z-20 flex flex-col items-end gap-3">
          {settings.qrisEnabled && settings.qrisImageUrl && (
            <div className="rounded-lg bg-black/40 p-3 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={settings.qrisImageUrl}
                alt="QRIS Donasi"
                className="h-[15.3rem] w-[15.3rem] rounded-md bg-white object-contain p-1"
              />
              {settings.qrisLabel && (
                <p className="mt-1 max-w-[15.3rem] text-[1.3rem] text-white/80">{settings.qrisLabel}</p>
              )}
            </div>
          )}

          {settings.kajianEnabled && settings.kajianDisplayMode === 'fixed' && kajian.length > 0 && (
            <KajianTable items={kajian} accentColor={settings.accentColor} compact />
          )}
        </div>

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

      {jumatIni && (
        <div className="relative z-10 border-t border-white/10 bg-black/40 px-8 py-3 text-center text-xl">
          <span className="font-semibold" style={{ color: settings.accentColor }}>
            Jumat Ini
          </span>
          {' — '}Khotib: {jumatIni.khotib}
          {jumatIni.muroqi && <> &middot; Muroqi: {jumatIni.muroqi}</>}
          {jumatIni.muadzin && <> &middot; Muadzin: {jumatIni.muadzin}</>}
        </div>
      )}

      {tickerItems.length > 0 && (
        <div className="relative z-10 overflow-hidden border-t border-white/10 bg-black/50 py-6">
          <div
            className="flex w-max whitespace-nowrap text-4xl font-medium"
            style={{ animation: `marquee ${marqueeDurationSec}s linear infinite` }}
          >
            <span className="pr-24">{tickerText}</span>
            <span className="pr-24">{tickerText}</span>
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
