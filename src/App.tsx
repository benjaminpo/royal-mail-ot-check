import { useState, useMemo, useEffect } from 'react';
import {
  calculateOT,
  getFullTimeHours,
  hourlyFromAnnual,
  hoursFromClock,
  type DayEntry,
  type OTSettings,
  type OTResult,
} from './lib/otCalculations';
import './App.css';

const SETUP_KEY = 'royal-mail-ot-calculator-setup';

interface StoredSetup {
  location: 'national' | 'london';
  contractedHours: number;
  useAnnual: boolean;
  annualSalary: string;
  hourlyRate: string;
  periodWeeks: number;
  monSatMult: number;
  sundayMult: number;
}

function loadSetup(): StoredSetup | null {
  try {
    const raw = localStorage.getItem(SETUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSetup;
    if (
      typeof parsed?.location !== 'string' ||
      typeof parsed?.contractedHours !== 'number' ||
      typeof parsed?.periodWeeks !== 'number' ||
      typeof parsed?.monSatMult !== 'number' ||
      typeof parsed?.sundayMult !== 'number'
    )
      return null;
    if (parsed.location !== 'national' && parsed.location !== 'london') return null;
    return {
      location: parsed.location,
      contractedHours: Math.max(1, Math.min(60, parsed.contractedHours)),
      useAnnual: Boolean(parsed.useAnnual),
      annualSalary: typeof parsed.annualSalary === 'string' ? parsed.annualSalary : '',
      hourlyRate: typeof parsed.hourlyRate === 'string' ? parsed.hourlyRate : '',
      periodWeeks: Math.max(0.25, Math.min(52, parsed.periodWeeks)),
      monSatMult: Math.max(1, Math.min(3, parsed.monSatMult)),
      sundayMult: Math.max(1, Math.min(3, parsed.sundayMult)),
    };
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

      {result.overtimeByDay.length > 0 && (
        <div className="breakdown">
          <h3>OT by day</h3>
          <ul>
            {result.overtimeByDay.map((d) => (
              <li key={d.date}>
                {d.date} ({DAY_NAMES[d.dayOfWeek]}) — {d.hours.toFixed(2)}h × {d.rate} = £
                {d.pay.toFixed(2)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const defaultSetup: StoredSetup = {
  location: 'national',
  contractedHours: getFullTimeHours('national'),
  useAnnual: false,
  annualSalary: '',
  hourlyRate: '',
  periodWeeks: 1,
  monSatMult: 1.4,
  sundayMult: 1.5,
};

function App() {
  const [location, setLocation] = useState<'national' | 'london'>(() => loadSetup()?.location ?? defaultSetup.location);
  const [contractedHours, setContractedHours] = useState(() => loadSetup()?.contractedHours ?? defaultSetup.contractedHours);
  const [useAnnual, setUseAnnual] = useState(() => loadSetup()?.useAnnual ?? defaultSetup.useAnnual);
  const [annualSalary, setAnnualSalary] = useState(() => loadSetup()?.annualSalary ?? defaultSetup.annualSalary);
  const [hourlyRate, setHourlyRate] = useState(() => loadSetup()?.hourlyRate ?? defaultSetup.hourlyRate);
  const [periodWeeks, setPeriodWeeks] = useState(() => loadSetup()?.periodWeeks ?? defaultSetup.periodWeeks);
  const [monSatMult, setMonSatMult] = useState(() => loadSetup()?.monSatMult ?? defaultSetup.monSatMult);
  const [sundayMult, setSundayMult] = useState(() => loadSetup()?.sundayMult ?? defaultSetup.sundayMult);
  const [shifts, setShifts] = useState<ShiftEntry[]>([]);
  const [newDate, setNewDate] = useState('');
  const [newClockIn, setNewClockIn] = useState('09:00');
  const [newClockOut, setNewClockOut] = useState('17:00');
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
      monSatMult,
      sundayMult,
    });
  }, [location, contractedHours, useAnnual, annualSalary, hourlyRate, periodWeeks, monSatMult, sundayMult]);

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
      monSatMultiplier: monSatMult,
      sundayMultiplier: sundayMult,
      location,
    }),
    [contractedHours, hourly, monSatMult, sundayMult, location]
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
    const breakMins = Math.max(0, parseInt(newBreakMinutes, 10) || 0);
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
    setNewClockIn('09:00');
    setNewClockOut('17:00');
    setNewBreakMinutes('');
  };

  const removeShift = (i: number) => {
    setShifts((prev) => prev.filter((_, idx) => idx !== i));
  };

  return (
    <div className="app">
      <header className="header">
        <h1>Royal Mail OT Calculator</h1>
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
                  setContractedHours(getFullTimeHours(v));
                }}
              >
                <option value="national">National (37h)</option>
                <option value="london">London (36h)</option>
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

          <details className="ot-rates">
            <summary>OT multipliers (Mon–Sat 1.4×, Sun configurable)</summary>
            <div className="form-grid">
              <label>
                <span>Mon–Sat</span>
                <input
                  type="number"
                  min={1}
                  max={3}
                  step={0.1}
                  value={monSatMult}
                  onChange={(e) => setMonSatMult(parseFloat(e.target.value) || 1.4)}
                />
              </label>
              <label>
                <span>Sunday</span>
                <input
                  type="number"
                  min={1}
                  max={3}
                  step={0.1}
                  value={sundayMult}
                  onChange={(e) => setSundayMult(parseFloat(e.target.value) || 1.5)}
                />
              </label>
            </div>
          </details>
        </section>

        <section className="hours-section">
          <h2>Hours worked</h2>
          <p className="hours-hint">Add each shift with clock-in and clock-out. Overnight shifts are supported.</p>
          <div className="add-shift">
            <label>
              <span>Date</span>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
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
                placeholder="0"
                value={newBreakMinutes}
                onChange={(e) => setNewBreakMinutes(e.target.value)}
                aria-label="Unpaid break minutes"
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
