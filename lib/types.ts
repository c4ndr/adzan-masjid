export type UserRole = 'admin' | 'pengurus';

export interface AppUser {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: number;
}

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
}

export interface DisplaySettings {
  backgroundType: 'color' | 'image';
  backgroundColor: string;
  backgroundImageUrl: string;
  clockStyle: 'digital' | 'analog';
  accentColor: string;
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
