# Royal Mail OT Check

A small web app to help Royal Mail staff **check for missing overtime**: compare the overtime you’re owed (from clock-in/clock-out) with the OT actually paid on your payslip.

## Features

- **Your setup** (saved in your browser):
  - **Location**: National (35h, £13.06/hr) or London (30h, £15.50/hr), contracted hours, pay period (weeks).
  - **Default break**: 15 minutes (or your own). Used when adding shifts unless you override.
  - **Duty type**: **Part-time** (default) or **Full-time**. Part-time: Mon&Tue 09:15–14:20, Wed&Thu 09:05–15:00, Fri 09:20–14:50, Sat 08:23–13:53, Sun 10:00–16:00. Full-time: Mon–Fri 07:14–14:20, Sat 06:49–13:53, Sun no duty. Picking one fills “Standard times by day”; you can still edit per day.
  - **Standard times by day**: Clock in/out for each weekday. Full-time Sunday can be left as “No duty.”
  - **Pay**: Hourly rate or annual salary (to derive it), plus OT multiplier for hours **over 40/week** (default ×1.25).
- **Hours worked**: Add shifts with **date** (calendar picker), **clock in/out** (pre-filled from that day’s standard times), and **break** (uses default or override). Overnight shifts supported.
- **Actual OT paid**: Enter the OT amount from your payslip.
- **Missing OT**: Shows expected vs actual OT and highlights any shortfall, with an OT-by-day breakdown when you have multiple shifts.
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

## Test

```bash
npm run test
```

Runs unit tests (Vitest) for the OT calculation logic: contracted hours, default rates, `hoursFromClock`, and `calculateOT` (plain vs enhanced OT, missing-OT detection, prorated periods). Use `npm run test:watch` for watch mode. Run `npm run test:coverage` for a coverage report (v8); output goes to the terminal and to `coverage/index.html`.

## Tech

- React 19 + TypeScript + Vite. No backend; setup is stored in `localStorage`.

## Disclaimer

For guidance only. Overtime rules can vary by contract and local agreements. If something doesn’t match your payslip, check with your manager or CWU rep.
