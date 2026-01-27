import { describe, it, expect } from 'vitest';
import {
  calculateOT,
  getContractedHours,
  getDefaultHourlyRate,
  getFullTimeHours,
  hourlyFromAnnual,
  hoursFromClock,
  type DayEntry,
  type OTSettings,
  type OTResult,
} from './otCalculations';

describe('getContractedHours', () => {
  it('returns 35 for national', () => {
    expect(getContractedHours('national')).toBe(35);
  });
  it('returns 30 for london', () => {
    expect(getContractedHours('london')).toBe(30);
  });
});

describe('getDefaultHourlyRate', () => {
  it('returns 13.06 for national', () => {
    expect(getDefaultHourlyRate('national')).toBe(13.06);
  });
  it('returns 15.5 for london', () => {
    expect(getDefaultHourlyRate('london')).toBe(15.5);
  });
});

describe('getFullTimeHours', () => {
  it('returns same as getContractedHours for national', () => {
    expect(getFullTimeHours('national')).toBe(35);
  });
  it('returns same as getContractedHours for london', () => {
    expect(getFullTimeHours('london')).toBe(30);
  });
});

describe('hourlyFromAnnual', () => {
  it('derives hourly from national contracted hours', () => {
    const annual = 35 * 52 * 13.06;
    expect(hourlyFromAnnual(annual, 'national')).toBeCloseTo(13.06, 2);
  });
  it('derives hourly from london contracted hours', () => {
    const annual = 30 * 52 * 15.5;
    expect(hourlyFromAnnual(annual, 'london')).toBeCloseTo(15.5, 2);
  });
  it('returns 0 when annual salary is 0', () => {
    expect(hourlyFromAnnual(0, 'national')).toBe(0);
    expect(hourlyFromAnnual(0, 'london')).toBe(0);
  });
});

describe('hoursFromClock', () => {
  it('returns 8 for 09:00 to 17:00', () => {
    expect(hoursFromClock('09:00', '17:00')).toBe(8);
  });
  it('deducts break minutes', () => {
    expect(hoursFromClock('09:00', '17:00', 30)).toBe(7.5);
  });
  it('handles overnight shift (22:00 to 06:00)', () => {
    expect(hoursFromClock('22:00', '06:00')).toBe(8);
  });
  it('returns 0 when break exceeds duration', () => {
    expect(hoursFromClock('09:00', '10:00', 90)).toBe(0);
  });
  it('handles half-hour times', () => {
    expect(hoursFromClock('07:14', '14:20')).toBeCloseTo(7.1, 1);
  });
  it('treats same clock-in and clock-out as 24h overnight span', () => {
    expect(hoursFromClock('09:00', '09:00')).toBe(24);
    expect(hoursFromClock('00:00', '00:00')).toBe(24);
  });
  it('handles single-digit hour (e.g. 9:00)', () => {
    expect(hoursFromClock('9:00', '17:00')).toBe(8);
  });
  it('deducts break from overnight shift', () => {
    expect(hoursFromClock('22:00', '06:00', 30)).toBe(7.5);
  });
  it('handles 23:59 to 00:01 as short overnight span', () => {
    expect(hoursFromClock('23:59', '00:01')).toBeCloseTo(2 / 60, 4);
  });
  it('handles 12:30 to 13:45 as 1.25 hours', () => {
    expect(hoursFromClock('12:30', '13:45')).toBe(1.25);
  });
  it('handles midnight boundary (00:00 to 01:00)', () => {
    expect(hoursFromClock('00:00', '01:00')).toBe(1);
  });
});

function entry(date: string, hours: number, dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6): DayEntry {
  return { date, hoursWorked: hours, dayOfWeek };
}

function baseSettings(overrides: Partial<OTSettings> = {}): OTSettings {
  return {
    contractedHoursPerWeek: 35,
    hourlyRate: 13.06,
    over40Multiplier: 1.25,
    location: 'national',
    ...overrides,
  };
}

describe('calculateOT', () => {
  it('returns zero overtime when worked equals contracted', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 35, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.overtimeHours).toBe(0);
    expect(r.expectedOTPay).toBe(0);
    expect(r.hasDiscrepancy).toBe(false);
  });

  it('calculates plain-time OT when total under 40h in period', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const settings = baseSettings();
    const r = calculateOT(entries, settings, 1, 0);
    expect(r.totalHoursWorked).toBe(40);
    expect(r.contractedHoursInPeriod).toBe(35);
    expect(r.overtimeHours).toBe(5);
    expect(r.otPlainHours).toBe(5);
    expect(r.otEnhancedHours).toBe(0);
    expect(r.expectedOTPay).toBeCloseTo(5 * 13.06 * 1, 2);
  });

  it('splits OT into plain and enhanced when over 40h in period', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 45, 1)];
    const settings = baseSettings();
    const r = calculateOT(entries, settings, 1, 0);
    expect(r.totalHoursWorked).toBe(45);
    expect(r.overtimeHours).toBe(10);
    expect(r.otPlainHours).toBe(5); // 40 - 35
    expect(r.otEnhancedHours).toBe(5); // 45 - 40
    const plainPay = 5 * 13.06 * 1;
    const enhancedPay = 5 * 13.06 * 1.25;
    expect(r.expectedOTPay).toBeCloseTo(plainPay + enhancedPay, 2);
  });

  it('flags missing OT when actual paid is less than expected', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    const expected = 5 * 13.06 * 1;
    expect(r.expectedOTPay).toBeCloseTo(expected, 2);
    expect(r.missingOT).toBeCloseTo(expected, 2);
    expect(r.hasDiscrepancy).toBe(true);
  });

  it('no discrepancy when actual paid meets or exceeds expected', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const expected = 5 * 13.06 * 1;
    const r = calculateOT(entries, baseSettings(), 1, expected + 1);
    expect(r.hasDiscrepancy).toBe(false);
    expect(r.missingOT).toBe(0);
  });

  it('prorates contracted hours to period weeks', () => {
    const entries: DayEntry[] = [
      entry('2025-01-06', 35, 1),
      entry('2025-01-13', 35, 1),
    ];
    const r = calculateOT(entries, baseSettings(), 2, 0);
    expect(r.contractedHoursInPeriod).toBe(70);
    expect(r.totalHoursWorked).toBe(70);
    expect(r.overtimeHours).toBe(0);
  });

  it('allocates overtime by day proportionally', () => {
    const entries: DayEntry[] = [
      entry('2025-01-06', 20, 1),
      entry('2025-01-07', 30, 2),
    ];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBe(50);
    expect(r.overtimeHours).toBe(15);
    expect(r.overtimeByDay).toHaveLength(2);
    const totalByDay = r.overtimeByDay.reduce((s, d) => s + d.hours, 0);
    expect(totalByDay).toBeCloseTo(15, 5);
  });

  it('returns zero OT and empty overtimeByDay when entries are empty', () => {
    const r = calculateOT([], baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBe(0);
    expect(r.overtimeHours).toBe(0);
    expect(r.expectedOTPay).toBe(0);
    expect(r.overtimeByDay).toHaveLength(0);
    expect(r.hasDiscrepancy).toBe(false);
  });

  it('omits days with zero hours from overtimeByDay', () => {
    const entries: DayEntry[] = [
      entry('2025-01-06', 0, 1),
      entry('2025-01-07', 50, 2),
    ];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBe(50);
    expect(r.overtimeHours).toBe(15);
    expect(r.overtimeByDay).toHaveLength(1);
    expect(r.overtimeByDay[0].date).toBe('2025-01-07');
    expect(r.overtimeByDay[0].hours).toBeCloseTo(15, 5);
  });

  it('all plain OT when total at or under 40h in multi-week period', () => {
    const entries: DayEntry[] = [
      entry('2025-01-06', 40, 1),
      entry('2025-01-13', 40, 1),
    ];
    const r = calculateOT(entries, baseSettings(), 2, 0);
    expect(r.totalHoursWorked).toBe(80);
    expect(r.contractedHoursInPeriod).toBe(70);
    expect(r.overtimeHours).toBe(10);
    expect(r.otPlainHours).toBe(10);
    expect(r.otEnhancedHours).toBe(0);
    expect(r.expectedOTPay).toBeCloseTo(10 * 13.06, 2);
  });

  it('uses custom over40Multiplier for enhanced pay', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 45, 1)];
    const settings = baseSettings({ over40Multiplier: 1.5 });
    const r = calculateOT(entries, settings, 1, 0);
    expect(r.otPlainHours).toBe(5);
    expect(r.otEnhancedHours).toBe(5);
    const enhancedPay = 5 * 13.06 * 1.5;
    expect(r.otEnhancedPay).toBeCloseTo(enhancedPay, 2);
    expect(r.expectedOTPay).toBeCloseTo(5 * 13.06 + enhancedPay, 2);
  });

  it('uses London rate when location is london', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const settings = baseSettings({ location: 'london', contractedHoursPerWeek: 30, hourlyRate: 15.5 });
    const r = calculateOT(entries, settings, 1, 0);
    expect(r.contractedHoursInPeriod).toBe(30);
    expect(r.overtimeHours).toBe(10);
    expect(r.expectedOTPay).toBeCloseTo(10 * 15.5, 2);
  });

  it('no discrepancy when worked equals contracted and actual is 0', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 35, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.hasDiscrepancy).toBe(false);
    expect(r.missingOT).toBe(0);
  });

  it('no discrepancy when missing OT is within rounding threshold', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const expected = 5 * 13.06;
    const r = calculateOT(entries, baseSettings(), 1, expected - 0.005);
    expect(r.hasDiscrepancy).toBe(false);
  });

  it('has discrepancy when missing OT exceeds threshold', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const expected = 5 * 13.06;
    const r = calculateOT(entries, baseSettings(), 1, expected - 0.02);
    expect(r.hasDiscrepancy).toBe(true);
    expect(r.missingOT).toBeGreaterThan(0.01);
  });

  it('computes missingOTHours using average OT multiplier', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 45, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.overtimeHours).toBe(10);
    expect(r.missingOT).toBeCloseTo(r.expectedOTPay, 2);
    expect(r.missingOTHours).toBeCloseTo(10, 1);
  });

  it('returns full result shape including otPlainPay and otEnhancedPay', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 45, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 10);
    expect(r).toMatchObject({
      totalHoursWorked: 45,
      contractedHoursInPeriod: 35,
      overtimeHours: 10,
      otPlainHours: 5,
      otEnhancedHours: 5,
      actualOTPaid: 10,
      over40Multiplier: 1.25,
    });
    expect(r.otPlainPay).toBeCloseTo(5 * 13.06, 2);
    expect(r.otEnhancedPay).toBeCloseTo(5 * 13.06 * 1.25, 2);
  });

  it('when worked is below contracted, overtime and expected pay are zero', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 34, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBe(34);
    expect(r.overtimeHours).toBe(0);
    expect(r.otPlainHours).toBe(0);
    expect(r.otEnhancedHours).toBe(0);
    expect(r.expectedOTPay).toBe(0);
    expect(r.overtimeByDay).toHaveLength(0);
    expect(r.hasDiscrepancy).toBe(false);
  });

  it('overtimeByDay entries have date, dayOfWeek, hours, rate and pay', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.overtimeByDay).toHaveLength(1);
    const d = r.overtimeByDay[0];
    expect(d).toHaveProperty('date', '2025-01-06');
    expect(d).toHaveProperty('dayOfWeek', 1);
    expect(d).toHaveProperty('hours');
    expect(d).toHaveProperty('rate');
    expect(d).toHaveProperty('pay');
    expect(typeof d.hours).toBe('number');
    expect(typeof d.rate).toBe('number');
    expect(typeof d.pay).toBe('number');
  });

  it('splits plain and enhanced OT in multi-week period (e.g. 4 weeks)', () => {
    const entries: DayEntry[] = [
      entry('2025-01-06', 50, 1),
      entry('2025-01-13', 50, 1),
      entry('2025-01-20', 50, 1),
      entry('2025-01-27', 50, 1),
    ];
    const r = calculateOT(entries, baseSettings(), 4, 0);
    expect(r.totalHoursWorked).toBe(200);
    expect(r.contractedHoursInPeriod).toBe(140);
    expect(r.overtimeHours).toBe(60);
    const thresholdTotal = 40 * 4;
    expect(r.otPlainHours).toBe(thresholdTotal - 35 * 4);
    expect(r.otPlainHours).toBe(20);
    expect(r.otEnhancedHours).toBe(40);
    expect(r.expectedOTPay).toBeCloseTo(20 * 13.06 + 40 * 13.06 * 1.25, 2);
  });

  it('discrepancy threshold is strictly greater than 0.01', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const expected = 5 * 13.06;
    const rUnder = calculateOT(entries, baseSettings(), 1, expected - 0.005);
    expect(rUnder.hasDiscrepancy).toBe(false);
    const rOver = calculateOT(entries, baseSettings(), 1, expected - 0.02);
    expect(rOver.hasDiscrepancy).toBe(true);
  });

  it('three or more days get proportional overtimeByDay', () => {
    const entries: DayEntry[] = [
      entry('2025-01-06', 15, 1),
      entry('2025-01-07', 15, 2),
      entry('2025-01-08', 15, 3),
    ];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBe(45);
    expect(r.overtimeHours).toBe(10);
    expect(r.overtimeByDay).toHaveLength(3);
    const totalByDay = r.overtimeByDay.reduce((s, d) => s + d.hours, 0);
    expect(totalByDay).toBeCloseTo(10, 5);
    r.overtimeByDay.forEach((d) => {
      expect(d.hours).toBeCloseTo(10 / 3, 5);
    });
  });

  it('missingOTHours is 0 when actual paid equals or exceeds expected', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const expected = 5 * 13.06;
    const r = calculateOT(entries, baseSettings(), 1, expected);
    expect(r.missingOT).toBe(0);
    expect(r.missingOTHours).toBe(0);
    const r2 = calculateOT(entries, baseSettings(), 1, expected + 50);
    expect(r2.missingOT).toBe(0);
    expect(r2.missingOTHours).toBe(0);
  });

  it('handles fractional period weeks (e.g. 0.25)', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 12, 1)];
    const r = calculateOT(entries, baseSettings(), 0.25, 0);
    expect(r.contractedHoursInPeriod).toBeCloseTo(8.75, 5);
    expect(r.totalHoursWorked).toBe(12);
    expect(r.overtimeHours).toBeCloseTo(3.25, 5);
  });

  it('when contracted exceeds 40h/week, hours over 40 are all enhanced (none plain)', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 50, 1)];
    const settings = baseSettings({ contractedHoursPerWeek: 42, hourlyRate: 14 });
    const r = calculateOT(entries, settings, 1, 0);
    expect(r.contractedHoursInPeriod).toBe(42);
    expect(r.overtimeHours).toBe(8);
    expect(r.otPlainHours).toBe(0);
    expect(r.otEnhancedHours).toBe(10);
    expect(r.expectedOTPay).toBeCloseTo(10 * 14 * 1.25, 2);
  });

  it('result includes all OTResult fields', () => {
    const entries: DayEntry[] = [entry('2025-01-06', 40, 1)];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    const keys: (keyof OTResult)[] = [
      'totalHoursWorked', 'contractedHoursInPeriod', 'overtimeHours', 'otPlainHours', 'otEnhancedHours',
      'otPlainPay', 'otEnhancedPay', 'over40Multiplier', 'overtimeByDay', 'expectedOTPay', 'actualOTPaid',
      'missingOT', 'missingOTHours', 'hasDiscrepancy',
    ];
    keys.forEach((k) => expect(r).toHaveProperty(k));
  });

  it('overtimeByDay preserves all dayOfWeek values 0–6', () => {
    const entries: DayEntry[] = [
      entry('2025-01-05', 10, 0),
      entry('2025-01-06', 10, 1),
      entry('2025-01-07', 10, 2),
      entry('2025-01-08', 10, 3),
      entry('2025-01-09', 10, 4),
      entry('2025-01-10', 10, 5),
      entry('2025-01-11', 10, 6),
    ];
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBe(70);
    expect(r.overtimeByDay.map((d) => d.dayOfWeek).sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('integration: hoursFromClock + calculateOT', () => {
  function dayOfWeek(dateStr: string): DayEntry['dayOfWeek'] {
    return new Date(dateStr + 'T12:00:00').getDay() as DayEntry['dayOfWeek'];
  }

  it('builds DayEntry from shift-like data and computes OT', () => {
    const shifts = [
      { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-07', clockIn: '09:00', clockOut: '18:00', breakMinutes: 15 },
    ];
    const entries: DayEntry[] = shifts.map((s) => ({
      date: s.date,
      hoursWorked: hoursFromClock(s.clockIn, s.clockOut, s.breakMinutes),
      dayOfWeek: dayOfWeek(s.date),
    }));
    expect(entries[0].hoursWorked).toBe(8);
    expect(entries[1].hoursWorked).toBe(8.75);
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBeCloseTo(16.75, 5);
    expect(r.contractedHoursInPeriod).toBe(35);
    expect(r.overtimeHours).toBe(0);
  });

  it('shift data over contracted yields expected OT and discrepancy', () => {
    const shifts = [
      { date: '2025-01-06', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-07', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
    ];
    const entries: DayEntry[] = shifts.map((s) => ({
      date: s.date,
      hoursWorked: hoursFromClock(s.clockIn, s.clockOut, s.breakMinutes),
      dayOfWeek: dayOfWeek(s.date),
    }));
    const r = calculateOT(entries, baseSettings(), 1, 0);
    expect(r.totalHoursWorked).toBe(20);
    expect(r.overtimeHours).toBe(0);
    const shifts40 = [
      { date: '2025-01-06', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-07', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-08', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-09', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
      { date: '2025-01-10', clockIn: '07:00', clockOut: '12:00', breakMinutes: 0 },
    ];
    const entries40 = shifts40.map((s) => ({
      date: s.date,
      hoursWorked: hoursFromClock(s.clockIn, s.clockOut, s.breakMinutes),
      dayOfWeek: dayOfWeek(s.date),
    }));
    const r40 = calculateOT(entries40, baseSettings(), 1, 0);
    expect(r40.totalHoursWorked).toBe(45);
    expect(r40.overtimeHours).toBe(10);
    expect(r40.hasDiscrepancy).toBe(true);
  });
});
