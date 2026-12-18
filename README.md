# RTMO — Road Traffic Management Office: Traffic Enforcement and Management System

A web-based system for the **Road Traffic Management Office (RTMO) of Opol, Misamis Oriental, Philippines**. It lets Admin and Staff manage traffic violation tickets, payments, violators and vehicles, enforcer attendance and duty schedules, and view AI-generated dashboard insights. Enforcers use a separate mobile app that talks to the same API.

> **Legend:** items marked **⚠️ To confirm** could not be verified from the source code and must be checked by the team before submission.

| | |
|---|---|
| **Live website** | https://ivory-gerbil-502781.hostingersite.com *(temporary Hostinger domain — ⚠️ confirm the final domain)* |
| **Repository** | https://github.com/Kaizoookak/RTMO-Capstone |
| **Mobile app (enforcers)** | Separate repository: https://github.com/McAi82/RTMOMobile *(APK linked from the login page)* |

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Project Objectives](#2-project-objectives)
3. [Key Features](#3-key-features)
4. [User Roles and Permissions](#4-user-roles-and-permissions)
5. [Technologies Used](#5-technologies-used)
6. [System Architecture](#6-system-architecture)
7. [Database Overview](#7-database-overview)
8. [Project Folder Structure](#8-project-folder-structure)
9. [Installation Requirements](#9-installation-requirements)
10. [Local Installation Guide](#10-local-installation-guide)
11. [Environment Configuration](#11-environment-configuration-env)
12. [Running the Application](#12-running-the-application)
13. [API Overview](#13-api-overview)
14. [Gemini AI Integration](#14-gemini-ai-integration)
15. [Mobile Application](#15-mobile-application)
16. [Deployment Guide (Hostinger)](#16-deployment-guide-hostinger)
17. [Git and GitHub Workflow](#17-git-and-github-workflow)
18. [Troubleshooting](#18-troubleshooting)
19. [Development Progress](#19-development-progress)
20. [Project Team](#20-project-team)
21. [Academic Information](#21-academic-information)

---

## 1. Project Overview

Paper-based ticketing makes it hard to track which fines are paid, which tickets are overdue, and where violations happen. This system keeps those records in one place:

- **Enforcers** record violations and tickets in the field using the mobile app.
- **Staff and Admin** use this web dashboard to monitor tickets, record payments, manage records, review reports and see AI insights.
- **Motorists** can open a public ticket page through the QR code printed on their ticket.

## 2. Project Objectives

- Digitize the recording of traffic violations, tickets and fine payments.
- Give Admin and Staff a clear, real-time view of enforcement and collection activity.
- Track enforcer attendance, schedules and duty locations.
- Flag overdue tickets and repeat offenders.
- Provide plain-language, AI-assisted summaries of the dashboard data.

## 3. Key Features

Each module below exists in the code (page in `resources/js/pages` or `components`, with a matching API controller).

| Module | What it does |
|---|---|
| **Dashboard & Analytics** | Ticket totals, paid/unpaid counts, collection rate, monthly ticket trend, status distribution, most common violations, hotspots and time-of-day breakdown. |
| **AI-Powered Insights** | A *Generate Insights* modal with an AI summary (findings, trends, attention areas, actions) for a chosen period, plus an expandable detailed analysis. See [section 14](#14-gemini-ai-integration). |
| **Ticket Management** | List, search, view, update status and delete tickets; QR code per ticket; public ticket page (`/public-ticket/:ticketNumber`). |
| **Violation Management** | Catalog of violation types and fines (changes limited to Admin). |
| **Violator & Vehicle Management** | Violator records, vehicles, lookup by license or plate number, repeat-offender tracking. |
| **Payment Management** | Records payments (cash), voids payments, lists pending and overdue tickets, sends overdue warning emails, tracks warrant status. |
| **Reports & Records** | Reports by day, week, month, year or custom date range, with CSV export. |
| **Archive Management** | Moves records out of active lists and restores them (tickets, violators, vehicles and more). |
| **Attendance Management** | Enforcer time-in/time-out with photo and location, history and statistics. |
| **Schedules & Duty Locations** | Duty schedules, available enforcers, replacing an enforcer, duty locations and a live map (Leaflet). |
| **Face Registration** | Enforcer face registration records, duplicate-face detection, takeover requests and ownership transfer. |
| **User Management** | Create, update, disable, delete and reset passwords for accounts (Admin only). |
| **Notifications** | In-app notifications with a bell, toasts and read/clear actions. |
| **Authentication** | Email and password login with email OTP for web users, password reset by OTP, mobile single-device binding with device-switch verification. |

## 4. User Roles and Permissions

Roles are stored in `users.role`: `admin`, `staff`, `enforcer`.

| Role | Platform | Access |
|---|---|---|
| **Admin** | Web | Everything Staff can do, plus: create, edit, disable and delete users; reset passwords; manage the violation catalog; transfer face-registration ownership. |
| **Staff** | Web | Dashboard and AI insights, tickets, payments, archives, reports, attendance, schedules, face registration list. |
| **Enforcer** | Mobile app only | Own attendance, location updates, face registration and tickets (`api/my-tickets`). |

Enforced in code by the middleware in `app/Http/Middleware`: `CheckWebAccess` (admin/staff only), `CheckMobileAccess` (enforcer only), `StaffMiddleware` (admin and staff) and `CheckRole`. API routes are protected with Laravel Sanctum.

> ⚠️ To confirm: the exact per-endpoint permissions for tickets, schedules and attendance (some routes are open to any signed-in user).

## 5. Technologies Used

| Layer | Technology |
|---|---|
| Backend | PHP 8.3+, **Laravel 13**, Laravel Sanctum (token auth), Laravel Tinker |
| Frontend | **React 19**, React Router 7, TanStack Query and Table, Tailwind CSS 4, Radix UI, Lucide icons |
| Charts / maps / QR | Recharts, Leaflet and React-Leaflet, qrcode.react |
| Build tool | Vite 8 with `laravel-vite-plugin` |
| Database | **MySQL 8** (the dashboard queries use MySQL date functions) |
| AI | Google Gemini API (free tier), called from Laravel only |
| Email | Laravel Mail (OTP, new-account, password reset, overdue-warning emails) |
| Hosting | Hostinger (Git deployment) |
| Dev tools | Laragon, VS Code, Git/GitHub, PHPUnit and Pint (dev dependencies) |

## 6. System Architecture

```
 Enforcer (mobile app) ──┐
                         ├──►  Laravel REST API (/api/*)  ──►  MySQL
 Admin / Staff (browser) ┘     • Sanctum token auth            • tickets, payments, users, ...
        │                      • Role middleware
        │ React SPA            • Services (notifications, face)
        ▼                      • Gemini service ──► Google Gemini API
 Laravel serves one Blade view (app.blade.php); React Router handles all pages
```

- **Single-page app:** `routes/web.php` has one catch-all route that returns `resources/views/app.blade.php`. React handles pages such as `/login`, `/tickets` and `/payments`.
- **API:** all data goes through `routes/api.php` (prefix `/api`), with Axios in `resources/js/services/api.js` adding the Sanctum token.
- **AI:** the browser never talks to Gemini. Laravel gathers totals from the database, sends only aggregated numbers to Gemini and returns the result.

## 7. Database Overview

The schema is defined in `database/migrations`. Key tables:

| Table | Purpose |
|---|---|
| `users` | Admin, staff and enforcer accounts (`role` enum) |
| `violators`, `vehicles`, `violator_vehicles` | Motorists, vehicles and who owns/drives them |
| `violation_types` | Violation catalog with fines |
| `tickets`, `ticket_violations` | Issued tickets (status `issued` or `paid`, due date, archive flag) and their violation lines |
| `payments` | Payment records (status, method, void) |
| `appeals`, `repeat_offenders` | Appeals and repeat-offender tracking |
| `enforcer_attendance` | Time-in/out, photos, locations, status |
| `enforcer_schedules`, `duty_locations`, `enforcer_locations` | Schedules, duty sites and live positions |
| `faces`, `face_registrations`, `face_takeover_requests`, `biometric_requests` | Face registration and duplicate review |
| `notifications` | In-app notifications |
| `settings` | System settings (grace period, repeat-offender threshold, etc.) |
| `otp_codes`, `password_resets` | OTP login and password reset |
| `personal_access_tokens`, `sessions`, `cache` | Sanctum tokens, sessions, cache (database drivers) |
| `system_logs` | Table exists but **no code writes to it yet** |

Relationships (Eloquent models in `app/Models`): a ticket belongs to a violator, vehicle and enforcer and has many ticket violations and payments; violation lines point to a violation type.

> A full ERD is not included. ⚠️ To confirm: add an ERD image if your panel requires one.

## 8. Project Folder Structure

Verified from the source files (folders marked † were not inspected for this README):

```
RTMO-Capstone/
├── app/
│   ├── Console/Commands/      # face:calibrate, insights:stats, insights:generate
│   ├── Http/
│   │   ├── Controllers/API/   # Auth, Ticket, Payment, Report, Archive, Attendance, Insight, ...
│   │   └── Middleware/        # CheckWebAccess, CheckMobileAccess, StaffMiddleware, CheckRole
│   ├── Mail/                  # OTP, user-created, password reset, overdue-warning emails
│   ├── Models/                # Eloquent models (User, Ticket, Payment, Violator, ...)
│   ├── Observers/             # FaceRegistrationObserver
│   ├── Providers/
│   └── Services/              # NotificationService, Face*Service, InsightStatsService, GeminiInsightService
├── bootstrap/ †
├── config/                    # app, auth, database, face, mail, sanctum, services, ...
├── database/
│   ├── migrations/            # Table definitions
│   └── seeders/               # DatabaseSeeder (demo data), DatabaseSeeder_Origin
├── public/ †                  # Web root; public/build holds the compiled frontend
├── resources/
│   ├── js/
│   │   ├── pages/             # Dashboard, Tickets, Payments, Reports, Users, ...
│   │   ├── components/        # layout, ui, map, notifications, payments, dashboard
│   │   ├── contexts/          # AuthContext, NotificationContext
│   │   └── services/api.js    # Axios client
│   └── views/                 # app.blade.php and emails/*.blade.php
├── routes/                    # web.php (SPA catch-all), api.php, console.php
├── storage/ †                 # Logs, uploads (attendance photos)
├── tests/ †
├── composer.json              # PHP dependencies and scripts
├── package.json               # JavaScript dependencies and scripts
└── .env.example †             # Environment template (⚠️ confirm it exists)
```

## 9. Installation Requirements

| Tool | Version | Check with |
|---|---|---|
| PHP | 8.3 or newer (with `pdo_mysql`, `mbstring`, `curl`, `openssl`, `fileinfo` extensions) | `php -v` |
| Composer | 2.x | `composer -V` |
| Node.js and npm | A current LTS version | `node -v` and `npm -v` |
| MySQL | 8.x | `mysql --version` |
| Git | Any recent version | `git --version` |

**Recommended on Windows: [Laragon](https://laragon.org/)** — it bundles PHP, MySQL and a terminal. Start MySQL from Laragon before you begin.

## 10. Local Installation Guide

Run every command in a terminal (VS Code: **Terminal → New Terminal**, or Laragon's **Terminal** button).

### Step 1 — Clone the repository

Where: any folder where you keep projects.

```bash
git clone https://github.com/Kaizoookak/RTMO-Capstone.git
cd RTMO-Capstone
```

*Result:* a new folder with the project; your prompt is now inside it. *If it fails:* check your internet connection and that Git is installed (`git --version`).

### Step 2 — Install PHP packages

Where: the project folder.

```bash
composer install
```

*Result:* a `vendor/` folder appears. *If it fails:* make sure PHP is 8.3+ (`php -v`) and the extensions above are enabled.

### Step 3 — Install JavaScript packages

```bash
npm install
```

*Result:* a `node_modules/` folder appears. *If it fails:* check `node -v`; delete `node_modules` and try again.

### Step 4 — Create the `.env` file

```bash
copy .env.example .env      # Windows (PowerShell/CMD)
# cp .env.example .env      # macOS / Linux
```

*Result:* a `.env` file exists. *If `.env.example` is missing:* ⚠️ ask the team for it, or create `.env` using the keys in [section 11](#11-environment-configuration-env).

### Step 5 — Generate the application key

```bash
php artisan key:generate
```

*Result:* `APP_KEY=base64:...` is filled in your `.env`.

### Step 6 — Create the database

Create an empty MySQL database, for example `rtmo_local` (Laragon: **Database** button → create new; or run `mysql -u root -e "CREATE DATABASE rtmo_local CHARACTER SET utf8mb4;"`).

Then edit `.env` (see [section 11](#11-environment-configuration-env)): `DB_CONNECTION=mysql`, `DB_DATABASE=rtmo_local`, and your username, password and port.

### Step 7 — Create the tables

```bash
php artisan migrate
```

*Result:* the migrations run with no errors. *If you see "Unknown database":* the name or port in `.env` is wrong. *If you see "database.sqlite does not exist":* `DB_CONNECTION` is still `sqlite` — change it to `mysql`.

### Step 8 — (Optional) Load demo data

```bash
php artisan db:seed
```

> ⚠️ **This is for a fresh local database only.** The seeder clears tables and generates sample data. **Never run it on the live database.** Check `database/seeders/DatabaseSeeder.php` for the demo accounts it creates.

### Step 9 — Link storage (for uploaded photos)

```bash
php artisan storage:link
```

### Step 10 — Run the app

See [section 12](#12-running-the-application).

## 11. Environment Configuration (`.env`)

Never commit `.env` or share real values.

```env
APP_NAME=RTMO
APP_ENV=local
APP_KEY=                      # filled by php artisan key:generate
APP_DEBUG=true                # must be false in production
APP_URL=http://127.0.0.1:8000

DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306                  # use your MySQL port (Laragon may use 3306 or another)
DB_DATABASE=rtmo_local
DB_USERNAME=root
DB_PASSWORD=

MAIL_MAILER=log               # locally, emails (including OTP codes) go to storage/logs/laravel.log
# For real email, set MAIL_HOST, MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD, MAIL_FROM_ADDRESS

CACHE_STORE=database
SESSION_DRIVER=database
QUEUE_CONNECTION=database

GEMINI_API_KEY=               # from Google AI Studio (keep secret)
GEMINI_MODEL=gemini-3.5-flash-lite
```

Optional settings:

| Key | Purpose |
|---|---|
| `DB_TIMEZONE=+00:00` | Local only, when your MySQL copy came from a UTC server; leave unset on the live server. |
| `FACE_DUP_*` | Face duplicate-detection thresholds (see `config/face.php`). |
| `VITE_API_URL` | Frontend API address; leave empty to use the same site. |

## 12. Running the Application

Use **two terminals** in the project folder.

**Terminal 1 — Laravel server**

```bash
php artisan serve
```

**Terminal 2 — Frontend (Vite)**

```bash
npm run dev
```

Open **http://127.0.0.1:8000** (not the Vite address). Web login sends a 6-digit OTP to the user's email; locally the code is written to `storage/logs/laravel.log`.

Production build of the frontend:

```bash
npm run build
```

Tests (PHPUnit): `php artisan test` — ⚠️ to confirm which tests exist.

## 13. API Overview

All routes live in `routes/api.php` under `/api`. Use `php artisan route:list --path=api` to see them all.

| Area | Example endpoints |
|---|---|
| Auth | `POST /Weblogin`, `POST /Weblogin/otp/verify`, `POST /Mobilelogin`, `POST /logout`, `GET /me` |
| Password and devices | `/PasswordReset/*`, `/DeviceSwitch/*` |
| Tickets | `/tickets`, `/tickets/statistics`, `/tickets/search`, `/public-ticket/{number}` |
| Payments | `/payments`, `/payments/pending`, `/payments/overdue`, `/payments/{id}/void` |
| Records | `/violators`, `/vehicles`, `/violations`, `/users` |
| Operations | `/attendance/*`, `/schedules/*`, `/duty-locations/*`, `/location/*` |
| Reports and archives | `/reports`, `/reports/export`, `/archives/{resource}` |
| Faces | `/faces/*` |
| Notifications | `/notifications/*` |
| AI insights | `POST /insights` (admin and staff, rate limited) |

Authentication uses `Authorization: Bearer <token>` (Laravel Sanctum). Login routes are rate limited.

## 14. Gemini AI Integration

**Files**

| File | Role |
|---|---|
| `app/Services/InsightStatsService.php` | Reads the database and builds aggregated statistics for the selected period and the one before it. |
| `app/Services/GeminiInsightService.php` | Sends the statistics to Gemini and validates the structured answer. |
| `app/Http/Controllers/API/InsightController.php` | `POST /api/insights`: validation, caching, locking, rate limiting. |
| `resources/js/components/dashboard/AiInsightsPanel.jsx` | The panel inside the *Generate Insights* modal on the dashboard. |
| `app/Console/Commands/InsightStats.php`, `InsightGenerate.php` | `php artisan insights:stats` and `insights:generate` for testing. |

**How it works**

1. Admin/Staff open **Generate Insights** and choose daily, weekly, monthly, yearly or a custom range.
2. Laravel calculates totals from real tickets and payments; Gemini never queries or changes the database.
3. Gemini receives only totals, violation names, locations and enforcer codes (no motorist personal data), and replies in a fixed JSON format.
4. Enforcer names are restored by Laravel after the reply.

**Safeguards:** results are cached for 6 hours (Refresh forces a new one), 10 requests per minute per user, a daily cap of 100 AI requests across all users, a lock against duplicate generation, and clear error messages.

**Limits:** the *detailed analysis* section below the summary shows all active tickets or the last 90 days and does not follow the period selector. There is no staff-activity analysis yet because nothing writes to `system_logs`.

**Setup:** create a key in [Google AI Studio](https://aistudio.google.com/), add `GEMINI_API_KEY` and `GEMINI_MODEL` to `.env` and run `php artisan config:clear`. Use a **separate key for local and live**. The free tier has daily limits and Google may use free-tier data to improve its products.

## 15. Mobile Application

The enforcer app is **not part of this repository**. It uses the endpoints in section 13 (mobile login with single-device binding, attendance with photo, location heartbeat, face registration, ticket creation). The Android build is downloadable from the login page.

> ⚠️ To confirm: mobile app technology, build instructions and release link ownership (the repository is `McAi82/RTMOMobile`).

## 16. Deployment Guide (Hostinger)

The live site deploys from this repository through **hPanel → Advanced → GIT** (branch `main`, root directory `public_html`).

1. Build the frontend **on your computer**: `npm run build` (Hostinger's deploy does not run it). Commit `public/build`.
2. Push: `git push origin main`.
3. In hPanel → Git, click **Deploy** and wait for *Completed*.
4. On the server, `.env` is **not** in Git. Create or edit it in File Manager (`APP_ENV=production`, `APP_DEBUG=false`, live database credentials, `MAIL_*`, `GEMINI_*`).
5. Over SSH (hPanel → Advanced → SSH Access), from `public_html`:

```bash
php artisan config:clear
php artisan route:clear
```

**Rules:** never run `php artisan db:seed` on the live database; never commit `.env`; make sure `public/hot` is not deployed.

## 17. Git and GitHub Workflow

```bash
git status                       # see what changed
git add <folders or files>       # stage specific changes (avoid blanket "git add ." )
git commit -m "Clear message"    # save a snapshot
git push origin main             # upload to GitHub
git pull origin main             # get teammates' changes before you start
```

Recommended habits: pull before you work, commit small and often, write clear messages, and check `git status` so `.env`, zip files and `node_modules` never get committed.

## 18. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `Database file ... database.sqlite does not exist` | `.env` still uses SQLite. Set `DB_CONNECTION=mysql` and your MySQL details, then `php artisan config:clear`. |
| `Unknown database 'rtmo_local'` | Wrong database name, wrong port, or two MySQL servers on one port (for example XAMPP and Laragon). Stop one, or change `DB_PORT`. |
| Cannot sign in locally (asks for a code) | OTP emails go to `storage/logs/laravel.log` when `MAIL_MAILER=log`. |
| Page looks old after changes | Run `npm run dev` (or `npm run build`) and press **Ctrl+F5**. |
| Blank page or login redirect loop | Delete `public/hot` if Vite is not running; check the browser console. |
| Times off by 8 hours (local copy of live data) | Set `DB_TIMEZONE=+00:00` in local `.env`. |
| AI insights: "API key not valid" | Re-copy the key into `.env`, then `php artisan config:clear`. |
| AI insights: usage limit reached (429) | Free-tier limit hit; wait and retry. |
| Changes in `.env` ignored | `php artisan config:clear`. |
| `403 Web access denied` | Only admin and staff can use the web app; enforcers use the mobile app. |

## 19. Development Progress

- [x] Authentication with OTP, password reset, role-based access
- [x] User management
- [x] Violation, violator and vehicle management
- [x] Ticket management with QR code and public ticket page
- [x] Payment recording, voiding, overdue tracking and warnings
- [x] Reports with date filters and CSV export
- [x] Archive and restore
- [x] Attendance, schedules, duty locations and live map
- [x] Face registration and duplicate detection
- [x] In-app notifications
- [x] Dashboard analytics
- [x] Gemini AI dashboard insights
- [x] Deployment on Hostinger
- [ ] Staff and Admin activity logging (`system_logs` is unused)
- [ ] AI detailed analysis that follows the selected period
- [ ] Automated tests ⚠️ to confirm
- [ ] ERD and user manual ⚠️ to confirm

## 20. Project Team

> ⚠️ To confirm — fill in before submission.

| Name | Role | Contact |
|---|---|---|
| *(name)* | *(e.g. Project Manager / Developer)* | *(email)* |

**Repository owner on GitHub:** Kaizoookak

## 21. Academic Information

> ⚠️ To confirm — fill in before submission.

| | |
|---|---|
| Institution | *(school name)* |
| Program / Course | *(program)* |
| Subject | *(Capstone / Thesis subject)* |
| Adviser | *(adviser's name)* |
| Academic year | *(e.g. 2026–2027)* |
| Client / partner office | Road Traffic Management Office, Opol, Misamis Oriental |

---

*This README documents only features found in the source code. Last updated: December 18, 2026.*
