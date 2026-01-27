/**
 * Convert between "per-day" clock in/out and flat keyed structure for storage.
 */

import { isValidTime } from './storage';

export type DayKey = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export const DAY_KEYS: DayKey[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

export type DayTimes = Record<DayKey, { in: string; out: string }>;

const DEFAULT_CLOCK_IN = '09:00';
const DEFAULT_CLOCK_OUT = '17:00';

export function dayTimesToFlat(d: DayTimes): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of DAY_KEYS) {
    out[`${k}ClockIn`] = d[k].in;
    out[`${k}ClockOut`] = d[k].out;
  }
  return out;
}

export function flatToDayTimes(
  parsed: Record<string, unknown>,
  fallback?: { in: string; out: string }
): DayTimes {
  const fb = fallback ?? { in: DEFAULT_CLOCK_IN, out: DEFAULT_CLOCK_OUT };
  return Object.fromEntries(
    DAY_KEYS.map((k) => {
      const rawIn = parsed[`${k}ClockIn`];
      const rawOut = parsed[`${k}ClockOut`];
      const inVal =
        rawIn === '' || rawIn === null || rawIn === undefined
          ? ''
          : isValidTime(rawIn)
            ? (rawIn as string)
            : fb.in;
      const outVal =
        rawOut === '' || rawOut === null || rawOut === undefined
          ? ''
          : isValidTime(rawOut)
            ? (rawOut as string)
            : fb.out;
      return [k, { in: inVal, out: outVal }];
    })
  ) as DayTimes;
}
