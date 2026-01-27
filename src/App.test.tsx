/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

describe('App', () => {
  beforeEach(() => {
    vi.spyOn(Storage.prototype, 'getItem').mockReturnValue(null);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {});
  });

  it('renders the main heading and tagline', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name: /Royal Mail OT Check/i })).toBeInTheDocument();
    expect(screen.getByText(/Check for missing overtime/i)).toBeInTheDocument();
  });

  it('renders Your setup and Hours worked sections', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 2, name: 'Your setup' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Hours worked' })).toBeInTheDocument();
  });

  it('does not show Results section when there are no shifts', () => {
    render(<App />);
    expect(screen.queryByRole('heading', { name: 'Results' })).not.toBeInTheDocument();
  });

  it('shows location select with National and London options', () => {
    render(<App />);
    const select = screen.getByRole('combobox', { name: /location/i });
    expect(select).toBeInTheDocument();
    expect(within(select).getByRole('option', { name: /National.*35h/i })).toBeInTheDocument();
    expect(within(select).getByRole('option', { name: /London.*30h/i })).toBeInTheDocument();
  });

  it('defaults to London and contracted 30h', () => {
    render(<App />);
    const locationSelect = screen.getByRole('combobox', { name: /location/i });
    expect(locationSelect).toHaveValue('london');
    const contractedInput = screen.getByLabelText(/Contracted hours\/week/i);
    expect(contractedInput).toHaveValue(30);
  });

  it('updates contracted hours when switching to National', async () => {
    const user = userEvent.setup();
    render(<App />);
    const locationSelect = screen.getByRole('combobox', { name: /location/i });
    await user.selectOptions(locationSelect, 'national');
    const contractedInput = screen.getByLabelText(/Contracted hours\/week/i);
    expect(contractedInput).toHaveValue(35);
  });

  it('renders Actual OT paid input', () => {
    render(<App />);
    expect(screen.getByLabelText(/Actual OT paid this period/i)).toBeInTheDocument();
  });

  it('renders cutoff note for monthly paid staff', () => {
    render(<App />);
    expect(screen.getByText(/Monthly paid staff/i)).toBeInTheDocument();
    expect(screen.getByText(/PSP before the cut-off/i)).toBeInTheDocument();
  });

  it('persists to localStorage when state changes', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const user = userEvent.setup();
    render(<App />);
    await user.selectOptions(screen.getByRole('combobox', { name: /location/i }), 'national');
    expect(setItem).toHaveBeenCalledWith(
      'royal-mail-ot-calculator-setup',
      expect.stringContaining('"location":"national"')
    );
  });

  it('shows Results section when localStorage has saved shifts', () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [
        { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
      ],
      actualOTPaid: '0',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Results' })).toBeInTheDocument();
    expect(screen.getByText(/Total hours worked/i)).toBeInTheDocument();
  });

  it('shows Missing overtime detected when OT expected but actual paid is zero', () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [
        { date: '2025-01-06', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-07', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-08', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-09', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-10', clockIn: '07:00', clockOut: '12:00', breakMinutes: 0 },
      ],
      actualOTPaid: '0',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    render(<App />);
    expect(screen.getByRole('alert')).toHaveTextContent(/Missing overtime detected/i);
    expect(screen.getByText(/may not have been paid/i)).toBeInTheDocument();
  });

  it('shows No overtime in this period when worked equals contracted', () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [
        { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-07', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-08', clockIn: '09:00', clockOut: '16:00', breakMinutes: 0 },
      ],
      actualOTPaid: '0',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    render(<App />);
    expect(screen.getByText(/No overtime in this period/i)).toBeInTheDocument();
  });

  it('switching duty type to Full-time shows No duty for Sunday', async () => {
    const user = userEvent.setup();
    render(<App />);
    const dutySelect = screen.getByRole('combobox', { name: /Full-time or part-time duty presets/i });
    await user.selectOptions(dutySelect, 'fulltime');
    expect(screen.getByText('No duty')).toBeInTheDocument();
  });

  it('renders Standard times by day and Over 40h/week multiplier inputs', () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 3, name: 'Standard times by day' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'OT multipliers' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Over 40h\/week/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Over 40h\/week/i)).toHaveValue(1.25);
  });

  it('renders footer guidance', () => {
    render(<App />);
    expect(screen.getByText(/For guidance only/i)).toBeInTheDocument();
    expect(screen.getByText(/CWU rep/i)).toBeInTheDocument();
  });

  it('typing in Actual OT paid updates the field', async () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [{ date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 }],
      actualOTPaid: '0',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    const user = userEvent.setup();
    render(<App />);
    const input = screen.getByLabelText(/Actual OT paid this period/i);
    await user.clear(input);
    await user.type(input, '50');
    expect(input).toHaveValue(50);
  });

  it('remove shift removes the shift from the list', async () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [
        { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-07', clockIn: '09:00', clockOut: '17:00', breakMinutes: 0 },
      ],
      actualOTPaid: '0',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    const user = userEvent.setup();
    render(<App />);
    const removeButtons = screen.getAllByRole('button', { name: 'Remove shift' });
    expect(removeButtons).toHaveLength(2);
    await user.click(removeButtons[0]);
    expect(screen.getAllByRole('button', { name: 'Remove shift' })).toHaveLength(1);
    expect(screen.getByText(/2025-01-07/)).toBeInTheDocument();
  });

  it('Use annual salary checkbox toggles to annual salary input', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByPlaceholderText(/e.g. 14.50/i)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Use annual salary/i }));
    expect(screen.getByPlaceholderText(/e.g. 32000/i)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText(/e.g. 14.50/i)).not.toBeInTheDocument();
  });

  it('default break minutes and pay period inputs are present with expected defaults', () => {
    render(<App />);
    const breakInput = screen.getByLabelText(/Default unpaid break minutes per shift/i);
    const periodInput = screen.getByLabelText(/Pay period \(weeks\)/i);
    expect(breakInput).toHaveValue(15);
    expect(periodInput).toHaveValue(1);
  });

  it('pay period input accepts a new value', async () => {
    const user = userEvent.setup();
    render(<App />);
    const periodInput = screen.getByLabelText(/Pay period \(weeks\)/i);
    await user.tripleClick(periodInput);
    await user.keyboard('2');
    expect(periodInput).toHaveValue(2);
  });

  it('shows No missing OT detected when actual paid meets expected', () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [
        { date: '2025-01-06', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-07', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-08', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-09', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-10', clockIn: '07:00', clockOut: '12:00', breakMinutes: 0 },
      ],
      actualOTPaid: '147',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    render(<App />);
    expect(screen.getByText(/No missing OT detected/i)).toBeInTheDocument();
    expect(screen.getByText(/Expected and actual OT align/i)).toBeInTheDocument();
  });

  it('shows OT breakdown when there is overtime', () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [
        { date: '2025-01-06', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-07', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-08', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-09', clockIn: '07:00', clockOut: '17:00', breakMinutes: 0 },
        { date: '2025-01-10', clockIn: '07:00', clockOut: '12:00', breakMinutes: 0 },
      ],
      actualOTPaid: '0',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    render(<App />);
    expect(screen.getByRole('heading', { name: 'OT breakdown' })).toBeInTheDocument();
    expect(screen.getByText(/at 1×/)).toBeInTheDocument();
  });

  it('shows effective hourly rate when hourly rate is set', () => {
    render(<App />);
    expect(screen.getByText(/Effective hourly rate: £15.50/)).toBeInTheDocument();
  });

  it('editing contracted hours updates the value', async () => {
    const user = userEvent.setup();
    render(<App />);
    const contractedInput = screen.getByLabelText(/Contracted hours\/week/i);
    await user.tripleClick(contractedInput);
    await user.keyboard('30');
    expect(contractedInput).toHaveValue(30);
  });

  it('editing default break minutes updates the value', async () => {
    const user = userEvent.setup();
    render(<App />);
    const breakInput = screen.getByLabelText(/Default unpaid break minutes per shift/i);
    await user.tripleClick(breakInput);
    await user.keyboard('30');
    expect(breakInput).toHaveValue(30);
  });

  it('editing Over 40h multiplier updates the value', async () => {
    const user = userEvent.setup();
    render(<App />);
    const multInput = screen.getByLabelText(/Over 40h\/week/i);
    await user.tripleClick(multInput);
    await user.keyboard('1.5');
    expect(multInput).toHaveValue(1.5);
  });

  it('restores fulltime duty type from localStorage', () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      dutyType: 'fulltime',
      shifts: [],
      actualOTPaid: '',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    render(<App />);
    const dutySelect = screen.getByRole('combobox', { name: /Full-time or part-time duty presets/i });
    expect(dutySelect).toHaveValue('fulltime');
  });

  it('shift list shows date, times and hours for each saved shift', () => {
    const saved = {
      location: 'national',
      contractedHours: 35,
      periodWeeks: 1,
      shifts: [
        { date: '2025-01-06', clockIn: '09:00', clockOut: '17:00', breakMinutes: 15 },
      ],
      actualOTPaid: '0',
    };
    vi.mocked(Storage.prototype.getItem).mockReturnValue(JSON.stringify(saved));
    render(<App />);
    expect(screen.getByText(/2025-01-06/)).toBeInTheDocument();
    expect(screen.getByText(/09:00 → 17:00/)).toBeInTheDocument();
    expect(screen.getByText(/7.75h/)).toBeInTheDocument();
    expect(screen.getByText(/−15m break/)).toBeInTheDocument();
  });

  it('add-shift section has Date, Clock in, Clock out, Break and Add shift button', () => {
    render(<App />);
    expect(screen.getByLabelText('Date')).toBeInTheDocument();
    expect(screen.getByLabelText('Clock in')).toBeInTheDocument();
    expect(screen.getByLabelText('Clock out')).toBeInTheDocument();
    expect(screen.getByLabelText(/Unpaid break minutes \(optional override\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add shift' })).toBeInTheDocument();
  });

  it('switching back to Part-time shows Monday times in standard times', async () => {
    const user = userEvent.setup();
    render(<App />);
    const dutySelect = screen.getByRole('combobox', { name: /Full-time or part-time duty presets/i });
    await user.selectOptions(dutySelect, 'fulltime');
    await user.selectOptions(dutySelect, 'parttime');
    const mondayClockIn = screen.getByLabelText(/monday clock in/i);
    expect(mondayClockIn).toHaveValue('09:15');
  });
});
