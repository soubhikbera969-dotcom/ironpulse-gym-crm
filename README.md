# IronPulse Fitness — Gym Operations CRM

A professional, local-first CRM for gym owners and managers. It covers the full
front desk and back office: memberships and renewals, check-ins, group classes,
trainers, equipment, facility zones and inspections, maintenance work orders,
billing and business reporting.

No build step, no dependencies, no backend. The app is plain HTML, CSS and
ES modules, served by a tiny Node static server.

## Run it

```bash
npm start
# or: node server.js
```

Open http://localhost:5173. In the desktop app every change is written to
`%LOCALAPPDATA%\IronPulseGymCRM\data.json`, so the workspace survives browser
restarts, port changes and reboots. The web server (`npm start`) does the same
using `.data/state.json` in the project folder. `localStorage` is kept as a
fast browser-side cache.

## Windows desktop app (.exe)

Build a single-file launcher that embeds the whole app and serves it locally —
no Node.js install is needed on the target PC:

```powershell
npm run build:win
```

Output: `dist\IronPulse Gym CRM.exe` (about 760 KB). Double-click it to start
the CRM: it launches a local server on `http://127.0.0.1:5173` (next free port
if busy), opens your default browser, and keeps the gym logo in the system tray
with **Open** and **Quit** actions. Running it again just reopens the browser.
Pass `--no-browser` to start the server without opening a browser.

Your data is stored next to the app's settings at
`%LOCALAPPDATA%\IronPulseGymCRM\data.json` and reloaded automatically on every
launch, so shutting down the PC loses nothing. The file is plain JSON — copy it
to move the workspace to another computer.

The build uses the .NET Framework compiler that ships with Windows 10/11 and
generates the multi-size icon from `assets/img/gym-logo.png`. Windows may show
a SmartScreen prompt the first time an unsigned exe is run — choose
**More info → Run anyway**.

## Modules

| Area | What you can do |
| --- | --- |
| Dashboard | Revenue, MRR, check-in, churn and uptime KPIs; alerts; revenue trend; today's classes; renewals due |
| Front Desk | Search or scan a member, validate membership state, check in, live arrival feed, in-gym count |
| Members | Full member records, filters, CSV export, profile drawer with billing and visit history, notes, renew/edit/check-in/delete |
| Memberships | Plan catalogue (price, duration, perks, popularity), membership mix, MRR, renewal pipeline |
| Classes | Weekly schedule with fill rates, rosters, book/remove members, create/edit/delete sessions, roster export |
| Trainers & Staff | Coaching roster, certifications, ratings, assigned members, support staff |
| Equipment | Register of machines and tools with status, condition, warranty and service history; log service; report faults |
| Facility | Zones with amenities and utilisation, facility assets and inspection schedule, zone status toggles |
| Maintenance | Kanban work orders (open / in progress / resolved) for equipment and facility issues |
| Billing | Invoice ledger, filters, record payments, refunds, revenue trend and recurring revenue mix |
| Reports | 12-month revenue, membership growth, plan distribution, attendance by weekday, class popularity, equipment health, CSV summary |
| Settings | Gym profile (name, owner, currency, capacity), light/dark theme, JSON backup/import, clear data |

## Getting started

The app starts with an empty workspace — no members, payments, equipment,
facility assets, classes or staff are preloaded. Four membership plans are
provided as editable pricing templates, and you can create zones from the
Facility screen so equipment and building assets can be grouped by area.

Use **Settings → Data management** to export a JSON backup, import a previous
backup, or clear every record. In the desktop app the workspace is saved to
`%LOCALAPPDATA%\IronPulseGymCRM\data.json` after every change; on a brand-new
PC the app starts empty and creates that file on first use. Nothing is sent to
the internet.

## Project layout

```
index.html               App shell (sidebar, topbar, view mount)
server.js                Zero-dependency static server (port 5173)
assets/css/styles.css    Design tokens, layout, components, responsive rules
assets/img/gym-logo.png  App logo used for the .exe icon
assets/js/app.js         Router, navigation, theme, notifications, global search
assets/js/store.js       State, local persistence, selectors and actions
assets/js/ui.js          Modal/drawer, toasts, confirm, badges, KPI cards, avatar
assets/js/charts.js      SVG area, bar and donut charts
assets/js/utils.js       Dates, currency, CSV/JSON export, identity helpers
assets/js/icons.js       Inline stroke icon set
assets/js/views/*.js     One module per screen
build/                   Desktop launcher source, asset packer and .exe build script
dist/                    Built Windows executable (generated)
```
