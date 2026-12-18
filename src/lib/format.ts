const nf = (digits: number) =>
  new Intl.NumberFormat('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: digits });

export function fmt(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return nf(digits).format(n);
}

/** feste Nachkommastellen, z. B. Körpergewicht "83,0" */
export function fmtFixed(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '–';
  return new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function fmtInt(n: number | null | undefined): string {
  return fmt(n === null || n === undefined ? n : Math.round(n), 0);
}

export function fmtSigned(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return '–';
  const s = fmt(Math.abs(n), digits);
  return n > 0 ? `+${s}` : n < 0 ? `−${s}` : s;
}

export function fmtDuration(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Parst deutsche Dezimaleingaben ("82,5"). Gibt null bei ungültiger Eingabe zurück. */
export function parseNum(input: string): number | null {
  const t = input.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '' || !/^-?\d*\.?\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function round(n: number, step = 1): number {
  const r = Math.round(n / step) * step;
  const decimals = step < 1 ? Math.min(6, Math.ceil(-Math.log10(step))) : 0;
  return Number(r.toFixed(decimals));
}

/** sichere Division */
export function safeDiv(a: number, b: number, fallback = 0): number {
  return b === 0 || !Number.isFinite(b) ? fallback : a / b;
}
