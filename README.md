# Royal Mail OT Calculator

A small web app to help Royal Mail staff check for **missing overtime**: compare the overtime you’re owed (from hours worked) with the OT actually paid on your payslip.

## Features

- **Your setup**: Location (National 37h / London 36h), contracted hours, pay period (weeks), hourly rate (or derived from annual salary).
- **OT multipliers**: Mon–Sat 1.4× (CWU agreement); Sunday configurable (default 1.5×).
- **Hours worked**: Either **total only** (all OT treated as Mon–Sat) or **by day** (date + hours) for correct Mon–Sat vs Sunday rates.
- **Actual OT paid**: Enter the OT amount from your payslip.
- **Missing OT**: Highlights any shortfall (expected vs actual) and approximates unpaid hours.
- **Cut-off reminder**: Note about monthly paid staff, PSP cut-offs, and OT appearing on the next payslip.

## Run locally

```bash
npm install
npm run dev
```

Open the URL shown (e.g. `http://localhost:5173`).

## Build

```bash
npm run build
```

Output is in `dist/`. Serve with any static host.

## Disclaimer

For guidance only. Overtime rules can vary by contract and local agreements. If something doesn’t match your payslip, check with your manager or CWU rep.
