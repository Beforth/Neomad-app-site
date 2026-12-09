# Neomed Web App

Admin, HRMS and delivery-operations web app for Neomed. One React codebase serves every role: admins and managers get a sidebar shell, delivery and staff users get a mobile bottom-nav shell.

## What's inside

| Area | What it does |
|---|---|
| **Invoices** | Import, assign, track and audit delivery invoices (Gmail / IMAP import, PDF parsing). |
| **Live tracking** | Real-time delivery-person map over a shared WebSocket, with travel paths and checkpoints. |
| **Tasks & notifications** | Task board and browser push (Firebase Cloud Messaging). |
| **HRMS** | Attendance and attendance sheet, office presence, shifts and rosters, leave (types, policies, periods, balances), expenses, salary advances, payroll and payslips, exits, org chart. |
| **Reports** | Payroll, attendance, leave and cost reports. Every table exports to CSV, most to Excel. |
| **Admin** | Users, roles, audit logs and settings. |

## Stack

React 19 · Vite · TypeScript · Redux Toolkit · Tailwind CSS 4 · Radix UI (befui components in `src/components/ui`)

## Quick start

Prerequisites: Node.js 20+ and the [Neomed API](https://github.com/Beforth/neomed-be) running locally.

```bash
npm install
cp .env.example .env.local      # then set VITE_API_BASE_URL=http://localhost:8000
npm run dev                     # http://localhost:5173
```

Log in with a user created by the backend seed scripts (see the backend README).

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | `tsc --noEmit` (typecheck only; there is no ESLint or test suite) |

## Configuration

Copy `.env.example` and adjust. Never commit real `.env` files.

| Variable | Notes |
|---|---|
| `VITE_API_BASE_URL` | Backend URL, no trailing slash. Rebuild after changing. |
| `VITE_FIREBASE_*` | Optional browser push. Public web-app keys only. |
| `VITE_FIREBASE_VAPID_KEY` | Public Web Push key. Never the private key. |

For push, the backend also needs `FCM_SERVICE_ACCOUNT_JSON` pointing at a service-account file. Vite generates `public/firebase-messaging-sw.js` from your env (gitignored, don't hand-edit).

## Project layout

```
src/
├── App.tsx          Routes and role-based shells
├── pages/           Top-level pages (hrms/, invoices/, reports/, tasks/)
├── components/      Shared UI (ui/ = befui, plus hrms/, invoices/, tasks/)
├── lib/             API clients and helpers (hrmsApi, hrmsLeave, hrmsPayroll, ...)
├── store/           Redux store and slices
├── context/         AuthContext, AppContext
└── hooks/           useTrackingSocket (the one shared WebSocket)
```

Follow `design.md` for page layout, headers, buttons and spacing. See `AGENTS.md` for contributor rules.

## Deployment

Deployed on Vercel (`vercel.json`). Set the `VITE_*` variables in the project settings.

## Related

- Backend: [`neomed-be`](https://github.com/Beforth/neomed-be). Request and response shapes come from there, so API changes need matching changes in both repos.
