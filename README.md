# Royal Mail OT Check

A small web app to help Royal Mail staff **check for missing overtime**: compare the overtime you’re owed (from clock-in/clock-out) with the OT actually paid on your payslip.

## Features

- **Your setup**: Location (National 37h / London 36h), contracted hours, pay period (weeks), hourly rate (or derived from annual salary). **Saved automatically** in your browser so you don’t have to re‑enter it.
- **OT multipliers**: Mon–Sat 1.4× (CWU agreement); Sunday configurable (default 1.5×).
- **Hours worked**: Add shifts with **clock-in** and **clock-out** times (and optional unpaid break). Overnight shifts are supported. Each shift shows computed hours.
- **Actual OT paid**: Enter the OT amount from your payslip.
- **Missing OT**: Highlights any shortfall (expected vs actual) and approximates unpaid hours. OT-by-day breakdown when you use multiple shifts.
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

## Tech

- React 19 + TypeScript + Vite. No backend; setup is stored in `localStorage`.

## Disclaimer

For guidance only. Overtime rules can vary by contract and local agreements. If something doesn’t match your payslip, check with your manager or CWU rep.
