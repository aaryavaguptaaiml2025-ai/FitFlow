# FitFlow — Launch Handoff Report

Final launch-milestone hardening pass completed for **FitFlow**. Existing flows (Supabase Auth owner dashboard, HMAC member sessions, Smart QR Access, manual UPI verification with atomic approval, CSV import/export, and brute-force login protection) remain intact.

---

## (a) Files Changed / Created

### Backend
- `backend/src/config/env.ts` — Stripped wildcard `*` from CORS allowlist (`allowedOrigins`); added optional `SENTRY_DSN`.
- `backend/src/utils/logger.ts` *(new)* — Structured JSON request logger (`requestLogger`), recursive token/PII redaction (`redactLogString`, `redactObject`), and opt-in `captureBackendException` hook behind `SENTRY_DSN`.
- `backend/src/middleware/errorHandler.ts` — Wired `captureBackendException` (no raw stack traces sent to clients), added `413` payload-too-large handler.
- `backend/src/middleware/rateLimit.ts` — Added `publicReadLimiter` for `/api/public/payments/:token` GET lookups.
- `backend/src/app.ts` — Enforced strict middleware order: `trust proxy (1)` → `helmet()` → strict CORS allowlist (no `*`) → `requestLogger` → tight `10kb` default JSON limit (`512kb` only on `/api/members/import` and `/api/members/import/preview`) → `generalApiLimiter` → `/api/health` → routes → 404 JSON → generic 500 JSON.
- `backend/src/routes/plans.routes.ts` — `DELETE /:id` now returns `404` if plan doesn't exist in the owner's gym.
- `backend/src/routes/members.routes.ts` — Added `.eq('gym_id', gymId)` to member creation rollback deletes.
- `backend/src/routes/public.routes.ts` — Added `publicReadLimiter` on `GET /payments/:token`, added `.eq('gym_id', gym.id)` to rollback deletes, and `.eq('gym_id', payment.gym_id)` to payment submission update.
- `backend/src/routes/access.routes.ts` — Validated `member_id` query filter as UUID before querying; added `DELETE /api/access/member/account` (deletes photo & QR tokens; hard-deletes member if no protected payments, otherwise anonymizes PII while preserving ledger rows).
- `backend/src/routes/settings.routes.ts` — Added `DELETE /api/settings/account` (requires exact `confirm_slug` match; removes storage objects, deletes gym with DB cascade, deletes user profile and Supabase Auth user).
- `backend/tests/logger.test.ts` *(new)* — Unit tests verifying redaction of bearer tokens, payment tokens, invite codes, emails, phones, and sensitive keys.

### Frontend
- `frontend/index.html` — Added `viewport-fit=cover`, meta description, Open Graph (`og:title`, `og:description`, `og:type`, `og:image`), and Twitter card tags.
- `frontend/src/index.css` — Added `overflow-x: hidden`, visible `:focus-visible` ring, `pt-safe`/`pb-safe` safe-area utilities, `44px` minimum mobile tap targets on buttons/inputs, and `text-base sm:text-sm` (`16px` on mobile) on `.input-field` to prevent iOS Safari auto-zoom.
- `frontend/src/lib/api.ts` — Added 35s request timeout with friendly cold-start/wake-up messaging and `502`/`503` wake-up handling.
- `frontend/src/lib/observability.ts` *(new)* — Opt-in frontend error-tracking hook behind `VITE_SENTRY_DSN` with PII/token redaction.
- `frontend/src/components/ui/ErrorBoundary.tsx` *(new)* — React Error Boundary (500 fallback UI with reload and home actions).
- `frontend/src/components/ui/Spinner.tsx` — Added `role="status"`, `aria-live="polite"`, and slow-network/cold-start hint after 4 seconds.
- `frontend/src/components/layout/AppLayout.tsx` — Switched `min-h-screen` → `min-h-dvh`, added `pt-safe` on sticky header.
- `frontend/src/components/layout/Sidebar.tsx` — Switched `lg:h-screen` → `lg:h-dvh`.
- `frontend/src/pages/public/NotFoundPage.tsx` *(new)* — Dedicated 404 page (replaces silent redirect to `/`).
- `frontend/src/pages/public/LegalPage.tsx` *(new)* — Routed `/privacy`, `/terms`, and `/refund` pages with `[TODO: ...]` placeholders and essential session/HMAC storage notice.
- `frontend/src/pages/auth/ResetPasswordPage.tsx` *(new)* — Handles Supabase password reset redirects, expired links, and password updates cleanly.
- `frontend/src/pages/auth/LoginPage.tsx` — Added Forgot Password flow, `min-h-dvh`, `pb-safe`, legal links footer, and accessible `role="alert"`.
- `frontend/src/pages/auth/RegisterOwnerPage.tsx` — Added required Privacy/Terms/Refund consent checkbox and fixed `gym_slug` mobile input font size (`text-base sm:text-sm`).
- `frontend/src/pages/public/PublicRegisterPage.tsx` — Added required Privacy/Terms consent checkbox before submission.
- `frontend/src/pages/owner/SettingsPage.tsx` — Added Danger Zone permanent gym account & data deletion UI with exact slug confirmation.
- `frontend/src/context/AuthContext.tsx` — Added `requestPasswordReset(email)` helper.
- `frontend/src/App.tsx` — Wrapped app in `ErrorBoundary`, wired `/privacy`, `/terms`, `/refund`, `/reset-password`, real 404 `NotFoundPage`, and switched `min-h-screen` → `min-h-dvh`.

### CI & Documentation
- `.github/workflows/ci.yml` *(new)* — Push/PR workflow running `npm ci`, backend typecheck/build/tests, frontend production build, and non-blocking `npm audit`.
- `README.md` — Added Sentry hook documentation, rollback steps, and 12-prompt LLM sanity-check list (noting zero live LLM endpoints exist currently).
- `LAUNCH_HANDOFF.md` *(new)* — This launch handoff summary.

---

## (b) Mobile UI/UX & Accessibility Bugs Found & Fixed

1. **`100vh` browser-bar cutoff** on iOS Safari / Android Chrome: replaced `min-h-screen` and `lg:h-screen` with `min-h-dvh` / `lg:h-dvh` in `App.tsx`, `AppLayout.tsx`, `Sidebar.tsx`, `LoginPage.tsx`, `ResetPasswordPage.tsx`, `LegalPage.tsx`, `NotFoundPage.tsx`, and `ErrorBoundary.tsx`.
2. **Missing safe-area insets** on notched/gesture-bar devices: added `viewport-fit=cover` in `index.html` and `pt-safe` / `pb-safe` utilities.
3. **iOS input auto-zoom**: `.input-field` and `RegisterOwnerPage` `gym_slug` used `text-sm` (`14px`); updated to `text-base sm:text-sm` (`16px` on mobile).
4. **Tiny tap targets (<44px)**: enforced `min-h-[44px]` on mobile for `.btn-primary`, `.btn-accent`, `.btn-secondary`, `.btn-danger`, `.input-field`, and auth/legal nav links.
5. **Horizontal overflow protection**: added `overflow-x: hidden` on `html`/`body` and `min-w-0` on auth/flex containers.
6. **Keyboard focus & ARIA semantics**: added global `:focus-visible` outline (`#A6D957`), `role="alert"` on error banners, `role="status"` / `aria-live="polite"` on `Spinner`, and `aria-hidden="true"` on decorative icons.

---

## (c) Test, Build & Dependency Audit Results

- **Backend `npm run typecheck`**: PASS (0 errors).
- **Backend `npm run build`**: PASS (0 errors).
- **Backend `npm test`**: PASS (**66/66 tests across 15 suites**, 0 failed).
- **Frontend `tsc -b`**: PASS (0 errors).
- **Frontend `vite build`**: Blocked in local sandbox strictly by `EPERM` when Vite attempts to read `frontend/.env`. Run `npm run build` locally or push to GitHub Actions (`.github/workflows/ci.yml`) to confirm the final Vite bundle.
- **Git history secret check**: Only `.env.example` templates appear in git history; zero `.env` or secret files committed.
- **Frontend source secret check**: Zero references to `SERVICE_ROLE` in `frontend/src`.
- **LLM endpoints**: None exist in this codebase (zero LLM outage risk to QR access or dashboard).
- **Client-side image resize/EXIF stripping**: Already implemented in `frontend/src/lib/image.ts` (`resizeAndStripImage`).
- **Dependency audits (`npm audit`)**:
  - **Backend**: `1 high` (`zod`) — fix requires **semver-major** upgrade to `zod@4.6.7`. Kept on `zod@3.x` to avoid breaking upgrades; schedule major upgrade post-launch.
  - **Frontend**: `1 high`, `1 moderate` (`react-router` / `react-router-dom`) — fix requires **semver-major** upgrade to `react-router-dom@7.18.8`. Kept on `react-router-dom@6.x` to avoid breaking upgrades; schedule major upgrade post-launch.

---

## (d) Remaining `[TODO]` Placeholders

Search for `[TODO:` in `frontend/src/pages/public/LegalPage.tsx`:
- `[TODO: Operator Legal Name]`
- `[TODO: Registered Business Address]`
- `[TODO: support@yourdomain.com]`
- `[TODO: Effective Date]`
- `[TODO: privacy@yourdomain.com]`
- `[TODO: Grievance Officer Name & Contact Details]`
- `[TODO: Insert legal review clause for limitation of liability, governing law, and jurisdiction]`
- `[TODO: Specify exact SaaS billing cycle, cancellation notice period, refund eligibility window, and processing timeline]`

---

## (e) Manual Dashboard, Domain & Legal Steps for Founder

1. **Supabase Dashboard**:
   - Under **Authentication → URL Configuration**, add your production domain(s) and `https://<your-domain>/reset-password` to Redirect URLs.
   - Confirm email templates use the right Site URL and sender address.
   - Verify RLS is enabled and all migrations (`001`–`007`) are applied (`GET /api/health` should return `"schema_ok": true`).
2. **Render (Backend)**:
   - Set exact `FRONTEND_URL` allowlist (comma-separated origins, **never** `*`).
   - Confirm `ACCESS_SESSION_SECRET` is set to a strong random 32+ char secret (separate from `SUPABASE_SERVICE_ROLE_KEY`).
   - Optional: set `SENTRY_DSN` and attach your Sentry SDK initialization.
3. **Vercel (Frontend)**:
   - Confirm `VITE_API_URL` (origin only, no `/api`), `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_ENABLE_SMART_ACCESS`.
   - Optional: set `VITE_SENTRY_DSN`.
   - Connect your custom domain and verify HTTPS + Open Graph preview.
4. **Local Build Verification**:
   - Run `npm run build` in `frontend/` (since the sandbox blocks reading `frontend/.env`).
5. **Legal Review**:
   - Replace every `[TODO: ...]` in `LegalPage.tsx` with your actual legal entity details, grievance officer, refund rules, and counsel-reviewed terms before charging customers.
6. **Dependency Upgrades (Post-Launch Maintenance)**:
   - Plan tested major-version upgrades for `zod` v4 (backend) and `react-router-dom` v7 (frontend).
