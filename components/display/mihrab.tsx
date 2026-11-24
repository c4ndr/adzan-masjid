'use client';

import { useId, useMemo } from 'react';
import { ISLAMI_GOLD } from '@/lib/theme-tokens';

interface MihrabGeometryParams {
  w: number;
  h: number;
  tepi: number;
  bawah: number;
  pangkal: number;
  puncak: number;
  lekuk: number;
}

function mihrabPaths({ w: W, h: H, tepi: m, bawah: mb, pangkal: ys, puncak: ya, lekuk: N }: MihrabGeometryParams) {
  const pk = Math.round((ys - ya) * 0.15);
  const cx = W / 2;
  const rx = cx - m;
  const ry = ys - ya;
  const f = (v: number) => Math.round(v * 10) / 10;
  const pt = (k: number): [number, number] => {
    const th = ((Math.PI / 2) * k) / N;
    return [cx - rx * Math.cos(th), ys - ry * Math.sin(th)];
  };
  const L: [number, number][] = [];
  for (let k = 0; k <= N - 1; k++) L.push(pt(k));
  const arc = (a: [number, number], b: [number, number]) => {
    const c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const r = f(c * 0.62);
    return ` A${r} ${r} 0 0 1 ${f(b[0])} ${f(b[1])}`;
  };
  const yBot = H - mb;
  let d = `M${f(m)} ${f(yBot)} L${f(m)} ${f(ys)}`;
  for (let k = 0; k < N - 1; k++) d += arc(L[k], L[k + 1]);
  const last = L[N - 1];
  const apex: [number, number] = [cx, ya - pk];
  d += ` C${f(last[0])} ${f(last[1] - (last[1] - ya) * 0.9)} ${f(cx - 26)} ${f(ya + 8)} ${f(apex[0])} ${f(apex[1])}`;
  const mir = (q: [number, number]): [number, number] => [W - q[0], q[1]];
  const ml = mir(last);
  d += ` C${f(cx + 26)} ${f(ya + 8)} ${f(ml[0])} ${f(ml[1] - (ml[1] - ya) * 0.9)} ${f(ml[0])} ${f(ml[1])}`;
  for (let k = N - 1; k > 0; k--) d += arc(mir(L[k]), mir(L[k - 1]));
  d += ` L${f(W - m)} ${f(yBot)} Z`;
  return { dOpen: d, dFrame: `M0 0H${W}V${H}H0Z ${d}` };
}

function lenteraPositions({ w: W, h: H, tepi: m, pangkal: ys, puncak: ya }: Omit<MihrabGeometryParams, 'bawah' | 'lekuk'>) {
  const cx = W / 2;
  const rx = cx - m;
  const ry = ys - ya;
  const s = Math.max(0.6, Math.min(1, H / 1080));
  return [0.2, 0.8].map((fr) => {
    const x = m + 2 * rx * fr;
    const ct = Math.min(1, Math.abs(cx - x) / rx);
    const y = ys - ry * Math.sqrt(1 - ct * ct) - 8;
    return { x, y, scale: s };
  });
}

function Lentera({ x, y, scale, gradientId }: { x: number; y: number; scale: number; gradientId: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <circle cx={0} cy={190} r={95} fill={`url(#${gradientId})`} className="jm-lantern-glow" />
      <path d="M0 0V120" stroke={ISLAMI_GOLD.gold2} strokeWidth={2.5} fill="none" />
      <circle cx={0} cy={126} r={6} stroke={ISLAMI_GOLD.gold2} strokeWidth={2.5} fill="none" />
      <path d="M-12 132H12L22 150H-22Z" fill={ISLAMI_GOLD.gold2} />
      <path
        d="M-22 150H22L27 200L16 230H-16L-27 200Z"
        fill="#FFE29A"
        fillOpacity={0.9}
        stroke={ISLAMI_GOLD.gold2}
        strokeWidth={3.5}
      />
      <path d="M-9 154V226M0 152V228M9 154V226M-25 200H25" stroke={ISLAMI_GOLD.gold3} strokeWidth={1.6} strokeOpacity={0.7} fill="none" />
      <path d="M-16 230H16L0 254Z" fill={ISLAMI_GOLD.gold2} />
      <circle cx={0} cy={258} r={4} fill={ISLAMI_GOLD.gold2} />
    </g>
  );
}

export interface BingkaiMihrabProps {
  w: number;
  h: number;
  tepi: number;
  bawah: number;
  pangkal: number;
  puncak: number;
  lekuk: number;
  pakaiLentera: boolean;
  ground: string;
  className?: string;
  style?: React.CSSProperties;
}

export function BingkaiMihrab({ w, h, tepi, bawah, pangkal, puncak, lekuk, pakaiLentera, ground, className, style }: BingkaiMihrabProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gradId = `jm-gold-${uid}`;
  const glowId = `jm-glow-${uid}`;
  const patternId = `jm-lattice-${uid}`;

  const { dOpen, dFrame } = useMemo(
    () => mihrabPaths({ w, h, tepi, bawah, pangkal, puncak, lekuk }),
    [w, h, tepi, bawah, pangkal, puncak, lekuk]
  );
  const lanterns = useMemo(
    () => (pakaiLentera ? lenteraPositions({ w, h, tepi, pangkal, puncak }) : []),
    [w, h, tepi, pangkal, puncak, pakaiLentera]
  );

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      className={className}
      style={{ pointerEvents: 'none', ...style }}
    >
      <defs>
        <linearGradient id={gradId} gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={w} y2={h}>
          <stop offset={0} stopColor={ISLAMI_GOLD.gold1} />
          <stop offset={0.3} stopColor={ISLAMI_GOLD.gold2} />
          <stop offset={0.5} stopColor={ISLAMI_GOLD.gold1} />
          <stop offset={0.72} stopColor={ISLAMI_GOLD.gold3} />
          <stop offset={1} stopColor={ISLAMI_GOLD.gold2} />
        </linearGradient>
        <radialGradient id={glowId}>
          <stop offset={0} stopColor="#FFD873" stopOpacity={0.45} />
          <stop offset={1} stopColor="#FFD873" stopOpacity={0} />
        </radialGradient>
        <pattern id={patternId} width={56} height={56} patternUnits="userSpaceOnUse">
          <rect width={56} height={56} fill={ground} />
          <g fill="none" stroke={ISLAMI_GOLD.gold2} strokeWidth={2.4} strokeLinejoin="round">
            <rect x={17} y={17} width={22} height={22} />
            <rect x={17} y={17} width={22} height={22} transform="rotate(45 28 28)" />
            <path d="M0 28H12.5M43.5 28H56M28 0V12.5M28 43.5V56" />
            <path d="M0 0L13 13M56 0L43 13M0 56L13 43M56 56L43 43" />
          </g>
          <circle cx={28} cy={28} r={3.5} fill={ISLAMI_GOLD.gold2} />
        </pattern>
      </defs>

      <path d={dFrame} fillRule="evenodd" fill={`url(#${patternId})`} />

      {lanterns.map((l, i) => (
        <Lentera key={i} x={l.x} y={l.y} scale={l.scale} gradientId={glowId} />
      ))}

      <rect x={5} y={5} width={w - 10} height={h - 10} fill="none" stroke={`url(#${gradId})`} strokeWidth={10} />
      <rect x={15} y={15} width={w - 30} height={h - 30} fill="none" stroke={ISLAMI_GOLD.gold2} strokeWidth={2} />

      <path d={dOpen} fill="none" stroke={`url(#${gradId})`} strokeWidth={18} strokeLinejoin="round" />
      <path d={dOpen} fill="none" stroke={ground} strokeWidth={7} strokeLinejoin="round" />
      <path d={dOpen} fill="none" stroke={ISLAMI_GOLD.gold1} strokeWidth={2.5} strokeLinejoin="round" />
    </svg>
  );
}

export function IslamiBackgroundPattern({ accent, className }: { accent: string; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const patternId = `jm-bgpat-${uid}`;
  return (
    <svg className={className} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} width="100%" height="100%">
      <defs>
        <pattern id={patternId} width={96} height={96} patternUnits="userSpaceOnUse">
          <g fill="none" stroke={accent} strokeOpacity={0.09} strokeWidth={1}>
            <rect x={28} y={28} width={40} height={40} />
            <rect x={28} y={28} width={40} height={40} transform="rotate(45 48 48)" />
            <circle cx={48} cy={48} r={8} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}
