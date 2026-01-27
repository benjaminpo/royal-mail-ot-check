import { useState, useMemo, useEffect } from 'react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import {
  calculateOT,
  getContractedHours,
  getDefaultHourlyRate,
  hourlyFromAnnual,
  hoursFromClock,
  type DayEntry,
  type OTSettings,
  type OTResult,
} from './lib/otCalculations';
import './App.css';

const SETUP_KEY = 'royal-mail-ot-calculator-setup';

const DEFAULT_CLOCK_IN = '09:00';
const DEFAULT_CLOCK_OUT = '17:00';

function isValidTime(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  return /^\d{1,2}:\d{2}$/.test(s.trim());
}

type DayKey = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

const DAY_KEYS: DayKey[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/** getDay() 0=Sun, 1=Mon, .. 6=Sat → DayKey */
const DAY_KEY_BY_INDEX: DayKey[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

type DayTimes = Record<DayKey, { in: string; out: string }>;

/** Full-time duty: Mon–Fri 07:14–14:20, Sat 06:49–13:53, Sun no duty */
const FULLTIME_PRESET: DayTimes = {
  monday: { in: '07:14', out: '14:20' },
  tuesday: { in: '07:14', out: '14:20' },
  wednesday: { in: '07:14', out: '14:20' },
  thursday: { in: '07:14', out: '14:20' },
  friday: { in: '07:14', out: '14:20' },
  saturday: { in: '06:49', out: '13:53' },
  sunday: { in: '', out: '' },
};

/** Part-time duty: Mon&Tue 09:15–14:20, Wed&Thu 09:05–15:00, Fri 09:20–14:50, Sat 08:23–13:53, Sun 10:00–16:00 */
const PARTTIME_PRESET: DayTimes = {
  monday: { in: '09:15', out: '14:20' },
  tuesday: { in: '09:15', out: '14:20' },
  wednesday: { in: '09:05', out: '15:00' },
  thursday: { in: '09:05', out: '15:00' },
  friday: { in: '09:20', out: '14:50' },
  saturday: { in: '08:23', out: '13:53' },
  sunday: { in: '10:00', out: '16:00' },
};

const defaultDayTimes = PARTTIME_PRESET;

function dayTimesToFlat(d: DayTimes): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of DAY_KEYS) {
    out[`${k}ClockIn`] = d[k].in;
    out[`${k}ClockOut`] = d[k].out;
  }
  return out;
}

function flatToDayTimes(parsed: Record<string, unknown>, fallback?: { in: string; out: string }): DayTimes {
  const fb = fallback ?? { in: DEFAULT_CLOCK_IN, out: DEFAULT_CLOCK_OUT };
  return Object.fromEntries(
    DAY_KEYS.map((k) => {
      const rawIn = parsed[`${k}ClockIn`];
      const rawOut = parsed[`${k}ClockOut`];
      const inVal = rawIn === '' || rawIn === null || rawIn === undefined
        ? ''
        : (isValidTime(rawIn) ? (rawIn as string) : fb.in);
      const outVal = rawOut === '' || rawOut === null || rawOut === undefined
        ? ''
        : (isValidTime(rawOut) ? (rawOut as string) : fb.out);
      return [k, { in: inVal, out: outVal }];
    })
  ) as DayTimes;
}

type DutyType = 'fulltime' | 'parttime';

interface StoredSetup {
  location: 'national' | 'london';
  contractedHours: number;
  useAnnual: boolean;
  annualSalary: string;
  hourlyRate: string;
  periodWeeks: number;
  over40Mult: number;
  breakMinutes: number;
  dutyType: DutyType;
  mondayClockIn: string;
  mondayClockOut: string;
  tuesdayClockIn: string;
  tuesdayClockOut: string;
  wednesdayClockIn: string;
  wednesdayClockOut: string;
  thursdayClockIn: string;
  thursdayClockOut: string;
  fridayClockIn: string;
  fridayClockOut: string;
  saturdayClockIn: string;
  saturdayClockOut: string;
  sundayClockIn: string;
  sundayClockOut: string;
}

function loadSetup(): StoredSetup | null {
  try {
    const raw = localStorage.getItem(SETUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown> & { location?: string; contractedHours?: number; periodWeeks?: number };
    if (
      typeof parsed?.location !== 'string' ||
      typeof parsed?.contractedHours !== 'number' ||
      typeof parsed?.periodWeeks !== 'number'
    )
      return null;
    if (parsed.location !== 'national' && parsed.location !== 'london') return null;
    const over40 = typeof parsed.over40Mult === 'number'
      ? Math.max(1, Math.min(3, parsed.over40Mult))
      : 1.25;
    const breakMins = typeof parsed.breakMinutes === 'number'
      ? Math.max(0, Math.min(480, parsed.breakMinutes))
      : 15;
    const dutyType: DutyType = parsed.dutyType === 'fulltime' ? 'fulltime' : 'parttime';
    const monSatFallback = { in: isValidTime(parsed.standardClockIn) ? parsed.standardClockIn as string : DEFAULT_CLOCK_IN, out: isValidTime(parsed.standardClockOut) ? parsed.standardClockOut as string : DEFAULT_CLOCK_OUT };
    const dayTimes = flatToDayTimes(parsed, monSatFallback);
    const loc = parsed.location as 'national' | 'london';
    const savedRate = typeof parsed.hourlyRate === 'string' ? parsed.hourlyRate : '';
    const hourlyRate = savedRate.trim()
      ? savedRate
      : String(getDefaultHourlyRate(loc));
    return {
      location: loc,
      contractedHours: Math.max(1, Math.min(60, parsed.contractedHours)),
      useAnnual: Boolean(parsed.useAnnual),
      annualSalary: typeof parsed.annualSalary === 'string' ? parsed.annualSalary : '',
      hourlyRate,
      periodWeeks: Math.max(0.25, Math.min(52, parsed.periodWeeks)),
      over40Mult: over40,
      breakMinutes: breakMins,
      dutyType,
      ...dayTimesToFlat(dayTimes),
    } as StoredSetup;
  } catch {
    return null;
  }
}

function saveSetup(s: StoredSetup) {
  try {
    localStorage.setItem(SETUP_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

type DayOfWeek = 0 | 1 | 2 | 3 | 4 | 5 | 6;

function getDayOfWeek(dateStr: string): DayOfWeek {
  const d = new Date(dateStr + 'T12:00:00');
  return d.getDay() as DayOfWeek;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface ShiftEntry {
  date: string;
  clockIn: string;
  clockOut: string;
  breakMinutes: number;
}

function Results({ result }: { result: OTResult }) {
  return (
    <section className="results" aria-labelledby="results-heading">
      <h2 id="results-heading">Results</h2>
      <div className="results-grid">
        <div className="result-card">
          <span className="result-label">Total hours worked</span>
          <span className="result-value">{result.totalHoursWorked.toFixed(1)}</span>
        </div>
        <div className="result-card">
          <span className="result-label">Contracted (period)</span>
          <span className="result-value">{result.contractedHoursInPeriod.toFixed(1)}</span>
        </div>
        <div className="result-card">
          <span className="result-label">Overtime hours</span>
          <span className="result-value">{result.overtimeHours.toFixed(1)}</span>
        </div>
        <div className="result-card highlight">
          <span className="result-label">Expected OT pay</span>
          <span className="result-value">£{result.expectedOTPay.toFixed(2)}</span>
        </div>
        <div className="result-card">
          <span className="result-label">Actual OT paid</span>
          <span className="result-value">£{result.actualOTPaid.toFixed(2)}</span>
        </div>
      </div>

      {result.hasDiscrepancy ? (
        <div className="missing-alert" role="alert">
          <h3>Missing overtime detected</h3>
          <p className="missing-amount">£{result.missingOT.toFixed(2)}</p>
          <p className="missing-detail">
            ~{result.missingOTHours.toFixed(1)} hours at your OT rate may not have been paid.
            Check your submitted timecards and payslip cut-off dates, then raise with your manager
            or HR if needed.
          </p>
        </div>
      ) : result.overtimeHours > 0 && result.actualOTPaid >= result.expectedOTPay - 0.01 ? (
        <div className="ok-message">
          No missing OT detected. Expected and actual OT align within rounding.
        </div>
      ) : result.overtimeHours === 0 ? (
        <div className="ok-message">No overtime in this period.</div>
      ) : null}

      {(result.otPlainHours > 0 || result.otEnhancedHours > 0) && (
        <div className="breakdown">
          <h3>OT breakdown</h3>
          <p className="breakdown-summary">
            {result.otPlainHours > 0 && (
              <span>{result.otPlainHours.toFixed(1)}h at 1× = £{result.otPlainPay.toFixed(2)}</span>
            )}
            {result.otPlainHours > 0 && result.otEnhancedHours > 0 && ' · '}
            {result.otEnhancedHours > 0 && (
              <span>{result.otEnhancedHours.toFixed(1)}h at {result.over40Multiplier}× = £{result.otEnhancedPay.toFixed(2)}</span>
            )}
          </p>
          {result.overtimeByDay.length > 0 && (
            <ul>
              {result.overtimeByDay.map((d) => (
                <li key={d.date}>
                  {d.date} ({DAY_NAMES[d.dayOfWeek]}) — {d.hours.toFixed(2)}h = £{d.pay.toFixed(2)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

const defaultSetup = {
  location: 'national',
  contractedHours: getContractedHours('national'),
  useAnnual: false,
  annualSalary: '',
  hourlyRate: String(getDefaultHourlyRate('national')),
  periodWeeks: 1,
  over40Mult: 1.25,
  breakMinutes: 15,
  dutyType: 'parttime' as DutyType,
  ...dayTimesToFlat(defaultDayTimes),
} as StoredSetup;

function App() {
  const [location, setLocation] = useState<'national' | 'london'>(() => loadSetup()?.location ?? defaultSetup.location);
  const [contractedHours, setContractedHours] = useState(() => loadSetup()?.contractedHours ?? defaultSetup.contractedHours);
  const [useAnnual, setUseAnnual] = useState(() => loadSetup()?.useAnnual ?? defaultSetup.useAnnual);
  const [annualSalary, setAnnualSalary] = useState(() => loadSetup()?.annualSalary ?? defaultSetup.annualSalary);
  const [hourlyRate, setHourlyRate] = useState(() => loadSetup()?.hourlyRate ?? defaultSetup.hourlyRate);
  const [periodWeeks, setPeriodWeeks] = useState(() => loadSetup()?.periodWeeks ?? defaultSetup.periodWeeks);
  const [over40Mult, setOver40Mult] = useState(() => loadSetup()?.over40Mult ?? defaultSetup.over40Mult);
  const [breakMinutes, setBreakMinutes] = useState(() => loadSetup()?.breakMinutes ?? defaultSetup.breakMinutes);
  const [dutyType, setDutyType] = useState<DutyType>(() => loadSetup()?.dutyType ?? defaultSetup.dutyType);
  const [dayTimes, setDayTimes] = useState<DayTimes>(() => {
    const s = loadSetup();
    return s ? flatToDayTimes(s as unknown as Record<string, unknown>) : defaultDayTimes;
  });
  const [shifts, setShifts] = useState<ShiftEntry[]>([]);
  const [newDate, setNewDate] = useState('');
  const [newClockIn, setNewClockIn] = useState(PARTTIME_PRESET.monday.in);
  const [newClockOut, setNewClockOut] = useState(PARTTIME_PRESET.monday.out);
  const [newBreakMinutes, setNewBreakMinutes] = useState('');
  const [actualOTPaid, setActualOTPaid] = useState('');

  useEffect(() => {
    saveSetup({
      location,
      contractedHours,
      useAnnual,
      annualSalary,
      hourlyRate,
      periodWeeks,
      over40Mult,
      breakMinutes,
      dutyType,
      ...dayTimesToFlat(dayTimes),
    } as StoredSetup);
  }, [location, contractedHours, useAnnual, annualSalary, hourlyRate, periodWeeks, over40Mult, breakMinutes, dutyType, dayTimes]);

  const hourly = useMemo(() => {
    if (useAnnual && annualSalary) {
      const n = parseFloat(annualSalary);
      return !isNaN(n) ? hourlyFromAnnual(n, location) : 0;
    }
    const n = parseFloat(hourlyRate);
    return !isNaN(n) ? n : 0;
  }, [useAnnual, annualSalary, hourlyRate, location]);

  const settings: OTSettings = useMemo(
    () => ({
      contractedHoursPerWeek: contractedHours,
      hourlyRate: hourly,
      over40Multiplier: over40Mult,
      location,
    }),
    [contractedHours, hourly, over40Mult, location]
  );

  const dayEntries = useMemo((): DayEntry[] => {
    return shifts
      .map((s) => {
        const breakMins = Math.max(0, parseInt(s.breakMinutes.toString(), 10) || 0);
        const h = hoursFromClock(s.clockIn, s.clockOut, breakMins);
        if (h <= 0) return null;
        return {
          date: s.date,
          hoursWorked: h,
          dayOfWeek: getDayOfWeek(s.date),
        };
      })
      .filter((e): e is DayEntry => e != null);
  }, [shifts]);

  const result: OTResult | null = useMemo(() => {
    const actual = parseFloat(actualOTPaid);
    const paid = isNaN(actual) ? 0 : actual;
    if (dayEntries.length === 0 || hourly <= 0) return null;
    return calculateOT(dayEntries, settings, periodWeeks, paid);
  }, [dayEntries, settings, periodWeeks, actualOTPaid, hourly]);

  const addShift = () => {
    if (!newDate || !newClockIn || !newClockOut) return;
    const breakMins = newBreakMinutes === '' ? breakMinutes : Math.max(0, parseInt(newBreakMinutes, 10) || 0);
    const h = hoursFromClock(newClockIn, newClockOut, breakMins);
    if (h <= 0) return;
    setShifts((prev) => [
      ...prev,
      {
        date: newDate,
        clockIn: newClockIn,
        clockOut: newClockOut,
        breakMinutes: breakMins,
      },
    ]);
    setNewDate('');
    setNewClockIn(dayTimes.monday.in);
    setNewClockOut(dayTimes.monday.out);
    setNewBreakMinutes('');
  };

  const removeShift = (i: number) => {
    setShifts((prev) => prev.filter((_, idx) => idx !== i));
  };

  return (
    <div className="app">
      <header className="header">
        <h1>Royal Mail OT Check</h1>
        <p className="tagline">Check for missing overtime</p>
      </header>

      <div className="cutoff-note">
        <strong>Monthly paid staff:</strong> OT must be submitted on PSP before the cut-off (usually
        a few days after pay cut-off). OT after cut-off appears on the next month’s payslip.
      </div>

      <main className="main">
        <section className="settings">
          <h2>Your setup</h2>
          <div className="form-grid">
            <label>
              <span>Location</span>
              <select
                value={location}
                onChange={(e) => {
                  const v = e.target.value as 'national' | 'london';
                  setLocation(v);
                  setContractedHours(getContractedHours(v));
                  setHourlyRate(String(getDefaultHourlyRate(v)));
                }}
              >
                <option value="national">National (35h, £13.06)</option>
                <option value="london">London (30h, £15.50)</option>
              </select>
            </label>
            <label>
              <span>Contracted hours/week</span>
              <input
                type="number"
                min={1}
                max={60}
                step={0.5}
                value={contractedHours}
                onChange={(e) => setContractedHours(parseFloat(e.target.value) || 0)}
              />
            </label>
            <label>
              <span>Pay period (weeks)</span>
              <input
                type="number"
                min={0.25}
                max={52}
                step={0.25}
                value={periodWeeks}
                onChange={(e) => setPeriodWeeks(parseFloat(e.target.value) || 1)}
              />
            </label>
            <label>
              <span>Default break (mins)</span>
              <input
                type="number"
                min={0}
                max={480}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Math.max(0, Math.min(480, parseInt(e.target.value, 10) || 0)))}
                aria-label="Default unpaid break minutes per shift"
              />
            </label>
          </div>

          <div className="duty-type-section">
            <label>
              <span>Duty type</span>
              <select
                value={dutyType}
                onChange={(e) => {
                  const v = e.target.value as DutyType;
                  setDutyType(v);
                  setDayTimes(v === 'parttime' ? PARTTIME_PRESET : FULLTIME_PRESET);
                }}
                aria-label="Full-time or part-time duty presets"
              >
                <option value="fulltime">Full-time (Mon–Fri 07:14–14:20, Sat 06:49–13:53, Sun no duty)</option>
                <option value="parttime">Part-time (varies by day)</option>
              </select>
            </label>
          </div>

          <div className="day-times-section">
            <h3>Standard times by day</h3>
            <p className="day-times-hint">Clock in / out used when you add a shift on that day. Pick a duty type above to apply a preset, or edit per day.</p>
            <div className="day-times-grid">
              {DAY_KEYS.map((day) => {
                const noDuty = dayTimes[day].in === '' && dayTimes[day].out === '';
                return (
                  <div key={day} className="day-time-row">
                    <span className="day-time-label">{day.charAt(0).toUpperCase() + day.slice(1)}</span>
                    {noDuty ? (
                      <span className="day-time-no-duty">No duty</span>
                    ) : (
                      <>
                        <input
                          type="time"
                          value={dayTimes[day].in}
                          onChange={(e) => setDayTimes((prev) => ({ ...prev, [day]: { ...prev[day], in: e.target.value } }))}
                          aria-label={`${day} clock in`}
                        />
                        <input
                          type="time"
                          value={dayTimes[day].out}
                          onChange={(e) => setDayTimes((prev) => ({ ...prev, [day]: { ...prev[day], out: e.target.value } }))}
                          aria-label={`${day} clock out`}
                        />
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rate-section">
            <label className="checkbox">
              <input
                type="checkbox"
                checked={useAnnual}
                onChange={(e) => setUseAnnual(e.target.checked)}
              />
              Use annual salary to work out hourly rate
            </label>
            {useAnnual ? (
              <label>
                <span>Annual salary (£)</span>
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={annualSalary}
                  onChange={(e) => setAnnualSalary(e.target.value)}
                  placeholder="e.g. 32000"
                />
              </label>
            ) : (
              <label>
                <span>Hourly rate (£)</span>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  placeholder="e.g. 14.50"
                />
              </label>
            )}
            {hourly > 0 && (
              <p className="derived">Effective hourly rate: £{hourly.toFixed(2)}</p>
            )}
          </div>

          <div className="ot-rates">
            <h3>OT multipliers</h3>
            <p className="ot-rates-hint">Enhanced rate for hours over 40 per week</p>
            <div className="form-grid">
              <label>
                <span>Over 40h/week (×)</span>
                <input
                  type="number"
                  min={1}
                  max={3}
                  step={0.05}
                  value={over40Mult}
                  onChange={(e) => setOver40Mult(parseFloat(e.target.value) || 1.25)}
                />
              </label>
            </div>
          </div>
        </section>

        <section className="hours-section">
          <h2>Hours worked</h2>
          <p className="hours-hint">Add each shift; clock-in/out use that day’s standard times. Override as needed. Break uses your default. Overnight shifts supported.</p>
          <div className="add-shift">
            <label>
              <span>Date</span>
              <DatePicker
                selected={newDate ? new Date(newDate + 'T12:00:00') : null}
                onChange={(d: Date | null) => {
                if (!d) {
                  setNewDate('');
                  setNewClockIn(dayTimes.monday.in);
                  setNewClockOut(dayTimes.monday.out);
                  return;
                }
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                setNewDate(`${y}-${m}-${day}`);
                const key = DAY_KEY_BY_INDEX[d.getDay()];
                setNewClockIn(dayTimes[key].in);
                setNewClockOut(dayTimes[key].out);
              }}
                dateFormat="dd/MM/yyyy"
                placeholderText="Pick date"
                showIcon
                toggleCalendarOnIconClick
                className="date-picker-input"
                aria-label="Date"
              />
            </label>
            <label>
              <span>Clock in</span>
              <input
                type="time"
                value={newClockIn}
                onChange={(e) => setNewClockIn(e.target.value)}
                aria-label="Clock in"
              />
            </label>
            <label>
              <span>Clock out</span>
              <input
                type="time"
                value={newClockOut}
                onChange={(e) => setNewClockOut(e.target.value)}
                aria-label="Clock out"
              />
            </label>
            <label>
              <span>Break (mins)</span>
              <input
                type="number"
                min={0}
                max={480}
                placeholder={breakMinutes > 0 ? `Default ${breakMinutes}` : '0'}
                value={newBreakMinutes}
                onChange={(e) => setNewBreakMinutes(e.target.value)}
                aria-label="Unpaid break minutes (optional override)"
              />
            </label>
            <button type="button" className="add-shift-btn" onClick={addShift}>
              Add shift
            </button>
          </div>
          <ul className="shifts-list">
            {shifts.map((s, i) => {
              const breakMins = Math.max(0, parseInt(s.breakMinutes.toString(), 10) || 0);
              const h = hoursFromClock(s.clockIn, s.clockOut, breakMins);
              return (
                <li key={`${s.date}-${s.clockIn}-${i}`}>
                  <span className="shift-date">{s.date} ({DAY_NAMES[getDayOfWeek(s.date)]})</span>
                  <span className="shift-times">{s.clockIn} → {s.clockOut}</span>
                  {breakMins > 0 && <span className="shift-break">−{breakMins}m break</span>}
                  <span className="shift-hours">{h.toFixed(2)}h</span>
                  <button type="button" onClick={() => removeShift(i)} aria-label="Remove shift">
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="actual-section">
          <label>
            <span>Actual OT paid this period (£)</span>
            <input
              type="number"
              min={0}
              step={0.01}
              value={actualOTPaid}
              onChange={(e) => setActualOTPaid(e.target.value)}
              placeholder="From your payslip"
            />
          </label>
        </section>

        {result && <Results result={result} />}
      </main>

      <footer className="footer">
        <p>
          For guidance only. OT rules can vary by contract. Refer to your manager or CWU rep if
          unsure.
        </p>
      </footer>
    </div>
  );
}

export default App;
