import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Cpu,
  Database,
  KeyRound,
  Layers,
  Repeat,
  Rocket,
  ShieldCheck,
  Terminal,
  Users,
  Workflow,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";
export const metadata = { title: "How it works" };

const PIPELINE = [
  {
    step: "01",
    title: "Grounded brief",
    body: "Topic, audience, tone, platforms, keywords and the workspace business facts are assembled into a guarded prompt.",
  },
  {
    step: "02",
    title: "AI generation",
    body: "Gemini, Groq or OpenRouter writes the caption, hashtags, CTA and image direction. A deterministic offline writer keeps the demo functional without keys.",
  },
  {
    step: "03",
    title: "Claim validation",
    body: "A rule engine blocks guarantees, regulated claims, unsupported statistics and banned phrases, and enforces per-platform limits.",
  },
  {
    step: "04",
    title: "Repair & sanitise",
    body: "If the model introduced a blocker, the orchestrator repairs it, re-validates and normalises hashtags before persisting.",
  },
  {
    step: "05",
    title: "Human approval",
    body: "Submission and approval are explicit, role-checked actions. Editing approved content revokes approval and bumps the version.",
  },
  {
    step: "06",
    title: "Durable publishing",
    body: "One job per platform is claimed atomically, delivered through an idempotent provider adapter, retried with backoff and recorded forever.",
  },
];

const AI_STEPS = [
  "guardrails — load brand facts and banned phrases",
  "generate — call the selected language model",
  "validate — deterministic claim and platform checks",
  "repair — targeted rewrite when a blocker is found",
  "sanitize — normalise hashtags, trim, re-score",
  "persist — save the run, findings and node trace",
];

const ROLES = [
  { role: "ADMIN", can: "Everything: generate, edit, submit, approve, publish, settings, demo reset, manual sweeper." },
  { role: "MANAGER", can: "Generate, edit, submit, approve/reject, publish, schedule, retry jobs. Cannot change brand settings." },
  { role: "VIEWER", can: "Read-only: dashboard, posts, compliance reports, jobs and calendars." },
];

const ENDPOINTS = [
  ["POST", "/api/auth/login", "Email + password session login"],
  ["POST", "/api/ai/generate", "Run the orchestration graph and return a draft"],
  ["POST", "/api/ai/validate", "Live compliance check for unsaved copy"],
  ["GET/POST", "/api/posts", "List or create posts"],
  ["GET/PATCH/DELETE", "/api/posts/:id", "Detail, edit (revokes approval) or delete"],
  ["POST", "/api/posts/:id/submit", "Request approval (blocked by blockers)"],
  ["POST", "/api/posts/:id/approve", "Explicit approval, re-runs compliance"],
  ["POST", "/api/posts/:id/reject", "Reject with a required reason"],
  ["POST", "/api/posts/:id/publish", "Publish now or schedule"],
  ["POST", "/api/posts/:id/cancel", "Cancel pending delivery"],
  ["POST", "/api/posts/:id/validate", "Persist a fresh compliance report"],
  ["GET", "/api/jobs", "Paginated job monitor with counts"],
  ["GET", "/api/jobs/:id", "Full attempt history and idempotency metadata"],
  ["POST", "/api/jobs/:id/retry", "Manual retry of a failed/cancelled job"],
  ["POST", "/api/jobs/sweep", "Admin: reclaim stale locks and drain due jobs"],
  ["GET", "/api/stats", "Dashboard aggregates (also ticks the inline sweeper)"],
  ["GET", "/api/health", "DB connectivity and runtime configuration"],
];

const ENV_VARS = [
  ["DATABASE_URL", "PostgreSQL connection string", "required"],
  ["AUTH_SECRET", "Session/IP hashing secret (16+ chars)", "required"],
  ["APP_URL", "Public base URL", "http://localhost:3000"],
  ["QUEUE_DRIVER", "inline · qstash · bullmq", "inline"],
  ["QSTASH_TOKEN / signing keys", "Upstash delayed HTTP queue", "optional"],
  ["REDIS_URL", "BullMQ connection", "optional"],
  ["GEMINI_API_KEY", "Free-tier Gemini generation", "optional"],
  ["GROQ_API_KEY / OPENROUTER_API_KEY", "Alternative free model providers", "optional"],
  ["PUBLISH_PROVIDER", "mock · meta", "mock"],
  ["META_* / FACEBOOK_*", "Live Facebook + Instagram credentials", "optional"],
  ["JOB_MAX_ATTEMPTS / BACKOFF_*", "Retry policy", "4 / 4s → 300s"],
];

export default function DocsPage() {
  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={
          <>
            <BookOpen className="h-3 w-3 text-violet-300" /> Architecture & operating guide
          </>
        }
        title="How Cadence works"
        description="A human-in-the-loop content pipeline: grounded generation, deterministic claim checks, explicit approval, then durable scheduled delivery with retries and idempotency."
        actions={
          <>
            <Badge tone="brand" dot>
              Next.js 15 · PostgreSQL · Prisma
            </Badge>
            <Link
              href="/compose"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-violet-400/40 bg-gradient-to-b from-violet-500 to-violet-600 px-4 text-sm font-medium text-white transition-colors hover:from-violet-400"
            >
              <Rocket className="h-3.5 w-3.5" /> Try the composer
            </Link>
          </>
        }
      />

      <Card className="mb-4">
        <CardHeader>
          <div>
            <CardTitle>The end-to-end pipeline</CardTitle>
            <p className="mt-1 text-[11px] text-muted">Six stages, with a hard human gate before anything is delivered.</p>
          </div>
          <Workflow className="h-4 w-4 text-violet-300" />
        </CardHeader>
        <CardContent>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {PIPELINE.map((item) => (
              <div key={item.step} className="rounded-xl border border-line bg-white/[0.015] p-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] text-violet-300">{item.step}</span>
                  <p className="text-[11px] font-medium text-ink">{item.title}</p>
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{item.body}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Architecture</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Server-first Next.js with a plain service layer.</p>
            </div>
            <Layers className="h-4 w-4 text-sky-300" />
          </CardHeader>
          <CardContent className="space-y-2.5 text-[11px] text-muted">
            <LayerRow label="App Router" value="Server components fetch the session; client views own interaction, polling and toasts." />
            <LayerRow label="API routes" value="Every mutation is a typed route wrapped by withApi: Zod validation, same-origin guard, typed error envelope, request IDs." />
            <LayerRow label="Service layer" value="posts/service, jobs/service, ai/graph, publishing/*. Routes stay thin; business rules are testable in isolation." />
            <LayerRow label="Database" value="PostgreSQL via Prisma. Posts, approvals, jobs, attempts, publishes, AI runs and audit logs are all relational." />
            <LayerRow label="Queue" value="The Postgres job row is the source of truth. Inline, QStash or BullMQ are interchangeable delivery hints." />
            <LayerRow label="Publisher" value="A labelled mock adapter by default; a Meta Graph adapter can be enabled with page credentials." />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>AI orchestration</CardTitle>
              <p className="mt-1 text-[11px] text-muted">A typed graph with a persisted trace on every run.</p>
            </div>
            <Cpu className="h-4 w-4 text-violet-300" />
          </CardHeader>
          <CardContent>
            <ol className="space-y-2">
              {AI_STEPS.map((step, index) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-violet-400/25 bg-violet-500/10 font-mono text-[9px] text-violet-200">
                    {index + 1}
                  </span>
                  <p className="text-[11px] leading-relaxed text-muted">{step}</p>
                </li>
              ))}
            </ol>
            <div className="mt-3 rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
              <p className="text-[10px] leading-relaxed text-muted">
                The run, its findings and per-node latency are stored in <code className="font-mono text-ink">AiRun</code>{" "}
                and rendered on the post detail page. If the model ignores the brief, the repair pass rewrites only
                the offending span; blockers never reach approval.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Compliance engine</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Deterministic, not another LLM call.</p>
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
          </CardHeader>
          <CardContent className="space-y-2">
            {[
              ["Guarantees", "“guaranteed”, “risk-free”, “100%” and similar absolute promises block approval."],
              ["Regulated claims", "Health, income and legal assurances are flagged for human review."],
              ["Unsupported statistics", "Any number must be traceable to the brand facts or is blocked."],
              ["Banned phrases", "Workspace-specific phrases are matched case-insensitively."],
              ["Platform limits", "Instagram 2,200 characters and 30 hashtags; Facebook limits and hashtag hygiene."],
              ["Scoring", "Findings produce a 0–100 brand score plus block/warn/info severities."],
            ].map(([title, body]) => (
              <div key={title} className="flex gap-2.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <div>
                  <p className="text-[11px] font-medium text-ink">{title}</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-muted">{body}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Reliability & idempotency</CardTitle>
              <p className="mt-1 text-[11px] text-muted">What happens when a worker, broker or provider fails.</p>
            </div>
            <Repeat className="h-4 w-4 text-amber-300" />
          </CardHeader>
          <CardContent className="space-y-2.5">
            <LayerRow label="Atomic claim" value="UPDATE … WHERE status IN (QUEUED, SCHEDULED) RETURNING means exactly one worker wins. No distributed lock needed." />
            <LayerRow label="Durable rows" value="Jobs live in Postgres before the broker is called. A broker outage delays delivery; it never loses it." />
            <LayerRow label="Exponential backoff" value="Retryable 429/504 errors reschedule the same job with capped exponential delays until maxAttempts." />
            <LayerRow label="Stale lock recovery" value="PROCESSING rows with an expired lock are re-queued by the reconciliation sweeper after a worker crash." />
            <LayerRow label="Idempotency" value="cadence:{postId}:{platform}:v{version} is unique per job and enforced again by the provider delivery store, so retries cannot double-post." />
            <LayerRow label="Approval versioning" value="A job whose postVersion no longer matches the post is cancelled before it calls the provider." />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Data model</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Relational by design — no JSON-only queue state.</p>
            </div>
            <Database className="h-4 w-4 text-sky-300" />
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5 text-[10px] leading-relaxed text-muted">
              {[
                "Workspace → Users, Posts, AiRuns, AuditLogs, ProviderDeliveries",
                "Post → Approvals, PublishJobs, Publishes",
                "PublishJob → JobAttempts, Publish (1:1), unique idempotencyKey",
                "Publish → externalPostId, permalink, provider, publishedAt",
                "Session → hashed opaque token, expiry, lastSeenAt",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-sky-400" />
                  <code className="font-mono text-[9.5px] text-muted">{line}</code>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[10px] leading-relaxed text-faint">
              Every status change also writes an <code className="font-mono text-muted">AuditLog</code>, which powers
              the dashboard activity feed and the post-level audit trail.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle>Roles</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Enforced on the server, not just hidden in the UI.</p>
            </div>
            <Users className="h-4 w-4 text-faint" />
          </CardHeader>
          <CardContent className="space-y-2">
            {ROLES.map((role) => (
              <div key={role.role} className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
                <Badge tone={role.role === "ADMIN" ? "brand" : role.role === "MANAGER" ? "info" : "neutral"}>
                  {role.role}
                </Badge>
                <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{role.can}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <div>
            <CardTitle>API surface</CardTitle>
            <p className="mt-1 text-[11px] text-muted">
              Typed JSON envelope: success payloads are plain, errors are{" "}
              <code className="font-mono">{`{ error: { code, message, details, requestId } }`}</code>.
            </p>
          </div>
          <Terminal className="h-4 w-4 text-faint" />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[620px] text-left">
              <thead>
                <tr className="border-b border-line text-[9px] uppercase tracking-[0.16em] text-faint">
                  <th className="pb-2 pr-4 font-semibold">Method</th>
                  <th className="pb-2 pr-4 font-semibold">Path</th>
                  <th className="pb-2 font-semibold">Purpose</th>
                </tr>
              </thead>
              <tbody>
                {ENDPOINTS.map(([method, path, purpose]) => (
                  <tr key={path} className="border-b border-line/50 last:border-0">
                    <td className="py-1.5 pr-4">
                      <span className="font-mono text-[9px] text-violet-300">{method}</span>
                    </td>
                    <td className="py-1.5 pr-4">
                      <code className="font-mono text-[10px] text-ink">{path}</code>
                    </td>
                    <td className="py-1.5 text-[10px] text-muted">{purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Environment contract</CardTitle>
              <p className="mt-1 text-[11px] text-muted">Safe defaults keep the app bootable with only a database and secret.</p>
            </div>
            <KeyRound className="h-4 w-4 text-amber-300" />
          </CardHeader>
          <CardContent className="space-y-1.5">
            {ENV_VARS.map(([key, description, fallback]) => (
              <div key={key} className="flex items-start gap-2 rounded-lg border border-line bg-white/[0.015] px-2.5 py-1.5">
                <code className="min-w-[170px] font-mono text-[9px] text-violet-200">{key}</code>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] text-muted">{description}</p>
                  <p className="text-[9px] text-faint">default: {fallback}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Demo walkthrough</CardTitle>
                <p className="mt-1 text-[11px] text-muted">The five-minute review path.</p>
              </div>
              <Rocket className="h-4 w-4 text-violet-300" />
            </CardHeader>
            <CardContent>
              <ol className="space-y-2">
                {[
                  "Sign in as demo@cadence.app / Demo1234! (admin).",
                  "Open the composer, load an example brief and generate a draft.",
                  "Try to save & submit after adding a banned phrase — the blocker stops you.",
                  "Save the draft, submit it, then approve it from the post page.",
                  "Schedule with 2 simulated failures and watch the retry log, or publish immediately.",
                  "Open the job monitor to inspect attempts, idempotency keys and retry manually.",
                  "Switch to the manager or viewer account to see RBAC in action.",
                ].map((line, index) => (
                  <li key={line} className="flex items-start gap-2">
                    <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/[0.06] font-mono text-[8px] text-muted">
                      {index + 1}
                    </span>
                    <p className="text-[10px] leading-relaxed text-muted">{line}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Deployment note</CardTitle>
              </div>
              <AlertTriangle className="h-4 w-4 text-amber-300" />
            </CardHeader>
            <CardContent className="space-y-2 text-[10px] leading-relaxed text-muted">
              <p>
                The app deploys to Vercel with Neon PostgreSQL and Upstash QStash, or to any Docker host with
                Postgres + Redis. On serverless, use <code className="font-mono text-ink">QUEUE_DRIVER=qstash</code>{" "}
                plus a cron call to <code className="font-mono text-ink">/api/cron/sweeper</code>. For Docker, run the
                web container and the BullMQ worker container side by side.
              </p>
              <p className="text-faint">
                Publishing is simulated by the mock provider and every permalink is labelled as mock. No real social
                posts are created unless Meta credentials and{" "}
                <code className="font-mono text-muted">PUBLISH_PROVIDER=meta</code> are configured.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function LayerRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-faint">{label}</p>
      <p className="mt-1 text-[10px] leading-relaxed text-muted">{value}</p>
    </div>
  );
}
