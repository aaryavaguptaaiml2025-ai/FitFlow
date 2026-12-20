# GymFlow — Gym Management & Membership Automation System

A lightweight, free & open-source Gym Management and Membership Automation System built for small and medium-sized gyms. Members register via your gym's QR code and pay directly to your existing UPI QR code with manual owner verification — **no payment gateways, no WhatsApp, no paid APIs**.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide React, React Router, Recharts, `qrcode`
- **Backend:** Node.js, Express, TypeScript, Zod, Helmet, CORS, `express-rate-limit`, Multer
- **Database, Auth & Storage:** Supabase PostgreSQL (with Row Level Security & atomic PL/pgSQL RPCs), Supabase Auth, Supabase Storage
- **Hosting (free tiers):** Vercel (frontend), Supabase (DB/Auth/Storage), Render / Railway / local (backend)

## Folder Structure

```
.
├── backend/                  # Express + TypeScript API
│   ├── src/
│   │   ├── config/           # env validation & Supabase admin client
│   │   ├── middleware/       # JWT owner auth, rate limiting, error handler
│   │   ├── routes/           # auth, dashboard, members, plans, payments, reports, settings, public
│   │   ├── services/         # expiry status sweep & Supabase Storage uploads
│   │   └── utils/            # date/expiry math, Zod schemas, CSV escaping, errors
│   └── tests/                # Node test runner unit tests
├── frontend/                 # React + Vite + Tailwind CSS dashboard & public pages
│   └── src/
│       ├── components/       # Layout sidebar & reusable UI components
│       ├── context/          # Supabase Auth context
│       ├── lib/              # API client, formatting, UPI URI & date helpers
│       └── pages/            # auth, owner dashboard, and public QR/UPI flows
└── supabase/
    ├── migrations/
    │   └── 001_initial_schema.sql
    └── seed.sql
```

## Quick Start (Local Development)

### 1. Set up Supabase (Free Tier)

1. Create a new project at [supabase.com](https://supabase.com).
2. Go to **SQL Editor** and run the full contents of [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
   - This creates all 7 tables (`gyms`, `users`, `gym_settings`, `membership_plans`, `members`, `memberships`, `payments`), indexes, partial unique UTR constraint, strict RLS policies, storage buckets (`gym-qr-codes`, `payment-proofs`), and atomic RPC functions (`approve_payment_atomic`, `reject_payment_atomic`, `sync_membership_statuses`, `generate_member_code`).
3. Go to **Project Settings → API** and copy:
   - `Project URL`
   - `anon public` key
   - `service_role` secret key (keep strictly on the backend!)

### 2. Configure Environment Variables

Copy the example files and fill in your Supabase keys:

- `backend/.env` (from `backend/.env.example`):
  ```env
  PORT=5000
  NODE_ENV=development
  FRONTEND_URL=http://localhost:5173
  EXPIRY_SWEEP_INTERVAL_MINUTES=60
  SUPABASE_URL=https://your-project-ref.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
  SUPABASE_ANON_KEY=your-anon-key
  ```
- `frontend/.env` (from `frontend/.env.example`):
  ```env
  VITE_API_URL=http://localhost:5000
  VITE_SUPABASE_URL=https://your-project-ref.supabase.co
  VITE_SUPABASE_ANON_KEY=your-anon-key
  ```

### 3. Install Dependencies

```bash
npm --prefix backend install
npm --prefix frontend install
```

### 4. Run Backend & Frontend

In two terminals:

```bash
# Terminal 1 — API server (http://localhost:5000)
npm run dev:backend

# Terminal 2 — React app (http://localhost:5173)
npm run dev:frontend
```

### 5. First-Time Gym Setup

1. Open `http://localhost:5173/register` and create your gym owner account.
2. Sign in at `/login`.
3. Go to **Membership Plans** and add your plans (Monthly, Quarterly, Half-Yearly, Yearly, or Custom duration).
4. Go to **Settings & QR Codes**:
   - Upload your existing **UPI QR image** and enter your **UPI ID**.
   - Download or print your unique **Member Registration QR poster** (`/join/<your-gym-slug>`).
5. Members scan the QR code, register, pay using your UPI QR, and enter their UTR number (with optional screenshot).
6. Open **Pending Verification**, confirm the transaction in your bank/UPI app, and click **Approve** or **Reject**.

## Security & Integrity Highlights

- **Strict Gym Isolation:** Every owner endpoint verifies the Supabase JWT, resolves `gym_id` from `public.users`, scopes all queries to that `gym_id`, and is backed by Supabase RLS policies on all tables.
- **Server-Side Fee Calculation:** Membership prices are always looked up from `membership_plans` on the server — never trusted from the registration form.
- **No Auto-Approvals:** UTR submission always sets status to `pending_verification`. Only the authorized gym owner can approve or reject.
- **Duplicate UTR & Double-Approval Prevention:** Partial unique index `(gym_id, lower(trim(utr_number)))` plus `SELECT ... FOR UPDATE` row locking inside `approve_payment_atomic`.
- **Safe Early Renewals:** Renewing an active membership starts the new period on `existing.end_date + 1 day`, never shortening remaining days.
- **Private Payment Proofs:** Payment screenshots are stored in a private bucket and viewed only via 15-minute signed URLs generated for the owning gym.
- **Opaque Member Payment Links:** Members access `/pay/:submission_token` via a 48-char random token — no sequential IDs or cross-member reads.
- **CSV Formula Injection Protection:** Exported CSVs neutralize leading `=`, `+`, `-`, `@` characters.

## Running Tests & Production Builds

```bash
npm run test:backend
npm run build
```

## Free Deployment Guide

- **Frontend (Vercel):** Import the repo, set Root Directory to `frontend`, add `VITE_API_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`, and deploy. (`frontend/vercel.json` handles SPA routing.)
- **Backend (Render / Railway / Koyeb free tier):** Set Root Directory to `backend`, Build Command `npm install && npm run build`, Start Command `npm start`, set `FRONTEND_URL` to your Vercel domain, and add `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`.
