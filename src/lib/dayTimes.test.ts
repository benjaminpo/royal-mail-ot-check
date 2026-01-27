import { describe, it, expect } from 'vitest';
import { dayTimesToFlat, flatToDayTimes, DAY_KEYS, type DayTimes } from './dayTimes';

function makeDayTimes(overrides: Partial<Record<keyof DayTimes, { in: string; out: string }>> = {}): DayTimes {
  const defaultDay: { in: string; out: string } = { in: '09:00', out: '17:00' };
  return DAY_KEYS.reduce(
    (acc, k) => {
      acc[k] = overrides[k] ?? defaultDay;
      return acc;
    },
    {} as Record<string, { in: string; out: string }>
  ) as DayTimes;
}

describe('DAY_KEYS', () => {
  it('has seven unique days in weekday order', () => {
    expect(DAY_KEYS).toHaveLength(7);
    expect([...new Set(DAY_KEYS)]).toHaveLength(7);
    expect(DAY_KEYS).toEqual(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);
  });
});

describe('dayTimesToFlat', () => {
  it('produces ClockIn/ClockOut keys for each day', () => {
    const d = makeDayTimes();
    const flat = dayTimesToFlat(d);
    expect(flat.mondayClockIn).toBe('09:00');
    expect(flat.mondayClockOut).toBe('17:00');
    expect(flat.sundayClockIn).toBe('09:00');
    expect(flat.sundayClockOut).toBe('17:00');
  });

  it('includes all seven days', () => {
    const d = makeDayTimes({
      monday: { in: '08:00', out: '16:00' },
      sunday: { in: '', out: '' },
    });
    const flat = dayTimesToFlat(d);
    expect(Object.keys(flat)).toHaveLength(14);
    expect(flat.mondayClockIn).toBe('08:00');
    expect(flat.mondayClockOut).toBe('16:00');
    expect(flat.sundayClockIn).toBe('');
    expect(flat.sundayClockOut).toBe('');
  });
});

describe('flatToDayTimes', () => {
  it('round-trips with dayTimesToFlat', () => {
    const d = makeDayTimes({
      wednesday: { in: '07:14', out: '14:20' },
      sunday: { in: '', out: '' },
    });
    const flat = dayTimesToFlat(d);
    const back = flatToDayTimes(flat);
    expect(back).toEqual(d);
  });

  it('uses default fallback for invalid time strings', () => {
    const parsed: Record<string, unknown> = {
      mondayClockIn: 'invalid',
      mondayClockOut: '17:00',
    };
    const result = flatToDayTimes(parsed, { in: '08:00', out: '16:00' });
    expect(result.monday.in).toBe('08:00');
    expect(result.monday.out).toBe('17:00');
  });

  it('uses 09:00/17:00 when no fallback given and value invalid', () => {
    const parsed: Record<string, unknown> = {
      mondayClockIn: 'x',
      mondayClockOut: '17:00',
    };
    const result = flatToDayTimes(parsed);
    expect(result.monday.in).toBe('09:00');
    expect(result.monday.out).toBe('17:00');
  });

  it('treats empty string as empty (no duty)', () => {
    const parsed: Record<string, unknown> = {
      sundayClockIn: '',
      sundayClockOut: '',
    };
    const result = flatToDayTimes(parsed);
    expect(result.sunday.in).toBe('');
    expect(result.sunday.out).toBe('');
  });

  it('treats null/undefined as empty', () => {
    const parsed: Record<string, unknown> = {
      sundayClockIn: null,
      sundayClockOut: undefined,
    };
    const result = flatToDayTimes(parsed, { in: '10:00', out: '18:00' });
    expect(result.sunday.in).toBe('');
    expect(result.sunday.out).toBe('');
  });

  it('accepts valid HH:mm and single-digit hour', () => {
    const parsed: Record<string, unknown> = {
      mondayClockIn: '9:00',
      mondayClockOut: '14:30',
    };
    const result = flatToDayTimes(parsed);
    expect(result.monday.in).toBe('9:00');
    expect(result.monday.out).toBe('14:30');
  });

  it('returns all days when parsed is empty; missing keys become empty string', () => {
    const result = flatToDayTimes({}, { in: '08:00', out: '16:00' });
    expect(DAY_KEYS.every((k) => result[k] && typeof result[k].in === 'string' && typeof result[k].out === 'string')).toBe(true);
    expect(result.monday).toEqual({ in: '', out: '' });
  });

  it('uses fallback for both in and out when both invalid for a day', () => {
    const parsed: Record<string, unknown> = {
      fridayClockIn: 'nope',
      fridayClockOut: 'nope',
    };
    const result = flatToDayTimes(parsed, { in: '07:00', out: '15:00' });
    expect(result.friday).toEqual({ in: '07:00', out: '15:00' });
  });

  it('only populates days present in parsed; others get empty from undefined', () => {
    const parsed: Record<string, unknown> = {
      tuesdayClockIn: '10:00',
      tuesdayClockOut: '18:00',
    };
    const result = flatToDayTimes(parsed);
    expect(result.tuesday).toEqual({ in: '10:00', out: '18:00' });
    expect(result.monday).toEqual({ in: '', out: '' });
    expect(result.wednesday).toEqual({ in: '', out: '' });
  });

  it('flat keys follow dayNameClockIn and dayNameClockOut for each day', () => {
    const d = makeDayTimes({ thursday: { in: '06:00', out: '12:00' } });
    const flat = dayTimesToFlat(d);
    expect(flat.thursdayClockIn).toBe('06:00');
    expect(flat.thursdayClockOut).toBe('12:00');
    DAY_KEYS.forEach((day) => {
      expect(flat[`${day}ClockIn`]).toBeDefined();
      expect(flat[`${day}ClockOut`]).toBeDefined();
    });
  });

  it('ignores unrelated keys in parsed', () => {
    const parsed: Record<string, unknown> = {
      mondayClockIn: '08:00',
      mondayClockOut: '16:00',
      otherKey: 'ignored',
      weekStart: 'monday',
    };
    const result = flatToDayTimes(parsed);
    expect(result.monday).toEqual({ in: '08:00', out: '16:00' });
  });
});
