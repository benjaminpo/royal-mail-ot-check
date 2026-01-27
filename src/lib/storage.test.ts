import { describe, it, expect } from 'vitest';
import { isValidTime, parseStoredShifts } from './storage';

describe('isValidTime', () => {
  it('returns true for HH:mm', () => {
    expect(isValidTime('09:00')).toBe(true);
    expect(isValidTime('23:59')).toBe(true);
    expect(isValidTime('00:00')).toBe(true);
  });

  it('returns true for single-digit hour', () => {
    expect(isValidTime('9:00')).toBe(true);
  });

  it('returns true when string has surrounding spaces (trimmed)', () => {
    expect(isValidTime('  09:00  ')).toBe(true);
  });

  it('returns false for non-strings', () => {
    expect(isValidTime(null)).toBe(false);
    expect(isValidTime(undefined)).toBe(false);
    expect(isValidTime(900)).toBe(false);
    expect(isValidTime(true)).toBe(false);
    expect(isValidTime({})).toBe(false);
    expect(isValidTime([])).toBe(false);
  });

  it('returns false for invalid formats', () => {
    expect(isValidTime('')).toBe(false);
    expect(isValidTime('09:0')).toBe(false);
    expect(isValidTime('9')).toBe(false);
    expect(isValidTime('09:00:00')).toBe(false);
    expect(isValidTime('abc')).toBe(false);
  });
});

describe('parseStoredShifts', () => {
  it('returns empty array for non-array input', () => {
    expect(parseStoredShifts(null)).toEqual([]);
    expect(parseStoredShifts(undefined)).toEqual([]);
    expect(parseStoredShifts({})).toEqual([]);
    expect(parseStoredShifts('[]')).toEqual([]);
  });

  it('returns empty array for empty array', () => {
    expect(parseStoredShifts([])).toEqual([]);
  });

  it('parses valid shift objects', () => {
    const raw = [
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 15 },
    ];
    expect(parseStoredShifts(raw)).toEqual([
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 15 },
    ]);
  });

  it('defaults breakMinutes to 0 when missing or not a number', () => {
    expect(parseStoredShifts([{ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00' }])).toEqual([
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
    ]);
    expect(parseStoredShifts([{ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: '15' }])).toEqual([
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
    ]);
  });

  it('clamps breakMinutes to 0–480', () => {
    expect(parseStoredShifts([{ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: -10 }])).toEqual([
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
    ]);
    expect(parseStoredShifts([{ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 500 }])).toEqual([
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 480 },
    ]);
  });

  it('drops entries missing date, clockIn, or clockOut', () => {
    const raw = [
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-07', clockIn: '', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-08', clockIn: '09:00', clockOut: '', breakMinutes: 0 },
      { clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
    ];
    expect(parseStoredShifts(raw)).toHaveLength(1);
    expect(parseStoredShifts(raw)[0].date).toBe('2025-01-06');
  });

  it('drops null, non-object, and non-array elements', () => {
    const raw = [null, undefined, 1, 'x', { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00' }];
    expect(parseStoredShifts(raw)).toHaveLength(1);
  });

  it('uses empty string for non-string date/clockIn/clockOut', () => {
    const raw = [{ date: 20250106, clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 }];
    expect(parseStoredShifts(raw)).toEqual([]);
  });

  it('parses multiple valid shifts and preserves order', () => {
    const raw = [
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 15 },
      { date: '2025-01-07', clockIn: '08:00', clockOut: '16:30', breakMinutes: 0 },
    ];
    const out = parseStoredShifts(raw);
    expect(out).toHaveLength(2);
    expect(out[0].date).toBe('2025-01-06');
    expect(out[0].clockIn).toBe('09:00');
    expect(out[1].date).toBe('2025-01-07');
    expect(out[1].clockOut).toBe('16:30');
  });

  it('skips invalid entries but keeps valid ones in mixed array', () => {
    const raw = [
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '', clockIn: '09:00', clockOut: '17:00' },
      null,
      { date: '2025-01-08', clockIn: '10:00', clockOut: '18:00', breakMinutes: 30 },
    ];
    const out = parseStoredShifts(raw);
    expect(out).toHaveLength(2);
    expect(out[0].date).toBe('2025-01-06');
    expect(out[1].date).toBe('2025-01-08');
  });

  it('ignores extra properties on shift objects', () => {
    const raw = [
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0, id: 1, note: 'extra' },
    ];
    const out = parseStoredShifts(raw);
    expect(out).toHaveLength(1);
    expect(out[0]).toEqual({ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 });
    expect(out[0]).not.toHaveProperty('id');
    expect(out[0]).not.toHaveProperty('note');
  });

  it('drops entries when clockIn or clockOut is not a string', () => {
    expect(parseStoredShifts([{ date: '2025-01-06', clockIn: 900, clockOut: '17:00', breakMinutes: 0 }])).toEqual([]);
    expect(parseStoredShifts([{ date: '2025-01-06', clockIn: '09:00', clockOut: 1700, breakMinutes: 0 }])).toEqual([]);
  });

  it('returns StoredShift shape with only date, clockIn, clockOut, breakMinutes', () => {
    const out = parseStoredShifts([{ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 30 }]);
    expect(out[0]).toEqual({ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 30 });
    expect(Object.keys(out[0])).toEqual(['date', 'clockIn', 'clockOut', 'breakMinutes']);
  });
});
