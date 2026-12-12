# Cadence - AI social content, approval and publishing automation

Cadence is a full-stack social media operations platform: it generates on-brand copy with an AI pipeline, validates every claim against the business profile, enforces a human approval gate, and publishes to Facebook and Instagram through a durable, retrying background job system.

Built for the RUDRA Omniverse recruitment assignment. The default publisher is a clearly labelled simulation, so the whole workflow is demonstrable without social API credentials. A real Meta Graph adapter is included and enabled with environment variables.

**Live demo:** _add the deployed URL here after deployment_  
**Demo login:** `demo@cadence.app` / `Demo1234!`  
**Demo video:** _add the screen-recording link here_

---

## What it does

| Area | Capability |
| --- | --- |
| AI generation | Topic, audience, tone, platform and business context → caption, hashtags, CTA and image direction. Regenerate without losing the brief. |
| Guardrails | Deterministic compliance engine catches guarantees, regulated claims, unsupported statistics, banned phrases, placeholders, hashtag overflow and caption overflows. |
| Human approval | `Approve`, `Reject` and `Edit` actions, mandatory rejection reasons, full approval history, and publishing blocked until explicit approval. |
| Publishing | Immediate or scheduled delivery to Facebook and Instagram, per-platform jobs, automatic exponential-backoff retries, manual retry, and duplicate-delivery protection. |
| Operations | Dashboard totals, job monitor with attempt history and idempotency keys, calendar, audit trail, workspace guardrails, team roles and demo reset. |
| Reliability | Postgres is the source of truth. A stale-lock reclaimer plus reconciliation sweeper means a broker outage delays delivery but never loses it. |

---

## Architecture

```
Browser (Next.js App Router + React 19)
   │
   ├── Route handlers (/api/*)            validated with Zod, typed error envelope
   │      │
   │      ├── auth / posts / approvals / jobs / stats
   │      ├── AI graph: guardrails → generate → validate → repair → sanitize → persist
   │      └── publish service: approval gate → versioned idempotency key → job rows
   │
   ├── PostgreSQL (Prisma)
   │      Post, Approval, PublishJob, JobAttempt, Publish, AiRun,
   │      ComplianceReport, ProviderDelivery, Session, AuditLog, Workspace, User
   │
   ├── Queue driver (selectable)
   │      inline  → in-process sweeper + lazy sweep on stats (zero infrastructure)
   │      qstash  → Upstash delayed HTTP with signature verification (Vercel)
   │      bullmq  → Redis worker in Docker / self-hosted
   │
   └── Publishing provider
          mock → labelled simulation, deterministic external IDs, idempotent replay
          meta → Facebook Page / Instagram Business Graph API (optional)
```

### Post lifecycle

```
DRAFT ──submit──▶ PENDING_APPROVAL ──approve──▶ APPROVED
  ▲                    │                           │
  │                    └──reject──▶ REJECTED       ├──schedule──▶ SCHEDULED ──▶ QUEUED
  │                                  │             │                              │
  └──────────── edit revokes approval┘             └────────publish──────────────▶ PROCESSING
                                                                                   │
                                                                        ┌──────────┴──────────┐
                                                                        ▼                     ▼
                                                                    PUBLISHED             FAILED ──retry──▶ QUEUED
```

Any content edit after approval bumps the post version, revokes the approval, cancels active jobs and returns the post to `DRAFT`. A job carries the version it was approved under, so stale work can never deliver edited content.

### Approval and role matrix

| Action | Admin | Manager | Viewer |
| --- | --- | --- | --- |
| Generate / create / edit content | ✅ | ✅ | - |
| Submit for review | ✅ | ✅ | - |
| Approve / reject | ✅ | ✅ | - |
| Publish / schedule / retry | ✅ | ✅ | - |
| Read dashboard, posts, jobs, calendar | ✅ | ✅ | ✅ |
| Workspace settings, demo reset, manual sweeper | ✅ | - | - |

Sessions are opaque random tokens stored as SHA-256 hashes in an HTTP-only cookie. Passwords use bcrypt. Every mutating action writes an `AuditLog` row with the actor.

---

## Compliance engine

`src/lib/ai/compliance.ts` is a deterministic rule engine, not a second AI call. Findings have a severity (`block`, `warn`, `info`), a matched span and a suggestion. Approval is refused while any `block` finding exists, and the same findings are fed back into the AI repair step.

Rules include:

- Absolute guarantees: `guaranteed`, `100%`, `risk-free`, `overnight success`.
- Regulated claims: medical outcomes, `double your revenue`, `guaranteed ROI`, `FDA approved`.
- Statistics and percentages that do not appear in the brand profile.
- Workspace banned phrases (case-insensitive).
- Unfinished placeholders (`{{...}}`, `[insert ...]`, `TODO`).
- Superlatives and competitor comparisons as warnings.
- Platform caption and hashtag limits (strictest selected platform wins).
- Missing CTA, excessive capitals, emoji overload, hashtag normalisation.

Reports are persisted on the post (`ComplianceReport`) and refreshed on every content change or explicit `Validate`.

---

## AI orchestration

The generation pipeline is a typed, persisted graph rather than an opaque framework call:

1. **Guardrails** - load workspace facts, keywords, banned phrases and platform limits.
2. **Generate** - Gemini, Groq, OpenRouter or the deterministic offline copywriter.
3. **Validate** - run the compliance engine on the draft.
4. **Repair** - one bounded repair pass with the structured findings, then re-validate.
5. **Sanitize** - normalise hashtags, trim and score.
6. **Persist** - save the `AiRun` with per-step timings and token usage; link it to the post.

If no key is configured, or the provider times out, the app falls back to the offline copywriter and labels the run as degraded. `AI_PROVIDER=auto` prefers the first configured provider. Every step and provider decision is visible in the in-app AI trace.

---

## Reliability and idempotency

- **Durable first.** A `PublishJob` row is created before any broker call. The broker is an accelerator, not the source of truth.
- **Atomic claim.** Workers claim work with `UPDATE ... SET status='PROCESSING' WHERE status IN ('QUEUED','SCHEDULED') AND "runAt" <= NOW() RETURNING ...`. Only one process can win.
- **Versioned idempotency key.** `cadence:{postId}:{platform}:v{version}` is unique per job. The provider also keeps a `ProviderDelivery` row, so a replay returns the original external post instead of publishing twice.
- **Retries.** Retryable provider errors use exponential backoff with jitter (`JOB_BACKOFF_BASE_MS`, `JOB_BACKOFF_MAX_MS`, `JOB_MAX_ATTEMPTS`). Permanent errors fail immediately. Every attempt is stored in `JobAttempt`.
- **Stale locks.** Jobs stuck in `PROCESSING` past the lease are reclaimed and retried.
- **Reconciliation.** The inline sweeper runs in-process locally; `GET|POST /api/cron/sweeper` is available for Vercel Cron, QStash, UptimeRobot or the BullMQ worker, protected by `CRON_SECRET`.

---

## Local setup

Requirements: Node.js 20.11+, npm, and a PostgreSQL 14+ database.

```bash
# 1. Install
npm install

# 2. Configure
cp .env.example .env
# edit DATABASE_URL and AUTH_SECRET

# 3. Create schema and demo data
npm run db:migrate
npm run db:seed

# 4. Run
npm run dev
# http://localhost:3000
```

The seed creates the **Nordwave Studio** workspace, 13 posts across every status, jobs, attempts, approvals and AI traces, plus three accounts:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `demo@cadence.app` | `Demo1234!` |
| Manager | `maya@cadence.app` | `Demo1234!` |
| Viewer | `reviewer@cadence.app` | `Demo1234!` |

Useful scripts:

```bash
npm run typecheck      # tsc --noEmit
npm test               # Vitest unit suite
npm run build          # prisma generate + next build
npm run db:reset       # drop, migrate and re-seed
npm run worker         # BullMQ worker (QUEUE_DRIVER=bullmq)
```

---

## Environment variables

All optional values have safe defaults; the app boots with an empty `.env` and runs in offline/mock mode.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | PostgreSQL connection string. |
| `AUTH_SECRET` | ✅ | 32+ char secret for session/IP hashing and cookie signing. |
| `APP_URL` | - | Public URL. Set to the HTTPS URL in production so cookies are `Secure`. |
| `CRON_SECRET` | - | Bearer secret for `/api/cron/sweeper` and the internal queue consumer. |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | - | Demo admin created by the seed. |
| `AI_PROVIDER` | - | `auto` (default), `gemini`, `groq`, `openrouter` or `mock`. |
| `GEMINI_API_KEY` / `GROQ_API_KEY` / `OPENROUTER_API_KEY` | - | Any one enables live generation. Without a key the offline copywriter is used and labelled. |
| `AI_TIMEOUT_MS` | - | Per-provider timeout, default 45s. |
| `QUEUE_DRIVER` | - | `inline` (default), `qstash` or `bullmq`. |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `QSTASH_CALLBACK_URL` | - | Required for the QStash driver. |
| `REDIS_URL` | - | Required for BullMQ. |
| `PUBLISH_PROVIDER` | - | `mock` (default) or `meta`. |
| `MOCK_FAILURE_RATE` | - | 0-1 random transient failure rate for the mock provider. The UI can also inject failures per publish. |
| `FACEBOOK_PAGE_ID`, `FACEBOOK_PAGE_ACCESS_TOKEN`, `INSTAGRAM_BUSINESS_ACCOUNT_ID`, `META_GRAPH_VERSION` | - | Required for `PUBLISH_PROVIDER=meta`. |
| `JOB_MAX_ATTEMPTS`, `JOB_BACKOFF_BASE_MS`, `JOB_BACKOFF_MAX_MS` | - | Retry policy. |
| `WORKER_NAME`, `WORKER_CONCURRENCY` | - | Worker identity and concurrency. |

---

## Docker

```bash
docker compose up --build
# app:    http://localhost:3000
# db:     localhost:5432 (cadence / cadence)
# redis:  localhost:6379
```

The compose stack runs a one-shot `migrate` service, the standalone Next.js server, a BullMQ worker, PostgreSQL and Redis. Seed demo data once:

```bash
docker compose run --rm migrate npx tsx prisma/seed.ts
```

Images are multi-stage (`deps → builder → migrate / worker / runner`). The runner uses Next.js standalone output and runs as a non-root user.

---

## Deploy to Vercel + Neon + Upstash QStash

1. **Database** - create a free Neon Postgres project. For Vercel, use the pooled connection string in `DATABASE_URL` (keep `?sslmode=require`).
2. **Migrations** - Prisma migrations should use Neon's **direct** (non-pooler) host. From the repository, run `DATABASE_URL="<neon-direct-url>" npm run db:migrate` and then `DATABASE_URL="<neon-direct-url>" npm run db:seed`. The app can later use the pooled URL.
3. **QStash** - create a free Upstash QStash instance. Set `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `QUEUE_DRIVER=qstash`, and `QSTASH_CALLBACK_URL=https://<your-app>.vercel.app`.
4. **Vercel** - import the repository, add all environment variables, set `APP_URL=https://<your-app>.vercel.app`, `AUTH_SECRET` (32+ random chars) and `CRON_SECRET` (16+ random chars), then deploy.
5. **Cron safety net** - `vercel.json` registers a daily sweep. Vercel sends `Authorization: Bearer $CRON_SECRET`, which the endpoint accepts. QStash performs the real-time delivery.
6. **AI key (optional)** - add one of `GEMINI_API_KEY`, `GROQ_API_KEY` or `OPENROUTER_API_KEY`; otherwise the offline copywriter remains active and is labelled in the UI.

For a Docker/self-hosted deployment, use `QUEUE_DRIVER=bullmq` with the included worker, or keep `inline` for a single-process demo.

> `PUBLISH_PROVIDER=meta` requires a Facebook Page access token with `pages_manage_posts`, an Instagram Business account linked to that Page, and the relevant Meta app review permissions. Until then the mock provider is used and labelled as simulated.

---

## API reference

All responses use a consistent envelope on errors: `{ "error": { "code", "message", "details?", "requestId" } }`. Authentication is the `cadence_session` HTTP-only cookie.

| Method | Path | Role | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | public | DB latency, queue, AI and publisher status. |
| `POST` | `/api/auth/login` | public | Email/password login. |
| `POST` | `/api/auth/logout` | auth | Destroy session. |
| `GET` | `/api/auth/me` | auth | Current user and workspace. |
| `GET` | `/api/workspace` | auth | Workspace profile and guardrails. |
| `PATCH` | `/api/workspace` | admin | Update business profile, keywords, banned phrases, tone. |
| `POST` | `/api/ai/generate` | admin, manager | Run the generation graph; optionally save a draft. |
| `POST` | `/api/ai/validate` | admin, manager | Validate arbitrary draft content. |
| `GET` | `/api/ai/status` | auth | Provider configuration and degraded state. |
| `GET` | `/api/posts` | auth | Filter, search, sort and paginate posts. |
| `POST` | `/api/posts` | admin, manager | Create a draft. |
| `GET` | `/api/posts/:id` | auth | Full detail: approvals, jobs, attempts, publishes, AI trace, audit. |
| `PATCH` | `/api/posts/:id` | admin, manager | Edit content; revokes approval when needed. |
| `DELETE` | `/api/posts/:id` | admin, manager | Delete a draft/rejected/cancelled/failed post. |
| `POST` | `/api/posts/:id/submit` | admin, manager | Submit for review. |
| `POST` | `/api/posts/:id/approve` | admin, manager | Approve; blocked by compliance findings. |
| `POST` | `/api/posts/:id/reject` | admin, manager | Reject with a required reason. |
| `POST` | `/api/posts/:id/publish` | admin, manager | Publish now or schedule; supports simulated failures. |
| `POST` | `/api/posts/:id/cancel` | admin, manager | Cancel active work. |
| `POST` | `/api/posts/:id/duplicate` | admin, manager | Copy a post into a new draft. |
| `POST` | `/api/posts/:id/validate` | admin, manager | Re-run compliance and persist the report. |
| `GET` | `/api/jobs` | auth | Job monitor with status/platform filters. |
| `GET` | `/api/jobs/:id` | auth | Job detail, attempts and idempotency key. |
| `POST` | `/api/jobs/:id/retry` | admin, manager | Re-queue a failed job. |
| `POST` | `/api/jobs/sweep` | admin | Reclaim stale locks and drain due jobs. |
| `GET` | `/api/stats` | auth | Dashboard metrics; also performs a lazy inline sweep. |
| `GET|POST` | `/api/cron/sweeper` | secret | Reconciliation endpoint for schedulers. |
| `POST` | `/api/internal/jobs/publish` | secret / QStash signature | Queue consumer. |
| `POST` | `/api/demo/reset` | admin | Restore the demo dataset. |

---

## Tests

```bash
npm test
```

The Vitest suite (38 tests) covers:

- Compliance rules: guarantees, regulated claims, unsupported vs. documented statistics, banned phrases, placeholders, superlatives, caption limits, CTA warnings and deterministic scoring.
- Hashtag normalisation: hashes, punctuation, duplicates, empty values and the 30-tag cap.
- Lifecycle state machine: happy path, scheduled delivery, retries, approval gating and terminal states.
- Retry backoff: exponential growth, caps, jitter bounds and first-attempt behaviour.
- Idempotency keys: stability, platform/version/post separation.
- Mock publisher: labelled output, delivery persistence, idempotent replay and retryable failures.

`npm run typecheck` and `npm run build` are clean. The repository is expected to pass both before submission.

---

## Demo walkthrough (5 to 7 minutes)

A timed shot list with narration cues is in [`docs/DEMO.md`](docs/DEMO.md). The recorded walkthrough is in [`public/demo/ai-powered-social-demo.mp4`](public/demo/ai-powered-social-demo.mp4) (36 MB).

1. Sign in as the admin; land on the dashboard with seeded totals and recent activity.
2. Open **Jobs** to show published, scheduled and failed jobs with attempt history.
3. Click **Compose**, enter a brief and generate. Show caption, hashtags, CTA, compliance score and the AI trace. Point out the offline/mock labels.
4. Deliberately add a claim such as “guaranteed 100% results” and show the blocking finding. Repair or regenerate.
5. Save the draft, submit it, then approve it. Show the approval timeline and audit entries.
6. Publish immediately with an injected failure; show retry/backoff in the job monitor and the final published permalink.
7. Schedule a second post, show it on the calendar, then publish or leave it scheduled.
8. Sign in as the viewer (`reviewer@cadence.app`) and show that approval/publish controls are unavailable.
9. Close on **Docs** and the architecture summary.

---

## Tradeoffs and limitations

- **Mock publishing by default.** Real Meta publishing is implemented but not enabled without page/IG credentials and app review. This is intentional and clearly labelled, not presented as a live integration.
- **Offline AI fallback.** The deterministic copywriter keeps the demo functional without keys; live model quality is only available once a free key is supplied.
- **Typed custom orchestration instead of LangGraph.** The pipeline is small and deterministic; persisting steps in `AiRun` gives better observability than a framework for this scope.
- **Single workspace per user.** The schema is workspace-scoped and ready for multi-workspace membership, but the UI currently assumes one workspace per account.
- **Inline driver is single-process.** It is ideal for local demos. Production on Vercel should use QStash; Docker should use BullMQ.
- **No media upload.** The image direction is generated as copy; `mediaUrl` accepts a public image URL.
- **Compliance is assistive, not legal advice.** Rules are conservative and explainable, but human review remains mandatory.

---

## Project structure

```
prisma/
  schema.prisma          data model and indexes
  migrations/            SQL migrations
  seed.ts                workspace, users and demo dataset
src/
  app/                   App Router pages and API route handlers
  components/            design system and feature UI
  lib/
    ai/                  provider adapters, graph, compliance, limits
    posts/               CRUD, approval and publish lifecycle
    jobs/                claim/process/retry/sweep, idempotency keys
    publishing/          mock + Meta providers, backoff
    queue/               inline, QStash and BullMQ drivers
    demo/                reset and seed dataset
    client/              typed client payloads
  worker.ts              BullMQ worker entrypoint
  instrumentation.ts     inline sweeper
Dockerfile               multi-stage build
docker-compose.yml       Postgres + Redis + app + worker
vercel.json              deployment and cron config
```

---

## Submission checklist

- [ ] Push this repository to GitHub (public or reviewer-accessible).
- [ ] Deploy to Vercel with Neon Postgres and Upstash QStash.
- [ ] Run migrations and seed against the production database.
- [ ] Set `APP_URL` to the production HTTPS URL, plus `AUTH_SECRET` and `CRON_SECRET`.
- [ ] Verify login, generation, approval, immediate publish, scheduled publish and retry on the live URL.
- [ ] Record the screen walkthrough and add the link at the top of this README.
- [ ] Add the live URL and demo credentials to the submission form.

**Accounts/credentials still required from the submitter:** GitHub repository and access, Vercel account/token, Neon `DATABASE_URL`, Upstash QStash token and signing keys, and (optionally) one free AI provider key. The demo password can stay `Demo1234!` or be changed before seeding.
