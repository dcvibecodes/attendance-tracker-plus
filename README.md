# Attendance Tracker+

A lightweight web-based attendance tracking application for managing teams, tracking daily attendance, and monitoring attrition. Built with vanilla JavaScript — no frameworks, no database, just JSON files.

## Features

- **Attendance Grid** — Daily attendance entry with autocomplete codes, batch fill, and inline comments
- **Employee Management** — Add, edit, delete employees with batch operations and Excel export
- **Manager Alerts** — Highlights unfilled attendance cells per manager for accountability
- **Reports** — Monthly summaries and absence reports with Excel download
- **Attrition Tracking** — Yearly attrition rates, monthly breakdowns, departed employee details with Excel export
- **Settings** — Configurable attendance codes (max 15), employee statuses, managers, and resignation reasons. All changes auto-save
- **Inactive Period Handling** — Cells before DOJ and after resignation are auto-filled with "NA" and locked from editing

## Quick Start

```bash
git clone https://github.com/YOUR_USERNAME/attendance-tracker-plus.git
cd attendance-tracker-plus
npm install
node server.js
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Auto-Generated Demo Data

On first run, if no attendance data exists, the app automatically generates dummy attendance for the **current month**:

- Saturdays and Sundays → WO (Week Off)
- Common holidays → Holiday
- ~10% random absences (PTO, UPTO, ALOP, NCNS)
- Remaining days → P (Present)
- **Last 3 days left empty** — so you can see the Manager Alerts feature in action

This only runs once. After that, the data persists in `data/attendance.json`.

To reset and re-generate: delete the contents of `data/attendance.json` (replace with `{}`) and restart the server.

## Pre-loaded Data

- **4 employees** across 2 managers (Amit Verma, Deepa Menon)
- **8 attendance codes**: P, WO, PTO, UPTO, ALOP, NCNS, Holiday, NA
- **"NA" code is locked** — cannot be edited or deleted (used for inactive periods)

## Attendance Codes

| Code | Meaning | Absence? |
|------|---------|----------|
| P | Present | No |
| WO | Week Off | No |
| Holiday | Holiday | No |
| NA | Not Applicable | No |
| PTO | Paid Time Off | Yes |
| UPTO | Unpaid Time Off | Yes |
| ALOP | Absence/Loss of Pay | Yes |
| NCNS | No Call No Show | Yes |

Absence codes require a mandatory comment when entered in the grid.

## Usage Notes

- **Attendance tab** loads the current month by default. Use the month picker to navigate.
- **Batch Fill** (in attendance grid) lets you fill a code across a date range for an employee.
- **Manager Alerts** section shows which employees have unfilled days — grouped by manager.
- **Delete Employee** warns that deletion impacts historical attrition reporting. Only delete incorrectly added employees.
- **Settings** changes (codes, statuses, managers, reasons) save immediately — no save button needed.

## Tech Stack

- **Frontend:** Vanilla HTML/CSS/JavaScript (single `index.html`)
- **Backend:** Node.js + Express
- **Storage:** JSON files (no database required)
- **Dependencies:** express, xlsx (for Excel export)

## Project Structure

```
├── server.js            # Express API server + auto-seed logic
├── public/
│   └── index.html       # Frontend (single-page app)
├── data/
│   ├── employees.json   # Employee records
│   ├── attendance.json  # Attendance data (keyed by year-month)
│   └── settings.json    # App configuration
├── package.json
├── .gitignore
└── README.md
```

## License

MIT
