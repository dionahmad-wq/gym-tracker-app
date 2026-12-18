import type { ISODate, Weekday } from '../types';

export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const WEEKDAYS_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;

export function toISODate(d: Date): ISODate {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function today(): ISODate {
  return toISODate(new Date());
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0);
}

export function addDays(s: ISODate, days: number): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(a).getTime() - parseISODate(b).getTime()) / 86_400_000);
}

/** 0 = Montag … 6 = Sonntag */
export function weekdayOf(s: ISODate): Weekday {
  return ((parseISODate(s).getDay() + 6) % 7) as Weekday;
}

/** Montag der Woche */
export function startOfWeek(s: ISODate): ISODate {
  return addDays(s, -weekdayOf(s));
}

export function formatDateLong(s: ISODate): string {
  return parseISODate(s).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDateShort(s: ISODate): string {
  return parseISODate(s).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

export function formatDateMedium(s: ISODate): string {
  return parseISODate(s).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function relativeDayLabel(s: ISODate, ref: ISODate = today()): string {
  const d = diffDays(s, ref);
  if (d === 0) return 'Heute';
  if (d === -1) return 'Gestern';
  if (d === 1) return 'Morgen';
  return formatDateMedium(s);
}
