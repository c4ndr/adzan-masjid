'use client';

import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, collection, query, orderBy } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { MosqueConfig, DisplaySettings, Announcement } from '@/lib/types';
import {
  fetchPrayerTimes,
  timeStringToDate,
  PRAYER_LABELS,
  DEFAULT_IQOMAH_DELAYS,
  type PrayerTimes,
} from '@/lib/prayer-times';
import { DEFAULT_CALC_METHOD } from '@/lib/calc-methods';

type PrayerKey = keyof typeof PRAYER_LABELS;
const PRAYER_ORDER: PrayerKey[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

const DEFAULT_SETTINGS: DisplaySettings = {
  backgroundType: 'color',
  backgroundColor: '#0f172a',
  backgroundImageUrl: '',
  clockStyle: 'digital',
  accentColor: '#22c55e',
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

export default function DisplayPage() {
  const now = useNow();
  const [mosque, setMosque] = useState<MosqueConfig | null>(null);
  const [settings, setSettings] = useState<DisplaySettings>(DEFAULT_SETTINGS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [timings, setTimings] = useState<PrayerTimes | null>(null);
  const [tickerIndex, setTickerIndex] = useState(0);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'mosque', 'config'), (snap) => {
      if (snap.exists()) setMosque(snap.data() as MosqueConfig);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'settings', 'display'), (snap) => {
      if (snap.exists()) setSettings(snap.data() as DisplaySettings);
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

  const dateKey = now?.toDateString() ?? '';
  useEffect(() => {
    if (!mosque || !mosque.latitude || !mosque.longitude) return;
    fetchPrayerTimes(mosque.latitude, mosque.longitude, mosque.calcMethod ?? DEFAULT_CALC_METHOD)
      .then(setTimings)
      .catch(() => {});
  }, [mosque, dateKey]);

  useEffect(() => {
    if (announcements.length < 2) return;
    const id = setInterval(() => setTickerIndex((i) => (i + 1) % announcements.length), 8000);
    return () => clearInterval(id);
  }, [announcements.length]);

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

  const bgStyle =
    settings.backgroundType === 'image' && settings.backgroundImageUrl
      ? { backgroundImage: `url(${settings.backgroundImageUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : { backgroundColor: settings.backgroundColor };

  if (!now) return <div className="h-screen w-screen" style={bgStyle} />;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden text-white" style={bgStyle}>
      <div className="absolute inset-0 bg-black/40" />

      <div className="relative z-10 grid grid-cols-3 items-center px-8 pt-8">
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

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-6 px-8">
        {timings && nextEvent && (
          <p className="text-2xl" style={{ color: settings.accentColor }}>
            {nextEvent.type === 'adzan' ? 'Adzan' : 'Iqomah'} {PRAYER_LABELS[nextEvent.key]} dalam {countdown}
          </p>
        )}

        {timings && iqomahTimes && (
          <div className="mt-4 grid grid-cols-5 gap-4">
            {PRAYER_ORDER.map((key) => (
              <div
                key={key}
                className="rounded-xl px-6 py-3 text-center"
                style={{
                  backgroundColor: nextEvent?.key === key ? settings.accentColor : 'rgba(255,255,255,0.1)',
                }}
              >
                <p className="text-sm uppercase tracking-wide text-white/70">{PRAYER_LABELS[key]}</p>
                <p className="text-[1.95rem] font-semibold">{timings[key]}</p>
                <p className="text-xs text-white/60">
                  Iqomah {iqomahTimes[key].toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {announcements.length > 0 && (
        <div className="relative z-10 border-t border-white/10 bg-black/50 px-8 py-4 text-center text-xl">
          {announcements[tickerIndex % announcements.length]?.text}
        </div>
      )}
    </div>
  );
}
