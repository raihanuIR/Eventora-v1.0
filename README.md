<div align="center">
  <img src="docs/assets/hero-banner.png" alt="Eventora — Event Ticketing, Live 3D Venues & Real-Time Seat Reservation Platform" width="100%" />

  <br /><br />

  <p>
    <a href="https://eventora-bd.eastasia.cloudapp.azure.com">
      <img src="https://img.shields.io/badge/Web%20App-Live%20on%20Azure-10B981?style=for-the-badge&logo=microsoftazure&logoColor=white" alt="Live Web App" />
    </a>
    <a href="https://github.com/raihanuIR/Eventora-Releases/releases/latest">
      <img src="https://img.shields.io/github/v/release/raihanuIR/Eventora-Releases?style=for-the-badge&label=Desktop%20Release&color=0EA5E9&logo=windows&logoColor=white" alt="Latest Desktop Release" />
    </a>
    <a href="https://github.com/raihanuIR/Eventora-Releases/releases/latest">
      <img src="https://img.shields.io/badge/Android-Download%20APK-F59E0B?style=for-the-badge&logo=android&logoColor=white" alt="Download Android APK" />
    </a>
  </p>
</div>

---

## Live App &amp; Downloads

| Platform | Download / Access | Auto-Updates |
| :--- | :--- | :--- |
| **Web App** | [**Open Live Website**](https://eventora-bd.eastasia.cloudapp.azure.com) | Auto-deployed to Azure on every `main` push (images are built in GitHub Actions) |
| **Windows Desktop (`.exe`)** | [**Download Latest Windows Installer**](https://github.com/raihanuIR/Eventora-Releases/releases/latest) | Built-in (`electron-updater` — updates inside the app) |
| **Android Mobile (`.apk`)** | [**Download Latest Android APK**](https://github.com/raihanuIR/Eventora-Releases/releases/latest) | Built-in (`expo-updates` — OTA updates inside the app) |

> **Tip for Android APK:** Download the `.apk` asset from the [Latest Release](https://github.com/raihanuIR/Eventora-Releases/releases/latest) (or from your Expo EAS build link) and install it once — all future UI &amp; feature updates download automatically inside the app.

---

<div align="center">
  <img src="docs/assets/platforms-showcase.png" alt="Eventora Platform Capabilities & Live Architecture" width="100%" />
</div>

---

Event Ticketing and Seat Reservation System. Docs are in [docs/](docs/).

One Expo codebase builds the **Android APK** and the **web app**; Electron wraps the web build into the **Windows .exe**. The backend is **Python (FastAPI)**.

```
apps/
  client/    Expo (React Native + react-native-web): Android + web UI
  desktop/   Electron shell -> Windows installer
  api-py/    FastAPI backend: PostgreSQL, Redis seat locks, Socket.IO
packages/
  shared/    TypeScript types and constants used by the client
```

## Run everything in Docker (no Node or Python needed)
```bash
docker compose up --build -d                  # database, Redis, API and website
docker compose exec api python seed.py        # demo data (first run only; wipes data)
```
Open **http://localhost:8080** (demo logins in the section below). The website container serves the app and proxies `/api` and `/socket.io` to the API container, so it all runs on one address.
- Stop: `docker compose down` (keeps your data). Wipe the database too: `docker compose down -v`.
- After changing code: `docker compose up --build -d`.
- Logs: `docker compose logs -f api`.
- The Windows `.exe` cannot run inside Docker (it is a desktop window); build it with `npm run build:desktop` and point it at the same API.

## First-time setup
You need PostgreSQL and Redis. Easiest is Docker:
```bash
docker compose up -d                  # PostgreSQL + Redis (or install them / use hosted ones)
npm install                           # client + desktop
```
Backend (Windows shown; on macOS/Linux use `source .venv/bin/activate` and `cp`):
```bash
cd apps/api-py
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python migrate.py                     # create the tables
python seed.py                        # demo users/venue/events (password: password123)
```

## Run
| What | Command |
|---|---|
| API (from `apps/api-py`, venv active) | `uvicorn app.main:asgi --reload --port 4000` |
| Android emulator | `npm run dev:android` (start the emulator in Android Studio first; the API must be reachable on port 4000, e.g. `docker compose up -d`) |
| Web dev | `npm run dev:client` (press `w`) |
| Desktop window (needs the web dev server on :8081) | `npm run dev:desktop` |
| Desktop window from the built web app | `npm run start -w @eventora/desktop` |

API docs: http://localhost:4000/docs

Demo logins (password `password123`): `customer@`, `organizer@` (create venues/events, publish, cancel), `staff@` (scan tickets), `admin@` (users, bookings, sales report), all at `eventora.test`.

## Three interfaces, one codebase
The same backend and code base ships three different UIs, chosen automatically (`apps/client/lib/mode.ts`):

| | Website (browser) | Android app | Windows software |
|---|---|---|---|
| Shell | Top menu, footer | Native stack + bottom tabs (`components/mobile`) | Title bar, sidebar, status bar (`components/desktop`) |
| Screens | `app/*` (website views) | `views/mobile/*` | `views/desktop/*` |
| Highlights | Landing page, filters | Greeting, category icons, swipe carousel, ticket wallet | Role-based sidebar, list + seat-map workspace, Ctrl+K palette, Ctrl+B sidebar |

Each route file in `app/` keeps the website screen and ends with a small switcher that returns the mobile or desktop screen. To preview the app or desktop UI in a normal browser, add `?ui=mobile` or `?ui=desktop` to any address (it is remembered for that tab).

## Roles, requests and invitations
| Role | Gets it by | Can |
|---|---|---|
| Customer | signing up | book seats, see tickets |
| Organizer | applying (Account > Roles & invitations); an admin approves in Admin > Role requests | create venues/events, see sales, invite staff |
| Staff | accepting an organizer's invitation (Organizer > Staff team), or being set by an admin | scan tickets for the organizers who invited them (admin-set staff: all events) |
| Admin | set by another admin | everything |

Roles are read from the database on every request, so promotions, removals and demotions apply at once. Removing a staff member's last assignment turns them back into a customer. The whole flow is covered by `python tests/e2e_roles.py` (run it against a freshly seeded API).

## App pages
**Public:** Home (`/`), Events with search and filters (`/events`), Event details (`/events/[id]`), Seat map (`/events/[id]/seats`), Venues (`/venues`, `/venues/[id]`), How it works, FAQ, About, Contact, Login, Sign up.
**Booking:** Checkout (`/checkout/[id]`, 10-minute hold timer) and Confirmation with QR tickets (`/confirmation/[id]`).
**Account** (`/account`): Overview, My tickets, Orders, Profile and password.
**Organizer** (`/organizer`): Overview, Events, New event, Event management with sales, Venues, New venue with seat-layout builder.
**Admin** (`/admin`): Overview with revenue chart, Users and roles, Events, Bookings, Sales report.
**Staff** (`/staff`): ticket scanner.
On phones the layout switches to a bottom tab bar and a pinned checkout bar. Edit contact details and FAQ text in `apps/client/lib/site.ts`.

## Visual checks
`node scripts/screenshot.js <outDir> name:/path:width:height[:role]` renders a built page (`npm run build:web` first) with Electron and saves a PNG. `node scripts/e2e-ui.js <outDir> <eventId>` clicks through login, seat selection, checkout and payment in the real UI and saves screenshots.

## Build
| Target | Command |
|---|---|
| Android APK | `npm run build:apk` (EAS; log in with `npx eas login` first) |
| Windows installer | `npm run build:desktop` -> `apps/desktop/release/` |

Set `EXPO_PUBLIC_API_URL` to your server's address before building for real devices.

## Backend notes (apps/api-py)
- Tests, no database needed: `python -m pytest`
- Keep `app/constants.py` in sync with `packages/shared/src/index.ts` (hold time, max seats, Redis key format).
- Production: set `ENV=production`, a strong `JWT_SECRET` and `PAYMENT_PROVIDER=stripe`. The server refuses to start with the dev secret or sandbox payments.

### Payments (FR9, FR10)
- `PAYMENT_PROVIDER=sandbox` (default, dev only): the app shows "Pay now (sandbox)" buttons.
- `PAYMENT_PROVIDER=stripe`: set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, and point a Stripe webhook at `POST /api/payments/webhook/stripe` (events `checkout.session.completed` and `checkout.session.expired`). A booking is confirmed only by the signed webhook. Card data never reaches this server.
- Another gateway (SSLCommerz, bKash, ...): add a branch in `app/services/payment_provider.py` and a webhook route that calls `confirm_booking`.

### Email (FR16)
Set `SMTP_*` in `apps/api-py/.env`. With `SMTP_HOST` empty, confirmation emails are printed to the API console.

### Load test (NFR2, NFR3)
With the API running in sandbox mode and the database seeded:
```bash
python loadtest.py --users 100 --event 1
```
Phase 1 has every user grab the same seat (exactly one must win). Phase 2 has every user grab a different seat in parallel and reports throughput and p95 latency. Each run registers new test users and releases its holds at the end.

## Windows app notes
- Desktop layout: two panes (event list + live seat map) at 900 px+, mouse-wheel zoom and hover tooltips on seats.
- Window size/position is remembered, single-instance, no default menu bar, external links open in the browser.
- Offline screen shown if the app cannot load.
- `npm run build:desktop` builds the web app and packages `apps/desktop/release/Eventora Setup x.y.z.exe`. It packages from a temporary `.desktop-stage` folder because electron-builder otherwise prunes the monorepo's shared `node_modules`.
- Auto-update uses GitHub Releases: set `owner`/`repo` in `apps/desktop/package.json` (`build.publish`) and publish the files from `release/` (`.exe`, `.blockmap`, `latest.yml`) to a release.
- Unsigned installers show a SmartScreen warning ("More info -> Run anyway"). Code signing is optional.
- Launch with `npm run start -w @eventora/desktop` (uses `run.js`, which clears `ELECTRON_RUN_AS_NODE`; VS Code's terminal sets it and Electron then crashes on startup).
