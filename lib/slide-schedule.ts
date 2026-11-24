import type { Slide } from './types';

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

/** Slide tanpa jadwal (scheduleEnabled false/kosong) selalu dianggap tayang. */
export function isSlideScheduledNow(slide: Slide, now: Date): boolean {
  if (!slide.scheduleEnabled || !slide.startTime || !slide.endTime) return true;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(slide.startTime);
  const end = toMinutes(slide.endTime);
  if (start === end) return true;
  if (start < end) return nowMin >= start && nowMin < end;
  return nowMin >= start || nowMin < end; // lintas tengah malam, misal 22:00–02:00
}
