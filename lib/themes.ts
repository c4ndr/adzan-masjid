import type { DisplayLayout } from './types';

export interface Theme {
  id: string;
  label: string;
  backgroundColor: string;
  accentColor: string;
  layout: DisplayLayout;
}

// Dikosongkan sengaja — dibangun ulang pelan-pelan, satu tema per layout, setelah tiap layout diverifikasi benar di layar.
export const THEMES: Theme[] = [];

export const CUSTOM_THEME_ID = 'custom';
export const DEFAULT_THEME_ID = CUSTOM_THEME_ID;

export const LAYOUT_LABELS: Record<DisplayLayout, string> = {
  classic: 'Klasik',
  bigclock: 'Jam Besar',
  board: 'Papan Jadwal',
  card: 'Kartu',
  card2: 'Kartu Megah',
  paper: 'Kertas Pastel',
  themed: 'Tema Lengkap (10 Tema)',
};
