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

Open http://localhost:5173. Data is stored in `localStorage`, so every change
survives refreshes on the same browser.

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
backup, or clear every record. All data stays in this browser's `localStorage`.

## Project layout

```
index.html               App shell (sidebar, topbar, view mount)
server.js                Zero-dependency static server (port 5173)
assets/css/styles.css    Design tokens, layout, components, responsive rules
assets/js/app.js         Router, navigation, theme, notifications, global search
assets/js/store.js       State, local persistence, selectors and actions
assets/js/ui.js          Modal/drawer, toasts, confirm, badges, KPI cards, avatar
assets/js/charts.js      SVG area, bar and donut charts
assets/js/utils.js       Dates, currency, CSV/JSON export, identity helpers
assets/js/icons.js       Inline stroke icon set
assets/js/views/*.js     One module per screen
```
