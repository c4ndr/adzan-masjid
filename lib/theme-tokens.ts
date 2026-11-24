export type ThemeCategory = 'gelap' | 'terang' | 'islami';

export interface ThemeToken {
  id: string;
  label: string;
  category: ThemeCategory;
  bg: string;
  surface: string;
  line: string;
  text: string;
  muted: string;
  accent: string;
  accentOnDark: string;
  onAccent: string;
  font: string;
  display: string;
  radius: number;
  /** Hanya tema Islami: latar kisi-kisi di belakang bingkai & plakat. */
  ground?: string;
  /** Hanya i4: pengganti `bg` polos untuk latar layar (elemen lain tetap pakai `bg`). */
  screenBackground?: string;
}

export const ISLAMI_GOLD = {
  gold1: '#F6E08A',
  gold2: '#D4A53C',
  gold3: '#8E6519',
};

export const MEDIA_OVERLAY_BG = 'rgba(10,14,12,0.80)';
export const DOT_INACTIVE = 'rgba(255,255,255,0.35)';

export const THEME_TOKENS: ThemeToken[] = [
  {
    id: 'g1',
    label: 'Gelap · Zamrud Emas',
    category: 'gelap',
    bg: '#0B1613',
    surface: '#12211C',
    line: '#24352E',
    text: '#F3EEE2',
    muted: '#A9B3AC',
    accent: '#D4B26A',
    accentOnDark: '#D4B26A',
    onAccent: '#0B1613',
    font: 'Plus Jakarta Sans',
    display: 'Plus Jakarta Sans',
    radius: 20,
  },
  {
    id: 'g2',
    label: 'Gelap · Malam Biru',
    category: 'gelap',
    bg: '#0A0F1E',
    surface: '#121A2E',
    line: '#26314E',
    text: '#EEF1F8',
    muted: '#A3ADC6',
    accent: '#8FB4FF',
    accentOnDark: '#8FB4FF',
    onAccent: '#0A0F1E',
    font: 'Outfit',
    display: 'Outfit',
    radius: 28,
  },
  {
    id: 'g3',
    label: 'Gelap · Arang Tembaga',
    category: 'gelap',
    bg: '#141210',
    surface: '#1E1B18',
    line: '#36312B',
    text: '#F2ECE4',
    muted: '#B0A89D',
    accent: '#E0915F',
    accentOnDark: '#E0915F',
    onAccent: '#141210',
    font: 'Manrope',
    display: 'Manrope',
    radius: 6,
  },
  {
    id: 't1',
    label: 'Terang · Gading Hijau',
    category: 'terang',
    bg: '#F7F3EA',
    surface: '#FFFFFF',
    line: '#E4DCCB',
    text: '#1E2A24',
    muted: '#56635B',
    accent: '#1F6B4F',
    accentOnDark: '#8FD3B2',
    onAccent: '#FFFFFF',
    font: 'Plus Jakarta Sans',
    display: 'Plus Jakarta Sans',
    radius: 20,
  },
  {
    id: 't2',
    label: 'Terang · Salju Biru',
    category: 'terang',
    bg: '#F2F5FA',
    surface: '#FFFFFF',
    line: '#DCE3EE',
    text: '#14213D',
    muted: '#525E76',
    accent: '#1D4ED8',
    accentOnDark: '#9DB8FF',
    onAccent: '#FFFFFF',
    font: 'Outfit',
    display: 'Outfit',
    radius: 28,
  },
  {
    id: 't3',
    label: 'Terang · Pasir Terakota',
    category: 'terang',
    bg: '#F4EDE4',
    surface: '#FBF7F1',
    line: '#E3D6C6',
    text: '#2B1F17',
    muted: '#66554A',
    accent: '#9C4A29',
    accentOnDark: '#F0A784',
    onAccent: '#FFFFFF',
    font: 'Manrope',
    display: 'Manrope',
    radius: 6,
  },
  {
    id: 'i1',
    label: 'Islami · Mihrab Hijau Emas',
    category: 'islami',
    bg: '#0E2A20',
    surface: '#133528',
    line: '#2C5A47',
    text: '#F5EFDC',
    muted: '#BFC9B9',
    accent: '#D8B65C',
    accentOnDark: '#D8B65C',
    onAccent: '#0E2A20',
    font: 'Plus Jakarta Sans',
    display: 'Marcellus',
    radius: 16,
    ground: '#081A13',
  },
  {
    id: 'i2',
    label: 'Islami · Marun Kaligrafi',
    category: 'islami',
    bg: '#2A0F14',
    surface: '#3A161D',
    line: '#5E2D37',
    text: '#F6EADF',
    muted: '#D2BCB3',
    accent: '#E0B872',
    accentOnDark: '#E0B872',
    onAccent: '#2A0F14',
    font: 'Manrope',
    display: 'Cinzel',
    radius: 12,
    ground: '#1C080C',
  },
  {
    id: 'i3',
    label: 'Islami · Andalusia Pirus',
    category: 'islami',
    bg: '#F3EFE6',
    surface: '#FFFFFF',
    line: '#D9D0BE',
    text: '#18343A',
    muted: '#4F6064',
    accent: '#0B6E72',
    accentOnDark: '#7FD4D6',
    onAccent: '#FFFFFF',
    font: 'Outfit',
    display: 'Marcellus',
    radius: 16,
    ground: '#0B4E52',
  },
  {
    id: 'i4',
    label: 'Islami · Lentera Biru Malam',
    category: 'islami',
    bg: '#0A1433',
    surface: '#101D45',
    line: '#26366E',
    text: '#F4EEDC',
    muted: '#B9C0D6',
    accent: '#E2BE5E',
    accentOnDark: '#E2BE5E',
    onAccent: '#0A1433',
    font: 'Plus Jakarta Sans',
    display: 'Marcellus',
    radius: 16,
    ground: '#060E28',
    screenBackground: 'radial-gradient(ellipse at 50% 45%, #16296A 0%, #0A1433 65%)',
  },
];

export const THEME_CATEGORY_LABELS: Record<ThemeCategory, string> = {
  gelap: 'Gelap',
  terang: 'Terang',
  islami: 'Islami',
};

export function getThemeToken(id: string): ThemeToken | null {
  return THEME_TOKENS.find((t) => t.id === id) ?? null;
}

export function isIslamiTheme(token: ThemeToken): boolean {
  return token.category === 'islami';
}
