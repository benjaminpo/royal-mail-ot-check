/**
 * Royal Mail OT calculation logic.
 * London: 30h/week, £15.50/hr. National: 35h/week, £13.06/hr.
 * Enhanced rate ×1.25 for any hours worked over 40 per week.
 */

export type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6; // Sun = 0, Sat = 6

export interface DayEntry {
  date: string; // YYYY-MM-DD
  hoursWorked: number;
  dayOfWeek: DayOfWeek;
}

export interface OTSettings {
  contractedHoursPerWeek: number;
  hourlyRate: number;
  over40Multiplier: number;
  location: 'national' | 'london';
}

export interface OTResult {
  totalHoursWorked: number;
  contractedHoursInPeriod: number;
  overtimeHours: number;
  otPlainHours: number;
  otEnhancedHours: number;
  otPlainPay: number;
  otEnhancedPay: number;
  over40Multiplier: number;
  overtimeByDay: { date: string; dayOfWeek: DayOfWeek; hours: number; rate: number; pay: number }[];
  expectedOTPay: number;
  actualOTPaid: number;
  missingOT: number;
  missingOTHours: number;
  hasDiscrepancy: boolean;
}

const CONTRACTED_NATIONAL = 35;
const CONTRACTED_LONDON = 30;
const DEFAULT_RATE_NATIONAL = 13.06;
const DEFAULT_RATE_LONDON = 15.5;
const HOURS_THRESHOLD_PER_WEEK = 40;

/**
 * Compute expected OT for a pay period.
 * OT = hours over contracted. Hours up to 40/week → 1×; over 40/week → over40Multiplier (default 1.25).
 */
export function calculateOT(
  entries: DayEntry[],
  settings: OTSettings,
  periodWeeks: number,
  actualOTPaid: number
): OTResult {
  const totalWorked = entries.reduce((s, e) => s + e.hoursWorked, 0);
  const contractedInPeriod = settings.contractedHoursPerWeek * periodWeeks;
  const thresholdTotal = HOURS_THRESHOLD_PER_WEEK * periodWeeks;
  const otHours = Math.max(0, totalWorked - contractedInPeriod);

  let otPlainHours: number;
  let otEnhancedHours: number;
  if (totalWorked <= thresholdTotal) {
    otPlainHours = otHours;
    otEnhancedHours = 0;
  } else {
    otPlainHours = Math.max(0, thresholdTotal - contractedInPeriod);
    otEnhancedHours = totalWorked - thresholdTotal;
  }

  const otPlainPay = otPlainHours * settings.hourlyRate * 1;
  const otEnhancedPay = otEnhancedHours * settings.hourlyRate * settings.over40Multiplier;
  const expectedOTPay = otPlainPay + otEnhancedPay;

  // Allocate OT by day proportionally; rate 1 or over40Mult depending on plain vs enhanced share
  const overtimeByDay: OTResult['overtimeByDay'] = [];
  if (otHours > 0 && totalWorked > 0) {
    for (const e of entries) {
      const fraction = e.hoursWorked / totalWorked;
      const dayOT = fraction * otHours;
      if (dayOT <= 0) continue;
      const dayPlain = fraction * otPlainHours;
      const dayEnhanced = fraction * otEnhancedHours;
      const pay = dayPlain * settings.hourlyRate * 1 + dayEnhanced * settings.hourlyRate * settings.over40Multiplier;
      const avgRate = dayOT > 0 ? pay / (dayOT * settings.hourlyRate) : 1;
      overtimeByDay.push({ date: e.date, dayOfWeek: e.dayOfWeek, hours: dayOT, rate: avgRate, pay });
    }
  }

  const missingOT = Math.max(0, expectedOTPay - actualOTPaid);
  const avgMult = otHours > 0
    ? (otPlainHours * 1 + otEnhancedHours * settings.over40Multiplier) / otHours
    : settings.over40Multiplier;
  const missingOTHours = avgMult > 0 ? missingOT / (settings.hourlyRate * avgMult) : 0;

  return {
    totalHoursWorked: totalWorked,
    contractedHoursInPeriod: contractedInPeriod,
    overtimeHours: otHours,
    otPlainHours,
    otEnhancedHours,
    otPlainPay,
    otEnhancedPay,
    over40Multiplier: settings.over40Multiplier,
    overtimeByDay,
    expectedOTPay,
    actualOTPaid,
    missingOT,
    missingOTHours,
    hasDiscrepancy: missingOT > 0.01,
  };
}

export function getContractedHours(location: 'national' | 'london'): number {
  return location === 'london' ? CONTRACTED_LONDON : CONTRACTED_NATIONAL;
}

export function getDefaultHourlyRate(location: 'national' | 'london'): number {
  return location === 'london' ? DEFAULT_RATE_LONDON : DEFAULT_RATE_NATIONAL;
}

/** @deprecated Use getContractedHours. */
export function getFullTimeHours(location: 'national' | 'london'): number {
  return getContractedHours(location);
}

/** Derive hourly rate from annual salary (contracted hours × 52). */
export function hourlyFromAnnual(annualSalary: number, location: 'national' | 'london'): number {
  const hours = getContractedHours(location);
  return annualSalary / (hours * 52);
}

/** Parse "HH:mm" to minutes since midnight. */
function parseHM(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Hours worked from clock-in and clock-out.
 * Overnight (clock out < clock in) is supported. Optional unpaid break deducted.
 */
export function hoursFromClock(
  clockIn: string,
  clockOut: string,
  breakMinutes = 0
): number {
  const start = parseHM(clockIn);
  let end = parseHM(clockOut);
  if (end <= start) end += 24 * 60;
  const mins = Math.max(0, end - start - breakMinutes);
  return mins / 60;
}
