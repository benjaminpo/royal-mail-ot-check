/**
 * Royal Mail OT calculation logic.
 * Mon–Sat OT: 1.4× (CWU agreement). Sunday: configurable (often 1.5× or 2×).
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
  monSatMultiplier: number;
  sundayMultiplier: number;
  location: 'national' | 'london';
}

export interface OTResult {
  totalHoursWorked: number;
  contractedHoursInPeriod: number;
  overtimeHours: number;
  overtimeByDay: { date: string; dayOfWeek: DayOfWeek; hours: number; rate: number; pay: number }[];
  expectedOTPay: number;
  actualOTPaid: number;
  missingOT: number;
  missingOTHours: number;
  hasDiscrepancy: boolean;
}

const FULL_TIME_NATIONAL = 37;
const FULL_TIME_LONDON = 36;

function getMultiplier(dayOfWeek: DayOfWeek, settings: OTSettings): number {
  return dayOfWeek === 0 ? settings.sundayMultiplier : settings.monSatMultiplier;
}

/**
 * Compute expected OT for a pay period.
 * OT = hours worked in excess of contracted (prorated to period).
 * Allocate OT proportionally by day and apply day-specific rates (Mon–Sat vs Sun).
 */
export function calculateOT(
  entries: DayEntry[],
  settings: OTSettings,
  periodWeeks: number,
  actualOTPaid: number
): OTResult {
  const totalWorked = entries.reduce((s, e) => s + e.hoursWorked, 0);
  const contractedInPeriod = settings.contractedHoursPerWeek * periodWeeks;
  const otHours = Math.max(0, totalWorked - contractedInPeriod);

  const overtimeByDay: OTResult['overtimeByDay'] = [];
  let expectedOTPay = 0;

  if (otHours > 0 && totalWorked > 0) {
    for (const e of entries) {
      const fraction = e.hoursWorked / totalWorked;
      const dayOT = fraction * otHours;
      if (dayOT <= 0) continue;
      const mult = getMultiplier(e.dayOfWeek, settings);
      const pay = dayOT * settings.hourlyRate * mult;
      overtimeByDay.push({ date: e.date, dayOfWeek: e.dayOfWeek, hours: dayOT, rate: mult, pay });
      expectedOTPay += pay;
    }
  }

  const missingOT = Math.max(0, expectedOTPay - actualOTPaid);
  const avgMult =
    overtimeByDay.length > 0
      ? overtimeByDay.reduce((s, d) => s + d.rate * d.hours, 0) / otHours
      : settings.monSatMultiplier;
  const missingOTHours = avgMult > 0 ? missingOT / (settings.hourlyRate * avgMult) : 0;

  return {
    totalHoursWorked: totalWorked,
    contractedHoursInPeriod: contractedInPeriod,
    overtimeHours: otHours,
    overtimeByDay,
    expectedOTPay,
    actualOTPaid,
    missingOT,
    missingOTHours,
    hasDiscrepancy: missingOT > 0.01,
  };
}

export function getFullTimeHours(location: 'national' | 'london'): number {
  return location === 'london' ? FULL_TIME_LONDON : FULL_TIME_NATIONAL;
}

/** Derive hourly rate from annual salary (net conditioned hours × 52). */
export function hourlyFromAnnual(annualSalary: number, location: 'national' | 'london'): number {
  const net = getFullTimeHours(location);
  return annualSalary / (net * 52);
}

/** Parse "HH:mm" to minutes since midnight. */
function parseHM(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Hours worked from clock-in and clock-out.
 * Overnight (clock out &lt; clock in) is supported. Optional unpaid break deducted.
 */
export function hoursFromClock(
  clockIn: string,
  clockOut: string,
  breakMinutes = 0
): number {
  let start = parseHM(clockIn);
  let end = parseHM(clockOut);
  if (end <= start) end += 24 * 60;
  const mins = Math.max(0, end - start - breakMinutes);
  return mins / 60;
}
