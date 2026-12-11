import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { authInternals } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { Brand } from "@/components/brand";
import { ShieldCheck, Sparkles, Workflow, Radio } from "lucide-react";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const FEATURES = [
  {
    icon: Sparkles,
    title: "AI drafts, brand rules enforced",
    body: "A hosted model writes the post; a deterministic claim validator blocks guarantees, invented stats and banned phrases.",
  },
  {
    icon: ShieldCheck,
    title: "Approval is a hard gate",
    body: "Nothing publishes without an explicit approve action. Every edit revokes the approval and bumps the version.",
  },
  {
    icon: Workflow,
    title: "Scheduled publishing with retries",
    body: "Durable Postgres job queue, exponential backoff, worker-crash recovery and idempotent deliveries.",
  },
  {
    icon: Radio,
    title: "Facebook + Instagram",
    body: "Labelled mock provider by default, optional Meta Graph adapter. Full attempt history for every job.",
  },
];

export default async function LoginPage() {
  const user = await getSession();
  if (user) redirect("/dashboard");

  const demoPassword = process.env.SEED_ADMIN_PASSWORD ?? "Demo1234!";
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "demo@cadence.app";

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <section className="relative hidden flex-1 flex-col justify-between overflow-hidden px-10 py-9 lg:flex xl:px-14">
        <div className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-violet-600/20 blur-[120px]" />
        <Brand />

        <div className="relative max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 text-[11px] font-medium text-violet-200">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-300" />
            </span>
            AI content · human approval · automated publishing
          </span>
          <h1 className="mt-5 text-[42px] font-semibold leading-[1.05] tracking-[-0.035em] text-ink xl:text-[52px]">
            From a rough idea to a{" "}
            <span className="gradient-text">published post</span>, without losing control.
          </h1>
          <p className="mt-5 max-w-lg text-sm leading-relaxed text-muted">
            Cadence is a content operations workspace: generate on-brand copy, catch unsupported claims before
            they ship, approve with a paper trail, then let the job engine handle scheduling, retries and
            duplicate protection.
          </p>

          <div className="mt-9 grid gap-3 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="panel p-4">
                <feature.icon className="h-4 w-4 text-violet-300" />
                <p className="mt-3 text-xs font-semibold text-ink">{feature.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-5 text-[10px] uppercase tracking-[0.18em] text-faint">
          <span>Next.js 15</span>
          <span className="h-1 w-1 rounded-full bg-line" />
          <span>PostgreSQL</span>
          <span className="h-1 w-1 rounded-full bg-line" />
          <span>BullMQ / QStash</span>
          <span className="h-1 w-1 rounded-full bg-line" />
          <span>TypeScript</span>
        </div>
      </section>

      <section className="flex flex-1 items-center justify-center px-5 py-10 lg:max-w-[520px] lg:border-l lg:border-line lg:bg-panel/40 lg:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Brand />
          </div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em] text-ink">Welcome back</h2>
          <p className="mt-1.5 text-xs text-muted">
            Sign in to the Nordwave Studio workspace to review the pipeline.
          </p>

          <LoginForm
            demoAccounts={[
              { role: "Admin", email: adminEmail, hint: "full access · publish & settings" },
              { role: "Manager", email: "maya@cadence.app", hint: "review & publish" },
              { role: "Viewer", email: "reviewer@cadence.app", hint: "read-only · RBAC demo" },
            ]}
            demoPassword={demoPassword}
          />

          <p className="mt-8 text-center text-[10px] leading-relaxed text-faint">
            Recruitment demo build. Publishing uses a clearly labelled mock provider; no real posts are
            created.
          </p>
        </div>
      </section>
    </div>
  );
}
