'use client';

import { Plus_Jakarta_Sans, Outfit, Manrope, Marcellus, Cinzel, Amiri } from 'next/font/google';
import type { MosqueConfig, Slide, PrayerName, TickerSegment } from '@/lib/types';
import { PRAYER_LABELS, formatHijriDate, type PrayerTimes, type HijriDate } from '@/lib/prayer-times';
import { getThemeToken, isIslamiTheme, MEDIA_OVERLAY_BG, DOT_INACTIVE, type ThemeToken } from '@/lib/theme-tokens';
import { BingkaiMihrab, IslamiBackgroundPattern } from './mihrab';
import { useStageFillScale, useStageCenter } from '@/lib/use-stage-scale';
import { MediaSlide } from './media-slide';
import { TickerLine } from './ticker-line';

const plusJakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'] });
const outfit = Outfit({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'] });
const manrope = Manrope({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'] });
const marcellus = Marcellus({ subsets: ['latin'], weight: ['400'] });
const cinzel = Cinzel({ subsets: ['latin'], weight: ['500', '700'] });
const amiri = Amiri({ subsets: ['latin'], weight: ['400', '700'] });

const FONT_FAMILY: Record<string, string> = {
  'Plus Jakarta Sans': plusJakarta.style.fontFamily,
  Outfit: outfit.style.fontFamily,
  Manrope: manrope.style.fontFamily,
  Marcellus: marcellus.style.fontFamily,
  Cinzel: cinzel.style.fontFamily,
};
const AMIRI_FONT = amiri.style.fontFamily;

const JADWAL_ORDER: { key: keyof PrayerTimes; label: string }[] = [
  { key: 'Imsak', label: 'Imsak' },
  { key: 'Fajr', label: 'Subuh' },
  { key: 'Sunrise', label: 'Terbit' },
  { key: 'Dhuhr', label: 'Dzuhur' },
  { key: 'Asr', label: 'Ashar' },
  { key: 'Maghrib', label: 'Maghrib' },
  { key: 'Isha', label: 'Isya' },
];

function fmt(d: Date) {
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function OctagonStar({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" style={{ flexShrink: 0 }}>
      <rect x={14} y={14} width={36} height={36} fill="none" stroke={color} strokeWidth={2} />
      <rect x={14} y={14} width={36} height={36} fill="none" stroke={color} strokeWidth={2} transform="rotate(45 32 32)" />
      <circle cx={32} cy={32} r={7} fill="none" stroke={color} strokeWidth={2} />
    </svg>
  );
}

function LineStar({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={{ flexShrink: 0 }}>
      <path d="M20 2 L20 38 M2 20 L38 20 M7 7 L33 33 M33 7 L7 33" stroke={color} strokeWidth={2.5} fill="none" strokeLinecap="round" />
      <circle cx={20} cy={20} r={5} fill="none" stroke={color} strokeWidth={2.5} />
    </svg>
  );
}

interface Common {
  token: ThemeToken;
  islami: boolean;
}

function Header({ token, islami, mosque, now, hijri }: Common & { mosque: MosqueConfig | null; now: Date; hijri: HijriDate | null }) {
  const masehi = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <div
      style={{
        position: 'absolute',
        left: 48,
        right: 48,
        top: 40,
        height: 90,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        borderBottom: `1px solid ${token.line}`,
        paddingBottom: 18,
      }}
    >
      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start', minWidth: 0 }}>
        <OctagonStar size={64} color={token.accent} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontFamily: FONT_FAMILY[token.display], fontSize: 38, fontWeight: 700, lineHeight: 1.1 }}>
            {mosque?.name || 'Nama Masjid'}
          </div>
          {mosque?.address && <div style={{ fontSize: 20, color: token.muted, marginTop: 4 }}>{mosque.address}</div>}
        </div>
      </div>

      {islami && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 2,
            transform: 'translateX(-50%)',
            fontFamily: AMIRI_FONT,
            fontSize: 40,
            color: token.accent,
            direction: 'rtl',
            whiteSpace: 'nowrap',
          }}
        >
          بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
        </div>
      )}

      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: 30, fontWeight: 600 }}>{masehi}</div>
        {hijri && <div style={{ fontSize: 22, fontWeight: 600, color: token.accent, marginTop: 4 }}>{formatHijriDate(hijri)}</div>}
      </div>
    </div>
  );
}

function ClockCard({
  token,
  now,
  nextLabel,
  nextTime,
  countdown,
  progress,
}: Common & { now: Date; nextLabel: string; nextTime: string; countdown: string; progress: number }) {
  const hhmm = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  const ss = String(now.getSeconds()).padStart(2, '0');
  return (
    <div
      style={{
        position: 'relative',
        height: 300,
        padding: '26px 32px',
        background: token.surface,
        border: `1px solid ${token.line}`,
        borderRadius: token.radius,
      }}
    >
      <span style={{ position: 'absolute', top: 26, right: 32, fontSize: 22, fontWeight: 700, color: token.accent }}>WIB</span>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
        <span style={{ fontSize: 156, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>{hhmm}</span>
        <span style={{ fontSize: 56, color: token.muted, fontWeight: 600 }}>{ss}</span>
      </div>
      <div style={{ marginTop: 14, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <p style={{ fontSize: 22, color: token.muted }}>
          Menuju <span style={{ fontWeight: 700, color: token.text }}>{nextLabel}</span> · {nextTime}
        </p>
        <p style={{ fontSize: 40, fontWeight: 700, color: token.accent }}>{countdown}</p>
      </div>
      <div style={{ marginTop: 14, height: 8, borderRadius: 8, background: token.line, overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            borderRadius: 8,
            background: token.accent,
            width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`,
          }}
        />
      </div>
    </div>
  );
}

// Jumlah baris berubah-ubah (Kepengurusan/Kajian/PHBI toggle admin, Petugas Jumat cuma muncul
// dalam jendela Kamis-Jumat) — tinggi kartu TETAP 208 (spek awal, supaya tidak geser kartu jam
// & ayat di atas/bawahnya), jadi makin sedikit barisnya makin besar fontnya biar tidak keliatan
// kosong, dan makin banyak barisnya makin kecil biar tidak bertumpuk/terpotong.
const INFO_ROW_SIZES: Record<number, { markerHeight: number; labelSize: number; labelWidth: number; valueSize: number; noteSize: number; gap: number }> = {
  1: { markerHeight: 60, labelSize: 22, labelWidth: 280, valueSize: 38, noteSize: 28, gap: 0 },
  2: { markerHeight: 48, labelSize: 19, labelWidth: 250, valueSize: 30, noteSize: 24, gap: 10 },
  3: { markerHeight: 40, labelSize: 16, labelWidth: 230, valueSize: 24, noteSize: 20, gap: 8 },
};
const INFO_ROW_SIZES_DENSE = { markerHeight: 30, labelSize: 14, labelWidth: 230, valueSize: 20, noteSize: 16, gap: 4 }; // 4+ baris

function InfoCard({ token, rows }: Common & { rows: { label: string; value: string; note?: string }[] }) {
  const { markerHeight, labelSize, labelWidth, valueSize, noteSize, gap } =
    INFO_ROW_SIZES[rows.length] ?? INFO_ROW_SIZES_DENSE;
  return (
    <div
      style={{
        height: 208,
        padding: '20px 28px',
        background: token.surface,
        border: `1px solid ${token.line}`,
        borderRadius: token.radius,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {rows.map((row, i) => (
        <div
          key={row.label}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 18,
            borderBottom: i < rows.length - 1 ? `1px solid ${token.line}` : 'none',
            paddingBottom: i < rows.length - 1 ? gap : 0,
          }}
        >
          <span style={{ width: 6, height: markerHeight, background: i === 0 ? token.accent : token.line, flexShrink: 0 }} />
          <span
            style={{
              width: labelWidth,
              fontSize: labelSize,
              color: token.muted,
              textTransform: 'uppercase',
              letterSpacing: 1.5,
              flexShrink: 0,
            }}
          >
            {row.label}
          </span>
          <span
            style={{
              fontSize: valueSize,
              fontWeight: 600,
              flex: 1,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {row.value}
          </span>
          {row.note && <span style={{ fontSize: noteSize, color: token.muted, flexShrink: 0 }}>{row.note}</span>}
        </div>
      ))}
    </div>
  );
}

function AyatCard({ token, text, label, durationSec }: Common & { text: string; label: string; durationSec: number }) {
  // Dibuat running text font besar (bukan kutipan statis kecil) — ini konten penting yang harus
  // tetap terbaca walau TV dipasang tinggi/jauh dari jamaah. Label ikut kategori konten yang
  // sedang digilir (Hadits/Doa/Niat/Pengumuman) — lihat hadisLabel di app/display/page.tsx.
  return (
    <div
      style={{
        height: 116,
        background: token.surface,
        border: `1px solid ${token.line}`,
        borderRadius: token.radius,
        display: 'flex',
        alignItems: 'stretch',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          background: token.accent,
          color: token.onAccent,
          fontSize: 20,
          fontWeight: 800,
          letterSpacing: 1.5,
          textTransform: 'uppercase',
          padding: '0 28px',
        }}
      >
        {label}
      </div>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
        {text && (
          <div
            style={{
              display: 'flex',
              width: 'max-content',
              whiteSpace: 'nowrap',
              fontSize: 34,
              fontWeight: 600,
              animation: `marquee ${durationSec}s linear infinite`,
            }}
          >
            <span style={{ paddingRight: 100 }}>{text}</span>
            <span style={{ paddingRight: 100 }}>{text}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function MediaBox({
  token,
  islami,
  slide,
  upcomingSlide,
  dotCount,
  activeDot,
  stageItemsCount,
  onAdvance,
  fallbackLogoUrl,
  mosqueName,
}: Common & {
  slide: Slide | null;
  upcomingSlide: Slide | null;
  dotCount: number;
  activeDot: number;
  stageItemsCount: number;
  onAdvance: () => void;
  fallbackLogoUrl: string | null;
  mosqueName: string;
}) {
  const w = 1166;
  const h = 656;
  return (
    <div
      style={{
        position: 'relative',
        width: w,
        height: h,
        background: token.surface,
        border: islami ? 'none' : `1px solid ${token.line}`,
        borderRadius: islami ? 0 : token.radius + 4,
        overflow: 'hidden',
      }}
    >
      {/* Video/gambar SELALU dibatasi di dalam kotak media ini (tidak pernah full-screen) —
          rotasi antar-slide tetap jalan lewat onAdvance, sama seperti tema lain. */}
      <MediaSlide
        slide={slide}
        upcomingSlide={upcomingSlide}
        stageItemsCount={stageItemsCount}
        onAdvance={onAdvance}
        fallbackLogoUrl={fallbackLogoUrl}
        mosqueName={mosqueName}
      />

      {slide?.label && (
        <div
          style={{
            position: 'absolute',
            left: islami ? 30 : 0,
            right: islami ? 30 : 0,
            bottom: islami ? 26 : 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '26px 36px',
            background: MEDIA_OVERLAY_BG,
          }}
        >
          <div>
            <p style={{ fontSize: 16, fontWeight: 700, textTransform: 'uppercase', color: token.accentOnDark }}>PENGUMUMAN</p>
            <p style={{ fontSize: 28, fontWeight: 600, color: '#FFFFFF' }}>{slide.label}</p>
          </div>
          {dotCount > 1 && (
            <div style={{ display: 'flex', gap: 6 }}>
              {Array.from({ length: dotCount }).map((_, i) => (
                <span
                  key={i}
                  style={{
                    width: i === activeDot ? 34 : 10,
                    height: 10,
                    borderRadius: 10,
                    background: i === activeDot ? token.accentOnDark : DOT_INACTIVE,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {islami && (
        <BingkaiMihrab
          w={w}
          h={h}
          tepi={30}
          bawah={26}
          pangkal={250}
          puncak={70}
          lekuk={4}
          pakaiLentera={false}
          ground={token.ground ?? token.bg}
          style={{ position: 'absolute', inset: 0 }}
        />
      )}
    </div>
  );
}

function PrayerGrid({
  token,
  islami,
  timings,
  nextKey,
  size,
}: Common & { timings: PrayerTimes; nextKey: PrayerName | null; size: 'large' | 'small' }) {
  const isLarge = size === 'large';
  const cardRadius = isLarge ? (islami ? undefined : token.radius) : Math.min(token.radius, 14);
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
        gap: isLarge ? 16 : 10,
        height: isLarge ? 126 : undefined,
      }}
    >
      {JADWAL_ORDER.map(({ key, label }) => {
        const isNext = nextKey === key;
        const domeRadius = isLarge && islami ? '64px 64px 14px 14px / 36px 36px 14px 14px' : cardRadius;
        return (
          <div
            key={key}
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              borderRadius: domeRadius,
              background: isNext ? token.accent : token.surface,
              border: `1px solid ${isNext ? token.accent : token.line}`,
              padding: isLarge ? '8px 0' : '8px 0',
              textAlign: 'center',
              position: 'relative',
            }}
          >
            {isLarge && isNext && (
              <span
                style={{
                  position: 'absolute',
                  top: -14,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: token.bg,
                  border: `1px solid ${token.accent}`,
                  color: token.accent,
                  fontSize: 14,
                  fontWeight: 700,
                  borderRadius: 20,
                  padding: '2px 12px',
                  whiteSpace: 'nowrap',
                }}
              >
                BERIKUTNYA
              </span>
            )}
            <p
              style={{
                margin: 0,
                fontSize: isLarge ? 20 : 16,
                fontWeight: 600,
                textTransform: 'uppercase',
                color: isNext ? token.onAccent : token.muted,
                marginBottom: 4,
              }}
            >
              {label}
            </p>
            <p style={{ margin: 0, fontSize: isLarge ? 54 : 34, fontWeight: 800, color: isNext ? token.onAccent : token.text }}>
              {timings[key]}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function Ticker({ token, segments, durationSec }: Common & { segments: TickerSegment[]; durationSec: number }) {
  if (segments.length === 0) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: 48,
        right: 48,
        bottom: 0,
        height: 110,
        background: token.surface,
        borderTop: `1px solid ${token.line}`,
        display: 'flex',
        alignItems: 'center',
        overflow: 'hidden',
        borderRadius: `${token.radius}px ${token.radius}px 0 0`,
      }}
    >
      <div
        style={{
          flexShrink: 0,
          background: token.accent,
          color: token.onAccent,
          fontSize: 35,
          fontWeight: 800,
          padding: '10px 32px',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
        }}
      >
        INFO
      </div>
      <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
        <div
          style={{
            display: 'flex',
            width: 'max-content',
            whiteSpace: 'nowrap',
            fontSize: 42,
            animation: `marquee ${durationSec}s linear infinite`,
          }}
        >
          <span style={{ paddingRight: 80 }}><TickerLine segments={segments} /></span>
          <span style={{ paddingRight: 80 }}><TickerLine segments={segments} /></span>
        </div>
      </div>
    </div>
  );
}

interface UtamaScreenProps extends Common {
  mosque: MosqueConfig | null;
  now: Date;
  hijri: HijriDate | null;
  timings: PrayerTimes | null;
  nextKey: PrayerName | null;
  nextLabel: string;
  nextTimeStr: string;
  countdown: string;
  mainProgress: number;
  infoRows: { label: string; value: string; note?: string }[];
  hadisText: string;
  hadisLabel: string;
  hadisDurationSec: number;
  currentSlide: Slide | null;
  upcomingSlide: Slide | null;
  slideIndex: number;
  slideCount: number;
  stageItemsCount: number;
  onAdvance: () => void;
  fallbackLogoUrl: string | null;
  tickerSegments: TickerSegment[];
  marqueeDurationSec: number;
}

function UtamaScreen(props: UtamaScreenProps) {
  const {
    token,
    islami,
    mosque,
    now,
    hijri,
    timings,
    nextKey,
    nextLabel,
    nextTimeStr,
    countdown,
    mainProgress,
    infoRows,
    hadisText,
    hadisLabel,
    hadisDurationSec,
    currentSlide,
    upcomingSlide,
    slideIndex,
    slideCount,
    stageItemsCount,
    onAdvance,
    fallbackLogoUrl,
    tickerSegments,
    marqueeDurationSec,
  } = props;
  return (
    <>
      <Header token={token} islami={islami} mosque={mosque} now={now} hijri={hijri} />

      <div style={{ position: 'absolute', left: 48, right: 48, top: 158, height: 656, display: 'flex', gap: 40 }}>
        <div style={{ width: 618, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <ClockCard token={token} islami={islami} now={now} nextLabel={nextLabel} nextTime={nextTimeStr} countdown={countdown} progress={mainProgress} />
          <InfoCard token={token} islami={islami} rows={infoRows} />
          <AyatCard token={token} islami={islami} text={hadisText} label={hadisLabel} durationSec={hadisDurationSec} />
        </div>
        <MediaBox
          token={token}
          islami={islami}
          slide={currentSlide}
          upcomingSlide={upcomingSlide}
          dotCount={slideCount}
          activeDot={slideIndex}
          stageItemsCount={stageItemsCount}
          onAdvance={onAdvance}
          fallbackLogoUrl={fallbackLogoUrl}
          mosqueName={mosque?.name || ''}
        />
      </div>

      {timings && (
        <div style={{ position: 'absolute', left: 48, right: 48, top: 830, height: 126 }}>
          <PrayerGrid token={token} islami={islami} timings={timings} nextKey={nextKey} size="large" />
        </div>
      )}

      <Ticker token={token} islami={islami} segments={tickerSegments} durationSec={marqueeDurationSec} />
    </>
  );
}

interface IqomahScreenProps extends Common {
  mosque: MosqueConfig | null;
  now: Date;
  hijri: HijriDate | null;
  nextLabel: string;
  countdown: string;
  iqomahProgress: number;
  adzanTimeStr: string;
  iqomahTimeStr: string;
}

function IqomahScreen({ token, islami, mosque, now, hijri, nextLabel, countdown, iqomahProgress, adzanTimeStr, iqomahTimeStr }: IqomahScreenProps) {
  const masehi = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const hhmm = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

  const reminders = ['Luruskan dan rapatkan shaf', 'Matikan atau senyapkan ponsel'];

  if (islami) {
    return (
      <>
        <BingkaiMihrab
          w={1920}
          h={1080}
          tepi={90}
          bawah={40}
          pangkal={430}
          puncak={160}
          lekuk={5}
          pakaiLentera
          ground={token.ground ?? token.bg}
          style={{ position: 'absolute', inset: 0 }}
        />
        <div
          style={{
            position: 'absolute',
            top: 22,
            left: '50%',
            transform: 'translateX(-50%)',
            background: token.ground ?? token.bg,
            border: `2px solid ${token.accent}`,
            borderRadius: 40,
            padding: '14px 48px',
            fontFamily: FONT_FAMILY[token.display],
            fontSize: 30,
            color: '#F6E9C2',
            whiteSpace: 'nowrap',
          }}
        >
          {mosque?.name || 'Nama Masjid'}
        </div>

        {/* Satu kolom flex dari bawah pita nama sampai tepi bawah -- `justifyContent: space-between`
            menjamin pengingat shaf/HP tidak pernah numpuk dengan jam hitung mundur di atasnya,
            berapa pun tinggi kontennya (beda dari absolute top/bottom terpisah sebelumnya). */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 190,
            bottom: 40,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
            <p style={{ fontSize: 24, color: token.muted }}>
              <span style={{ fontWeight: 700, color: token.text }}>{hhmm}</span> · {masehi}
              {hijri ? ` · ${formatHijriDate(hijri)}` : ''}
            </p>
            <p style={{ fontFamily: AMIRI_FONT, fontSize: 44, color: token.accent, direction: 'rtl' }}>إِقَامَةُ الصَّلَاةِ</p>
            <p style={{ fontFamily: FONT_FAMILY[token.display], fontSize: 36, letterSpacing: 10, color: token.accent, textTransform: 'uppercase' }}>
              IQAMAH {nextLabel}
            </p>
            <p style={{ width: '100%', textAlign: 'center', fontSize: 260, fontWeight: 800, letterSpacing: -8, lineHeight: 1 }}>{countdown}</p>
            <div style={{ width: 820, height: 10, borderRadius: 10, background: token.line, overflow: 'hidden' }}>
              <div style={{ height: '100%', background: token.accent, width: `${Math.round(Math.max(0, Math.min(1, iqomahProgress)) * 100)}%` }} />
            </div>
            <p style={{ fontSize: 22, color: token.muted }}>
              Adzan {adzanTimeStr} · Iqamah {iqomahTimeStr}
            </p>
          </div>

          <div
            style={{
              textAlign: 'center',
              fontSize: 34,
              fontWeight: 600,
              color: token.text,
            }}
          >
            {reminders.join(`  ◆  `)}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: 48,
          right: 48,
          top: 40,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          borderBottom: `1px solid ${token.line}`,
          paddingBottom: 18,
        }}
      >
        <p style={{ fontFamily: FONT_FAMILY[token.display], fontSize: 30, fontWeight: 700 }}>{mosque?.name || 'Nama Masjid'}</p>
        <div style={{ textAlign: 'right' }}>
          <p style={{ fontSize: 22, color: token.muted }}>
            {masehi}
            {hijri ? ` · ${formatHijriDate(hijri)}` : ''}
          </p>
          <p style={{ fontSize: 44, fontWeight: 800, marginTop: 4 }}>{hhmm}</p>
        </div>
      </div>

      {/* Satu kolom flex dari bawah header sampai tepi bawah -- `justifyContent: space-between`
          menjamin kartu pengingat shaf/HP tidak pernah numpuk dengan jam hitung mundur di atasnya,
          berapa pun tinggi kontennya (beda dari absolute top/bottom terpisah sebelumnya). */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 150,
          bottom: 40,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28 }}>
          <LineStar size={72} color={token.accent} />
          <p style={{ fontFamily: FONT_FAMILY[token.display], fontSize: 34, letterSpacing: 10, color: token.accent, textTransform: 'uppercase' }}>
            IQAMAH {nextLabel}
          </p>
          <p style={{ width: '100%', textAlign: 'center', fontSize: 300, fontWeight: 800, letterSpacing: -8, lineHeight: 1 }}>{countdown}</p>
          <div style={{ width: 900, height: 10, borderRadius: 10, background: token.line, overflow: 'hidden' }}>
            <div style={{ height: '100%', background: token.accent, width: `${Math.round(Math.max(0, Math.min(1, iqomahProgress)) * 100)}%` }} />
          </div>
          <p style={{ fontSize: 22, color: token.muted }}>
            Adzan {adzanTimeStr} · Iqamah {iqomahTimeStr}
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20, width: '100%', padding: '0 48px' }}>
          {reminders.map((r) => (
            <div
              key={r}
              style={{
                background: token.surface,
                border: `1px solid ${token.line}`,
                borderRadius: token.radius,
                padding: '24px 28px',
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                fontSize: 34,
                fontWeight: 600,
              }}
            >
              <LineStar size={48} color={token.accent} />
              {r}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}


export interface ThemedStageProps {
  themeId: string;
  screen: 'utama' | 'iqomah';
  mosque: MosqueConfig | null;
  now: Date;
  hijri: HijriDate | null;
  timings: PrayerTimes | null;
  nextEvent: { type: 'adzan' | 'iqomah'; key: PrayerName; time: Date } | null;
  countdown: string;
  mainProgress: number;
  iqomahProgress: number;
  hadisText: string;
  hadisLabel: string;
  hadisDurationSec: number;
  infoRows: { label: string; value: string; note?: string }[];
  currentSlide: Slide | null;
  upcomingSlide: Slide | null;
  slideIndex: number;
  slideCount: number;
  tickerSegments: TickerSegment[];
  marqueeDurationSec: number;
  stageItemsCount: number;
  onAdvance: () => void;
  fallbackLogoUrl: string | null;
}

export function ThemedStage(props: ThemedStageProps) {
  const token = getThemeToken(props.themeId) ?? getThemeToken('g1')!;
  const islami = isIslamiTheme(token);
  const scale = useStageFillScale();
  const center = useStageCenter();

  const nextLabel = props.nextEvent ? PRAYER_LABELS[props.nextEvent.key] : '';
  const nextTimeStr = props.nextEvent ? fmt(props.nextEvent.time) : '';
  const adzanTimeStr = props.nextEvent && props.timings ? props.timings[props.nextEvent.key] : '';
  const iqomahTimeStr = props.nextEvent ? fmt(props.nextEvent.time) : '';

  return (
    // Struktur persis seperti semula (position:'fixed' + translate(-50%,-50%) + transformOrigin
    // center) -- itu TERBUKTI aman di WebView TV ini (layer anak seperti PrayerGrid/Ticker ikut
    // dikomposit GPU dengan benar). Satu-satunya yang diganti: left/top dari string '50%' (CSS)
    // jadi piksel literal dari useStageCenter() (JS, baca clientWidth/Height yang sudah akurat) --
    // karena di WebView ini left:'50%'/top:'50%' sendiri yang dihitung dari ukuran viewport SALAH
    // (bukan prosesnya position:fixed+translate yang bermasalah, cuma inputnya).
    <div
      className="overflow-hidden"
      style={{
        position: 'fixed',
        left: center.x,
        top: center.y,
        width: 1920,
        height: 1080,
        overflow: 'hidden',
        background: token.screenBackground ?? token.bg,
        color: token.text,
        fontFamily: FONT_FAMILY[token.font],
        transform: `translate(-50%, -50%) scale(${scale.x}, ${scale.y})`,
        transformOrigin: 'center center',
      }}>
        {islami && <IslamiBackgroundPattern accent={token.accent} />}

      {props.screen === 'utama' && (
        <UtamaScreen
          token={token}
          islami={islami}
          mosque={props.mosque}
          now={props.now}
          hijri={props.hijri}
          timings={props.timings}
          nextKey={props.nextEvent?.type === 'adzan' ? props.nextEvent.key : null}
          nextLabel={nextLabel}
          nextTimeStr={nextTimeStr}
          countdown={props.countdown}
          mainProgress={props.mainProgress}
          infoRows={props.infoRows}
          hadisText={props.hadisText}
          hadisLabel={props.hadisLabel}
          hadisDurationSec={props.hadisDurationSec}
          currentSlide={props.currentSlide}
          upcomingSlide={props.upcomingSlide}
          slideIndex={props.slideIndex}
          slideCount={props.slideCount}
          stageItemsCount={props.stageItemsCount}
          onAdvance={props.onAdvance}
          fallbackLogoUrl={props.fallbackLogoUrl}
          tickerSegments={props.tickerSegments}
          marqueeDurationSec={props.marqueeDurationSec}
        />
      )}

      {props.screen === 'iqomah' && (
        <IqomahScreen
          token={token}
          islami={islami}
          mosque={props.mosque}
          now={props.now}
          hijri={props.hijri}
          nextLabel={nextLabel}
          countdown={props.countdown}
          iqomahProgress={props.iqomahProgress}
          adzanTimeStr={adzanTimeStr}
          iqomahTimeStr={iqomahTimeStr}
        />
      )}
    </div>
  );
}
