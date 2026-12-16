# LendLoop

> **Borrow what you need. Lend what you don't.**

LendLoop is a privacy-first neighborhood tool-lending web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Clerk**, **Convex**, and self-hosted **n8n** workflow automation.

---

## 1. Architecture Overview

```text
┌────────────────────────┐      JWT (Clerk)       ┌───────────────────────────────┐
│   Next.js App Router   │ ─────────────────────► │       Convex Backend          │
│   + Clerk Auth         │ ◄─── Real-time Sync ── │  • Schema & Indexes           │
│   + Tailwind UI        │                        │  • Server-side RBAC (users)   │
└────────────────────────┘                        │  • Public Minimized Query     │
                                                  │  • HTTP Actions (/api/n8n/*)  │
                                                  └──────────┬──────────▲─────────┘
                                                             │          │
                                    HMAC-SHA256 POST         │          │  HMAC-SHA256 GET/POST
                                    (Request Events)         │          │  (Overdue Loans &
                                                             ▼          │   Idempotent Write-Back)
                                                  ┌─────────────────────┴─────────┐
                                                  │   Self-Hosted n8n (Docker)    │
                                                  │  1. Request Notification      │
                                                  │  2. Daily Overdue Reminders   │
                                                  │  3. Dedicated Error Handler   │
                                                  └───────────────────────────────┘
```

### Data Flow Summary
1. **Unauthenticated visitors (`/`)** query `tools.listPublicAvailableTools`, which projects **only** `{ id, name, category, availability }`—no owner IDs, names, emails, or loan history are queried or returned.
2. **Authenticated users** sign in via Clerk. `ConvexProviderWithClerk` attaches the Clerk JWT to every Convex call, and `users.syncCurrentUser` syncs the user into Convex's `users` table with server-assigned roles (`user` or `admin`).
3. **Loan lifecycle events** (`pending`, `approved`, `declined`, `returned`) schedule an internal Convex action (`automation.notifyRequestStatusChange`) that signs a minimal JSON payload with **HMAC-SHA256** and POSTs it to n8n Workflow 1.
4. **Daily overdue checks** run in n8n Workflow 2 (Schedule + Manual Trigger), calling Convex `GET /api/n8n/overdue-loans` with HMAC headers, delivering reminders, and posting idempotent write-backs to `POST /api/n8n/reminder-status` so loans display `"Reminder sent X ago"`.
5. **Workflow failures** route to n8n Workflow 3 (`Error Trigger`), which redacts emails/token-like strings and records structured failure metadata to Convex `POST /api/n8n/automation-events` (visible in the Admin Panel) and an optional external alert webhook.

---

## 2. Local Setup

### Prerequisites
- Node.js 20+ (tested on Node 22)
- Docker Desktop (for local self-hosted n8n)
- Free [Clerk](https://clerk.com) account and [Convex](https://convex.dev) account

### Step 1: Install Dependencies
```bash
npm install
```

### Step 2: Configure Clerk & Convex
1. Create a Clerk application and activate the **Convex integration** in Clerk Dashboard → **Configure → Integrations → Convex**. Copy your **Clerk Frontend API / Issuer URL** (e.g. `https://your-instance.clerk.accounts.dev`).
2. Copy `.env.example` to `.env.local` (for Next.js) and `.env` (for Docker Compose n8n), and populate your Clerk publishable/secret keys.
3. Generate two random secrets (HMAC signing secret & n8n encryption key):
   ```bash
   node -e "console.log('WEBHOOK_SIGNING_SECRET=' + require('crypto').randomBytes(32).toString('hex')); console.log('N8N_ENCRYPTION_KEY=' + require('crypto').randomBytes(24).toString('hex'));"
   ```
   Put both values in `.env`.
4. Start Convex dev backend (auto-populates `NEXT_PUBLIC_CONVEX_URL` in `.env.local`):
   ```bash
   npx convex dev
   ```
5. In a second terminal, set the Convex server environment variables:
   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-instance.clerk.accounts.dev"
   npx convex env set ADMIN_EMAILS "admin@example.com"
   npx convex env set WEBHOOK_SIGNING_SECRET "<your-64-char-hex-secret>"
   npx convex env set N8N_REQUEST_WEBHOOK_URL "https://<your-tunnel-or-n8n-host>/webhook/lendloop-request-events"
   ```
   *(Note: Because Convex Cloud executes actions from Convex's infrastructure, expose local n8n port 5678 via `cloudflared tunnel --url http://localhost:5678` or `ngrok http 5678` to test outbound Convex → local n8n webhooks live.)*

### Step 3: Run Next.js
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### Step 4: Start Local n8n & Import Workflows
1. Set `CONVEX_HTTP_ACTIONS_URL` in `.env` to your Convex HTTP Actions URL (ends in `.convex.site`, e.g., `https://your-deployment.convex.site`).
2. Start n8n:
   ```bash
   docker compose up -d
   ```
3. Open [http://localhost:5678](http://localhost:5678), create your local owner account, and import the 3 JSON files from `n8n/workflows/` (**Create Workflow → ⋮ → Import from File**):
   - `n8n/workflows/error-handler.json` *(keep inactive — Error Workflows trigger automatically on failure)*
   - `n8n/workflows/request-notification.json` *(link **Error Workflow** in Settings → Save & toggle **Active**)*
   - `n8n/workflows/overdue-reminders.json` *(link **Error Workflow** in Settings → Save & toggle **Active**, or click **Test workflow** via Manual Trigger)*

### Step 5: Testing `user` and `admin` Roles Locally
- **Automatic Admin Bootstrapping:** Any user whose Clerk email matches `ADMIN_EMAILS` in Convex env vars is automatically assigned `role: "admin"` upon sign-in.
- **CLI Promotion/Demotion:** Toggle any synced user's role locally without touching client code:
  ```bash
  npx convex run users:setUserRoleByEmail '{"email":"reviewer@example.com","role":"admin"}'
  npx convex run users:setUserRoleByEmail '{"email":"reviewer@example.com","role":"user"}'
  ```
- **Testing Overdue Reminders:** Create and approve a borrow request with `endDate` before today, then click **Test workflow** on **LendLoop - Daily Overdue Reminders**. Re-running it the same day verifies idempotency (Convex skips already-reminded loans and returns `{ duplicate: true }` on retried write-backs).

### Verification Commands
```bash
npm test          # Vitest unit tests (HMAC, RBAC, date overlap, idempotency, workflow hygiene)
npm run typecheck # TypeScript strict check
npm run lint      # ESLint
npm run build     # Next.js production build
```

---

## 3. Environment Variables Reference

| Variable | Where Set | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | Clerk frontend publishable key |
| `CLERK_SECRET_KEY` | `.env.local` | Clerk server secret key |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | Convex deployment URL (`.convex.cloud`) |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | Clerk Frontend API URL for JWT verification |
| `ADMIN_EMAILS` | Convex env | Comma-separated emails granted `admin` role on sync |
| `WEBHOOK_SIGNING_SECRET` | Convex env & `.env` | Shared HMAC-SHA256 secret for bidirectional signing |
| `N8N_REQUEST_WEBHOOK_URL` | Convex env | n8n Workflow 1 webhook endpoint URL |
| `N8N_ENCRYPTION_KEY` | `.env` | Encryption key for n8n credentials at rest |
| `CONVEX_HTTP_ACTIONS_URL` | `.env` | Convex HTTP Actions base URL (`.convex.site`) |
| `NOTIFICATION_WEBHOOK_URL` | `.env` (optional) | External sink for notifications (falls back to structured logs) |
| `ERROR_ALERT_WEBHOOK_URL` | `.env` (optional) | External alert sink for Workflow 3 failures |

---

## 4. Security & Data-Minimization Decisions

- **Server-Side RBAC (`convex/lib/auth.ts`):** Every authenticated query and mutation derives caller identity exclusively from `ctx.auth.getUserIdentity()`. Client-supplied `userId`, `role`, or `isTrustedLender` values are never trusted. `requireUser(ctx)`, `requireAdmin(ctx)`, and ownership/state-transition assertions enforce all rules server-side.
- **Strict Public Data Minimization (`convex/tools.ts`):** `listPublicAvailableTools` returns only `{ id, name, category, availability }`. Authenticated tool browsing also omits owner email addresses.
- **Bidirectional HMAC-SHA256 & Replay Protection (`convex/lib/hmac.ts`):** Every Convex ↔ n8n HTTP call signs `${unixTimestamp}.${rawBody}` with `WEBHOOK_SIGNING_SECRET`, verifies with constant-time comparison (`timingSafeEqualHex` / `crypto.timingSafeEqual`), and rejects timestamps skewed by more than 5 minutes (300s).
- **Idempotent Write-Backs (`convex/automation.ts`):** All n8n write-backs carry deterministic `idempotencyKey` values (e.g., `overdue:${loanId}:${YYYY-MM-DD}`) indexed in `automationEvents.by_idempotency_key`. Retries return `200 OK` with `{ duplicate: true }` without duplicating records or reminders.
- **Secret Hygiene & Safe Error Handling:** Exported workflow JSONs contain zero hardcoded secrets—all runtime secrets come from container environment variables (`$env.*`). Every n8n HTTP node enables `retryOnFail` with backoff, and Workflow 3 redacts emails and token-like substrings before recording failure context.

---

## 5. Production Readiness Note

Before deploying LendLoop into a production or compliance-regulated environment, the following changes should be made:

1. **Secrets Management & Key Rotation:** Store `WEBHOOK_SIGNING_SECRET`, Clerk keys, and `N8N_ENCRYPTION_KEY` in a managed secrets manager (AWS Secrets Manager / GCP Secret Manager / Vault) and support dual-key HMAC verification (`WEBHOOK_SIGNING_SECRET_CURRENT` + `WEBHOOK_SIGNING_SECRET_PREVIOUS`) for zero-downtime rotation.
2. **Managed / Clustered n8n:** Replace single-container Docker SQLite n8n with n8n in **queue mode** backed by PostgreSQL + Redis, behind TLS and IP allowlisting/WAF, with automated encrypted backups.
3. **Production Transactional Email:** Replace the mock/webhook notification sink with a verified transactional email provider (Postmark, Resend, or AWS SES) configured with SPF, DKIM, and DMARC, plus bounce/complaint handling.
4. **Rate Limiting & Edge Security Headers:** Add per-IP/per-user rate limiting on Clerk auth routes and Convex HTTP Actions, plus a strict Content-Security-Policy (CSP), HSTS, and CORS policy.
5. **Observability & Alerting:** Ship structured logs and traces to Sentry/Datadog/OpenTelemetry, wire n8n Workflow 3 to PagerDuty/Slack on-call channels, and add dead-letter alerting for failed outbound Convex actions.
6. **Audit Log Retention & Compliance:** Define retention/archival policies for `automationEvents` and loan records, add immutable admin action audit logging (recording who toggled Trusted Lender or removed a listing), and encrypt backups with customer-managed KMS keys.
