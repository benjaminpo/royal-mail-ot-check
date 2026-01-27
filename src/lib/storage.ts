/**
 * Helpers for validating and parsing stored setup/shift data.
 */

export interface StoredShift {
  date: string;
  clockIn: string;
  clockOut: string;
  breakMinutes: number;
}

export function isValidTime(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  return /^\d{1,2}:\d{2}$/.test(s.trim());
}

/**
 * Parse shifts from localStorage/saved JSON. Invalid entries are dropped.
 * breakMinutes is clamped to 0–480.
 */
export function parseStoredShifts(raw: unknown): StoredShift[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((el) => {
    if (el == null || typeof el !== 'object') return null;
    const o = el as Record<string, unknown>;
    const date = typeof o.date === 'string' ? o.date : '';
    const clockIn = typeof o.clockIn === 'string' ? o.clockIn : '';
    const clockOut = typeof o.clockOut === 'string' ? o.clockOut : '';
    const breakMinutes = typeof o.breakMinutes === 'number' ? Math.max(0, Math.min(480, o.breakMinutes)) : 0;
    if (!date || !clockIn || !clockOut) return null;
    return { date, clockIn, clockOut, breakMinutes };
  }).filter((s): s is StoredShift => s != null);
}
