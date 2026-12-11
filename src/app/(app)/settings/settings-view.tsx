"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cpu,
  Database,
  KeyRound,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  Zap,
} from "lucide-react";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, TagInput, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { CopyButton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { TONES } from "@/lib/constants";
import { cn } from "@/lib/cn";
import { formatDateTime, initials, relativeTime } from "@/lib/format";

type FormState = {
  businessName: string;
  businessDescription: string;
  industry: string;
  website: string;
  targetAudience: string;
  defaultTone: string;
  timezone: string;
  brandKeywords: string[];
  bannedPhrases: string[];
};

type TeamMember = {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarColor: string;
  lastLoginAt: string | null;
  createdAt: string;
};

const ROLE_TONE: Record<string, "brand" | "info" | "neutral"> = {
  ADMIN: "brand",
  MANAGER: "info",
  VIEWER: "neutral",
};

const AVATAR: Record<string, string> = {
  violet: "from-violet-500/30 to-violet-700/20 text-violet-200 border-violet-400/30",
  emerald: "from-emerald-500/30 to-emerald-700/20 text-emerald-200 border-emerald-400/30",
  amber: "from-amber-500/30 to-amber-700/20 text-amber-200 border-amber-400/30",
  sky: "from-sky-500/30 to-sky-700/20 text-sky-200 border-sky-400/30",
  rose: "from-rose-500/30 to-rose-700/20 text-rose-200 border-rose-400/30",
};

export function SettingsView({
  role,
  currentUserId,
  demoPassword,
  workspace,
  users,
  ai,
  queue,
  publisher,
  config,
}: {
  role: string;
  currentUserId: string;
  demoPassword: string;
  workspace: {
    id: string;
    name: string;
    slug: string;
    businessName: string;
    businessDescription: string;
    industry: string | null;
    website: string | null;
    targetAudience: string | null;
    defaultTone: string;
    brandKeywords: string[];
    bannedPhrases: string[];
    timezone: string;
  };
  users: TeamMember[];
  ai: {
    activeProvider: string;
    model: string;
    offline: boolean;
    requestedProvider: string;
    configuredProviders: string[];
    notice?: string;
  };
  queue: { driver: string; configured: string };
  publisher: { provider: string; simulated: boolean; failureRate: number };
  config: {
    appUrl: string;
    workerName: string;
    jobPolicy: { maxAttempts: number; backoffBaseMs: number; backoffMaxMs: number };
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const isAdmin = role === "ADMIN";

  const initialForm: FormState = {
    businessName: workspace.businessName,
    businessDescription: workspace.businessDescription,
    industry: workspace.industry ?? "",
    website: workspace.website ?? "",
    targetAudience: workspace.targetAudience ?? "",
    defaultTone: workspace.defaultTone,
    timezone: workspace.timezone,
    brandKeywords: workspace.brandKeywords,
    bannedPhrases: workspace.bannedPhrases,
  };

  const [form, setForm] = React.useState<FormState>(initialForm);
  const [baseline, setBaseline] = React.useState<FormState>(initialForm);
  const [saving, setSaving] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [resetting, setResetting] = React.useState(false);

  const dirty = JSON.stringify(form) !== JSON.stringify(baseline);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function save() {
    if (!isAdmin) return;
    if (form.businessName.trim().length < 1) {
      toast({ title: "Business name is required", tone: "warning" });
      return;
    }
    if (form.businessDescription.trim().length < 20) {
      toast({ title: "Description is too short", description: "Use at least 20 characters.", tone: "warning" });
      return;
    }
    setSaving(true);
    try {
      await apiFetch("/api/workspace", {
        method: "PATCH",
        body: {
          businessName: form.businessName,
          businessDescription: form.businessDescription,
          industry: form.industry.trim() || null,
          website: form.website.trim() || null,
          targetAudience: form.targetAudience.trim() || null,
          defaultTone: form.defaultTone,
          timezone: form.timezone.trim() || "UTC",
          brandKeywords: form.brandKeywords,
          bannedPhrases: form.bannedPhrases,
        },
      });
      setBaseline(form);
      toast({
        title: "Brand profile saved",
        description: "New rules apply on the next generation, submit or approval.",
        tone: "success",
      });
      router.refresh();
    } catch (error) {
      toast({ title: "Could not save settings", description: errorMessage(error), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function resetDemo() {
    setResetting(true);
    try {
      const response = await apiFetch<{ counts: { posts: number; jobs: number; aiRuns: number } }>(
        "/api/demo/reset",
        { method: "POST" },
      );
      setResetOpen(false);
      toast({
        title: "Demo dataset restored",
        description: `${response.counts.posts} posts · ${response.counts.jobs} jobs · ${response.counts.aiRuns} AI runs.`,
        tone: "success",
      });
      router.refresh();
    } catch (error) {
      toast({ title: "Reset failed", description: errorMessage(error), tone: "error" });
    } finally {
      setResetting(false);
    }
  }

  const currentUser = users.find((member) => member.id === currentUserId);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={
          <>
            <Building2 className="h-3 w-3 text-violet-300" /> {workspace.name} · {workspace.slug}
          </>
        }
        title="Workspace settings"
        description="Business facts ground every generation. Guardrails here are enforced deterministically at submit and approval time."
        actions={
          <>
            {!isAdmin ? <Badge tone="neutral">Admin access required to edit</Badge> : null}
            {dirty ? <Badge tone="warning" dot>Unsaved changes</Badge> : null}
            {isAdmin ? (
              <Button onClick={() => void save()} loading={saving} disabled={!dirty || saving}>
                <Save className="h-3.5 w-3.5" /> Save profile
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Business profile</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  The model may only make claims that are supported by these facts.
                </p>
              </div>
              <Sparkles className="h-4 w-4 text-violet-300" />
            </CardHeader>
            <CardContent className="space-y-3.5">
              <Field label="Business name">
                <Input
                  value={form.businessName}
                  onChange={(event) => update("businessName", event.target.value)}
                  disabled={!isAdmin}
                  maxLength={120}
                />
              </Field>

              <Field
                label="What the business does"
                hint="Used as the factual grounding context. Include what you sell, who you serve and how you work."
              >
                <Textarea
                  value={form.businessDescription}
                  onChange={(event) => update("businessDescription", event.target.value)}
                  rows={5}
                  disabled={!isAdmin}
                  maxLength={2000}
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Industry">
                  <Input
                    value={form.industry}
                    onChange={(event) => update("industry", event.target.value)}
                    disabled={!isAdmin}
                    maxLength={120}
                  />
                </Field>
                <Field label="Website">
                  <Input
                    value={form.website}
                    onChange={(event) => update("website", event.target.value)}
                    disabled={!isAdmin}
                    maxLength={300}
                    placeholder="https://example.com"
                  />
                </Field>
              </div>

              <Field label="Default target audience">
                <Input
                  value={form.targetAudience}
                  onChange={(event) => update("targetAudience", event.target.value)}
                  disabled={!isAdmin}
                  maxLength={300}
                  placeholder="Founders and marketing leads at small consumer brands"
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Default tone">
                  <Select
                    value={form.defaultTone}
                    onChange={(event) => update("defaultTone", event.target.value)}
                    disabled={!isAdmin}
                  >
                    {TONES.map((tone) => (
                      <option key={tone.value} value={tone.value}>
                        {tone.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Timezone" hint="IANA name, e.g. Europe/Berlin.">
                  <Input
                    value={form.timezone}
                    onChange={(event) => update("timezone", event.target.value)}
                    disabled={!isAdmin}
                    maxLength={60}
                  />
                </Field>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Brand guardrails</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  Banned phrases are hard blockers. Unsupported statistics and guarantees are caught by the claim
                  engine.
                </p>
              </div>
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
            </CardHeader>
            <CardContent className="space-y-3.5">
              <Field label="Brand keywords" hint="Fed into generation and used for grounding signals.">
                <TagInput
                  values={form.brandKeywords}
                  onChange={(values) => update("brandKeywords", values)}
                  max={20}
                  disabled={!isAdmin}
                  placeholder="brand strategy, packaging…"
                />
              </Field>
              <Field
                label="Banned phrases"
                hint="Any occurrence blocks submission and approval until removed. Case-insensitive."
              >
                <TagInput
                  values={form.bannedPhrases}
                  onChange={(values) => update("bannedPhrases", values)}
                  max={30}
                  disabled={!isAdmin}
                  placeholder="cheap, guaranteed results…"
                />
              </Field>
              <div className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
                <p className="text-[10px] leading-relaxed text-muted">
                  Guardrail changes affect new validations only — existing posts keep the report they were
                  approved against until they are edited or re-checked.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Team & roles</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  Admins can edit brand settings. Managers can review and publish. Viewers are read-only.
                </p>
              </div>
              <Users className="h-4 w-4 text-faint" />
            </CardHeader>
            <CardContent className="space-y-2">
              {users.map((member) => (
                <div
                  key={member.id}
                  className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.015] px-3 py-2.5"
                >
                  <span
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-lg border bg-gradient-to-br text-[11px] font-semibold",
                      AVATAR[member.avatarColor] ?? AVATAR.violet,
                    )}
                  >
                    {initials(member.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink">
                      {member.name}
                      {member.id === currentUserId ? (
                        <span className="text-[9px] font-normal text-violet-300">you</span>
                      ) : null}
                    </p>
                    <p className="truncate text-[10px] text-faint">{member.email}</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={ROLE_TONE[member.role] ?? "neutral"}>{member.role}</Badge>
                    <p className="mt-1 text-[9px] text-faint">
                      {member.lastLoginAt ? `last seen ${relativeTime(member.lastLoginAt)}` : "never signed in"}
                    </p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>AI provider</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Resolved at runtime from environment variables.</p>
              </div>
              <Cpu className="h-4 w-4 text-violet-300" />
            </CardHeader>
            <CardContent className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-faint">Status</span>
                <Badge tone={ai.offline ? "warning" : "success"} dot>
                  {ai.offline ? "Offline copywriter" : "Live model"}
                </Badge>
              </div>
              <ConfigRow label="Provider" value={ai.activeProvider} mono />
              <ConfigRow label="Model" value={ai.model} mono />
              <ConfigRow label="Requested" value={ai.requestedProvider} mono />
              <ConfigRow
                label="Configured keys"
                value={ai.configuredProviders.length ? ai.configuredProviders.join(", ") : "none"}
                mono
              />
              {ai.notice ? (
                <p className="rounded-lg border border-amber-500/20 bg-amber-500/[0.05] px-2.5 py-2 text-[9px] leading-relaxed text-amber-200">
                  {ai.notice}
                </p>
              ) : null}
              <p className="text-[9px] leading-relaxed text-faint">
                Set <code className="rounded bg-black/30 px-1 font-mono">GEMINI_API_KEY</code>,{" "}
                <code className="rounded bg-black/30 px-1 font-mono">GROQ_API_KEY</code> or{" "}
                <code className="rounded bg-black/30 px-1 font-mono">OPENROUTER_API_KEY</code>. Without a key the
                deterministic offline writer is used and the UI labels drafts as offline.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Queue & publisher</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Delivery infrastructure for this deployment.</p>
              </div>
              <Workflow className="h-4 w-4 text-sky-300" />
            </CardHeader>
            <CardContent className="space-y-2.5">
              <ConfigRow label="Queue driver" value={`${queue.driver} (requested ${queue.configured})`} mono />
              <ConfigRow label="Publisher" value={publisher.provider} mono />
              <ConfigRow
                label="Delivery mode"
                value={publisher.simulated ? "simulated (labelled mock)" : "live Meta Graph API"}
              />
              <ConfigRow label="Mock failure rate" value={`${Math.round(publisher.failureRate * 100)}%`} />
              <div className="border-t border-line/70 pt-2.5">
                <ConfigRow label="Worker name" value={config.workerName} mono />
                <ConfigRow label="App URL" value={config.appUrl} mono />
                <ConfigRow label="Max attempts" value={String(config.jobPolicy.maxAttempts)} />
                <ConfigRow
                  label="Backoff"
                  value={`${config.jobPolicy.backoffBaseMs / 1000}s → ${config.jobPolicy.backoffMaxMs / 1000}s`}
                />
              </div>
              <p className="text-[9px] leading-relaxed text-faint">
                <code className="rounded bg-black/30 px-1 font-mono">QUEUE_DRIVER=inline|qstash|bullmq</code> ·{" "}
                <code className="rounded bg-black/30 px-1 font-mono">PUBLISH_PROVIDER=mock|meta</code>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Demo access</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Seeded accounts for reviewing the workflow.</p>
              </div>
              <KeyRound className="h-4 w-4 text-amber-300" />
            </CardHeader>
            <CardContent className="space-y-2">
              {users.map((member) => (
                <div key={member.id} className="flex items-center gap-2 rounded-lg border border-line bg-white/[0.015] px-2.5 py-2">
                  <Badge tone={ROLE_TONE[member.role] ?? "neutral"}>{member.role}</Badge>
                  <span className="min-w-0 flex-1 truncate text-[10px] text-muted">{member.email}</span>
                  <CopyButton value={member.email} label="Copy" />
                </div>
              ))}
              <div className="flex items-center justify-between rounded-lg border border-line bg-black/20 px-2.5 py-2">
                <span className="text-[10px] text-faint">Shared demo password</span>
                <code className="font-mono text-[10px] text-ink">{demoPassword}</code>
              </div>
              {currentUser ? (
                <p className="text-[9px] text-faint">Signed in as {currentUser.email}</p>
              ) : null}
            </CardContent>
          </Card>

          {isAdmin ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Demo data</CardTitle>
                  <p className="mt-1 text-[11px] text-muted">
                    Restore the curated dataset so a reviewer always starts from a known state.
                  </p>
                </div>
                <Database className="h-4 w-4 text-rose-300" />
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.05] px-3 py-2.5">
                  <p className="text-[10px] leading-relaxed text-rose-100/85">
                    This deletes every post, job, approval trail, AI run and audit entry in{" "}
                    {workspace.name}, then re-seeds the 13 demo posts. User accounts and brand settings are kept.
                  </p>
                </div>
                <Button
                  variant="danger"
                  className="w-full justify-start"
                  onClick={() => setResetOpen(true)}
                  disabled={resetting}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restore demo dataset
                </Button>
                <p className="text-[9px] text-faint">Rate-limited to 3 resets per 10 minutes.</p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="flex items-start gap-2.5 py-4">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <p className="text-[10px] leading-relaxed text-muted">
                  You are signed in as {role}. Only an admin can edit the brand profile or reset demo data.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Restore the demo dataset?"
        description="This wipes all posts, jobs, approvals and audit entries in this workspace, then re-seeds the curated demo content."
        footer={
          <>
            <Button variant="ghost" onClick={() => setResetOpen(false)} disabled={resetting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void resetDemo()} loading={resetting}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset & re-seed
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {[
            "13 curated posts across every lifecycle stage",
            "Approval history, AI traces, job attempts and failed deliveries",
            "Existing user accounts and brand settings are preserved",
          ].map((line) => (
            <div key={line} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <p className="text-[11px] text-muted">{line}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}

function ConfigRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[10px] text-faint">{label}</span>
      <span className={cn("truncate text-right text-[10px] text-muted", mono && "font-mono text-[9px]")}>
        {value}
      </span>
    </div>
  );
}
