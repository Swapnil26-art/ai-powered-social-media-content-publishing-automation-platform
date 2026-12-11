"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Cpu,
  ExternalLink,
  History,
  Image as ImageIcon,
  Link2,
  Pencil,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  Users,
  Wand2,
  X,
  XCircle,
} from "lucide-react";
import type {
  AiRunRecord,
  ApprovalRecord,
  ComplianceReport,
  GenerationResponse,
  Platform,
  PostDetailResponse,
  PostStatus,
} from "@/lib/client/types";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, JobStatusPill, PlatformBadge, StatusPill } from "@/components/ui/badge";
import { Field, Input, TagInput, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { CopyButton, EmptyState, ScoreRing, Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { CompliancePanel } from "@/components/compliance-panel";
import { AiTrace } from "@/components/ai-trace";
import { PLATFORMS } from "@/lib/constants";
import { cn } from "@/lib/cn";
import {
  formatDateTime,
  initials,
  relativeTime,
  toLocalInputValue,
  truncate,
} from "@/lib/format";

type Draft = {
  title: string;
  caption: string;
  hashtags: string[];
  cta: string;
  imageIdea: string;
  mediaUrl: string;
  platforms: Platform[];
};

type PendingAi = {
  aiRunId: string | null;
  aiProvider: string;
  aiModel: string;
  aiDegraded: boolean;
};

const EDITABLE: PostStatus[] = [
  "DRAFT",
  "PENDING_APPROVAL",
  "REJECTED",
  "APPROVED",
  "SCHEDULED",
  "FAILED",
  "CANCELLED",
];

const ACTIVE_DELIVERY: PostStatus[] = ["QUEUED", "PROCESSING", "SCHEDULED"];

const LIFECYCLE: Array<{ key: PostStatus; label: string }> = [
  { key: "DRAFT", label: "Draft" },
  { key: "PENDING_APPROVAL", label: "Review" },
  { key: "APPROVED", label: "Approved" },
  { key: "SCHEDULED", label: "Scheduled" },
  { key: "PUBLISHED", label: "Published" },
];

const LIFECYCLE_INDEX: Partial<Record<PostStatus, number>> = {
  DRAFT: 0,
  REJECTED: 0,
  PENDING_APPROVAL: 1,
  APPROVED: 2,
  SCHEDULED: 3,
  QUEUED: 3,
  PROCESSING: 3,
  FAILED: 3,
  CANCELLED: 0,
  PUBLISHED: 4,
};

const APPROVAL_META: Record<
  ApprovalRecord["action"],
  { label: string; tone: "success" | "danger" | "warning" | "info" | "neutral"; Icon: React.ComponentType<{ className?: string }> }
> = {
  SUBMITTED: { label: "Submitted for approval", tone: "warning", Icon: Send },
  APPROVED: { label: "Approved", tone: "success", Icon: CheckCircle2 },
  REJECTED: { label: "Rejected", tone: "danger", Icon: XCircle },
  EDITED: { label: "Edited", tone: "info", Icon: Pencil },
  REOPENED: { label: "Approval revoked after edit", tone: "neutral", Icon: RotateCcw },
};

const ACTION_LABELS: Record<string, string> = {
  "post.created": "Post created",
  "post.updated": "Post edited",
  "post.edited_and_approval_revoked": "Edited after approval — approval revoked",
  "post.submitted": "Submitted for approval",
  "post.approved": "Approved for publishing",
  "post.rejected": "Rejected by reviewer",
  "post.queued": "Publish job queued",
  "post.scheduled": "Publish job scheduled",
  "post.cancelled": "Schedule cancelled",
  "post.duplicated": "Duplicated to a new draft",
  "job.published": "Delivery succeeded",
  "job.failed": "Delivery failed after retries",
  "job.retry_scheduled": "Automatic retry scheduled",
  "job.retry_requested": "Manual retry requested",
};

const AVATAR: Record<string, string> = {
  violet: "from-violet-500/30 to-violet-700/20 text-violet-200 border-violet-400/30",
  emerald: "from-emerald-500/30 to-emerald-700/20 text-emerald-200 border-emerald-400/30",
  amber: "from-amber-500/30 to-amber-700/20 text-amber-200 border-amber-400/30",
  sky: "from-sky-500/30 to-sky-700/20 text-sky-200 border-sky-400/30",
  rose: "from-rose-500/30 to-rose-700/20 text-rose-200 border-rose-400/30",
};

function Avatar({
  name,
  color = "violet",
  size = "md",
}: {
  name: string;
  color?: string;
  size?: "sm" | "md";
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-lg border bg-gradient-to-br font-semibold",
        AVATAR[color] ?? AVATAR.violet,
        size === "sm" ? "h-6 w-6 text-[9px]" : "h-8 w-8 text-[11px]",
      )}
    >
      {initials(name)}
    </span>
  );
}

export function PostDetailView({
  postId,
  role,
  currentUserId,
  workspaceName,
}: {
  postId: string;
  role: string;
  currentUserId: string;
  workspaceName?: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const canWrite = role !== "VIEWER";
  const canReview = role !== "VIEWER";

  const [data, setData] = React.useState<PostDetailResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [fatal, setFatal] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [pendingAi, setPendingAi] = React.useState<PendingAi | null>(null);
  const [report, setReport] = React.useState<ComplianceReport | null>(null);
  const [validating, setValidating] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [regenerating, setRegenerating] = React.useState(false);
  const [action, setAction] = React.useState<string | null>(null);

  const [publishOpen, setPublishOpen] = React.useState(false);
  const [publishMode, setPublishMode] = React.useState<"now" | "schedule">("now");
  const [scheduledAt, setScheduledAt] = React.useState(() =>
    toLocalInputValue(new Date(Date.now() + 3_600_000)),
  );
  const [simulateFailures, setSimulateFailures] = React.useState(0);
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [approveComment, setApproveComment] = React.useState("");
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [rejectReason, setRejectReason] = React.useState("");
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);

  const load = React.useCallback(
    async (options: { spinner?: boolean; quiet?: boolean } = {}) => {
      if (options.spinner) setLoading(true);
      try {
        const result = await apiFetch<PostDetailResponse>(`/api/posts/${postId}`);
        setData(result);
        setReport(result.post.compliance);
        setFatal(null);
        return result;
      } catch (error) {
        if (!options.quiet) setFatal(errorMessage(error));
        return null;
      } finally {
        if (options.spinner) setLoading(false);
      }
    },
    [postId],
  );

  React.useEffect(() => {
    void load({ spinner: true });
  }, [load]);

  const status = data?.post.status;

  // Poll while a delivery is in flight or a schedule is imminent.
  React.useEffect(() => {
    if (!status || !ACTIVE_DELIVERY.includes(status)) return;
    const interval = status === "SCHEDULED" ? 8_000 : 3_000;
    const id = window.setInterval(() => void load({ quiet: true }), interval);
    return () => window.clearInterval(id);
  }, [status, load]);

  const draftKey = draft
    ? JSON.stringify({
        caption: draft.caption,
        hashtags: draft.hashtags,
        cta: draft.cta,
        platforms: draft.platforms,
      })
    : "";

  // Live compliance while the reviewer edits.
  React.useEffect(() => {
    if (!editing || !draft || draft.platforms.length === 0) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setValidating(true);
      try {
        const response = await apiFetch<{ compliance: ComplianceReport }>("/api/ai/validate", {
          method: "POST",
          body: {
            caption: draft.caption,
            hashtags: draft.hashtags,
            cta: draft.cta.trim() || null,
            platforms: draft.platforms,
          },
          signal: controller.signal,
        });
        setReport(response.compliance);
      } catch {
        /* live validation is best-effort; Save/Re-check surface errors */
      } finally {
        setValidating(false);
      }
    }, 600);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey, editing]);

  function beginEdit() {
    if (!data) return;
    setDraft({
      title: data.post.title,
      caption: data.post.caption,
      hashtags: data.post.hashtags,
      cta: data.post.cta ?? "",
      imageIdea: data.post.imageIdea ?? "",
      mediaUrl: data.post.mediaUrl ?? "",
      platforms: data.post.platforms,
    });
    setReport(data.post.compliance);
    setPendingAi(null);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setDraft(null);
    setPendingAi(null);
    setReport(data?.post.compliance ?? null);
  }

  function patchDraft<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((previous) => (previous ? { ...previous, [key]: value } : previous));
  }

  async function saveChanges() {
    if (!draft) return;
    if (!draft.title.trim() || draft.title.trim().length < 3) {
      toast({ title: "Title is too short", description: "Use at least 3 characters.", tone: "warning" });
      return;
    }
    if (!draft.caption.trim()) {
      toast({ title: "Caption is empty", tone: "warning" });
      return;
    }
    if (!draft.platforms.length) {
      toast({ title: "Select at least one platform", tone: "warning" });
      return;
    }

    setSaving(true);
    try {
      const result = await apiFetch<{ approvalRevoked: boolean; post: { version: number } }>(
        `/api/posts/${postId}`,
        {
          method: "PATCH",
          body: {
            title: draft.title,
            caption: draft.caption,
            hashtags: draft.hashtags,
            cta: draft.cta.trim() || null,
            imageIdea: draft.imageIdea.trim() || null,
            mediaUrl: draft.mediaUrl.trim() || null,
            platforms: draft.platforms,
            ...(pendingAi ?? {}),
          },
        },
      );
      setEditing(false);
      setDraft(null);
      setPendingAi(null);
      await load({ quiet: true });
      toast({
        title: result.approvalRevoked ? "Saved — approval revoked" : "Changes saved",
        description: result.approvalRevoked
          ? `The post is back in draft as v${result.post.version}. Submit it for approval again before publishing.`
          : `Compliance re-checked for v${result.post.version}.`,
        tone: result.approvalRevoked ? "warning" : "success",
      });
    } catch (error) {
      toast({ title: "Could not save changes", description: errorMessage(error), tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  async function regenerate() {
    if (!data || !draft) return;
    setRegenerating(true);
    try {
      const response = await apiFetch<GenerationResponse>("/api/ai/generate", {
        method: "POST",
        body: {
          topic: data.post.topic,
          audience: data.post.audience,
          tone: data.post.tone,
          platforms: draft.platforms,
          variation: Math.floor(Math.random() * 25),
        },
      });
      setDraft((previous) =>
        previous
          ? {
              ...previous,
              caption: response.content.caption,
              hashtags: response.content.hashtags,
              cta: response.content.cta,
              imageIdea: response.content.imageIdea || previous.imageIdea,
            }
          : previous,
      );
      setPendingAi({
        aiRunId: response.aiRunId,
        aiProvider: response.provider,
        aiModel: response.model,
        aiDegraded: response.offline || response.degraded,
      });
      setReport(response.compliance);
      toast({
        title: "Fresh copy generated",
        description: `${response.provider} · score ${response.compliance.score}/100. Save to keep it.`,
        tone: "success",
      });
    } catch (error) {
      toast({ title: "Regeneration failed", description: errorMessage(error), tone: "error" });
    } finally {
      setRegenerating(false);
    }
  }

  async function submitForApproval() {
    setAction("submit");
    try {
      await apiFetch(`/api/posts/${postId}/submit`, { method: "POST", body: {} });
      await load({ quiet: true });
      toast({
        title: "Submitted for approval",
        description: "Publishing stays locked until a reviewer approves this version.",
        tone: "success",
      });
    } catch (error) {
      toast({ title: "Submission blocked", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  async function approve() {
    setAction("approve");
    try {
      await apiFetch(`/api/posts/${postId}/approve`, {
        method: "POST",
        body: { comment: approveComment.trim() || undefined },
      });
      setApproveOpen(false);
      setApproveComment("");
      await load({ quiet: true });
      toast({
        title: "Post approved",
        description: "Publish now or schedule delivery from the header actions.",
        tone: "success",
      });
    } catch (error) {
      toast({ title: "Could not approve", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  async function reject() {
    if (rejectReason.trim().length < 5) {
      toast({ title: "Add a rejection reason", description: "At least 5 characters.", tone: "warning" });
      return;
    }
    setAction("reject");
    try {
      await apiFetch(`/api/posts/${postId}/reject`, {
        method: "POST",
        body: { reason: rejectReason.trim() },
      });
      setRejectOpen(false);
      setRejectReason("");
      await load({ quiet: true });
      toast({ title: "Post rejected", description: "The author can revise and resubmit.", tone: "info" });
    } catch (error) {
      toast({ title: "Could not reject", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  async function publish() {
    setAction("publish");
    try {
      const scheduled = publishMode === "schedule" ? new Date(scheduledAt) : null;
      if (publishMode === "schedule" && (!scheduled || Number.isNaN(scheduled.getTime()))) {
        throw new Error("Choose a valid date and time.");
      }
      await apiFetch(`/api/posts/${postId}/publish`, {
        method: "POST",
        body: {
          simulateFailures,
          ...(scheduled ? { scheduledAt: scheduled.toISOString() } : {}),
        },
      });
      setPublishOpen(false);
      await load({ quiet: true });
      toast({
        title: publishMode === "schedule" ? "Publishing scheduled" : "Publish job dispatched",
        description:
          publishMode === "schedule"
            ? `Runs ${formatDateTime(scheduled)}. The sweeper or worker will deliver it.`
            : "The mock provider is processing it now. This page refreshes automatically.",
        tone: "success",
      });
    } catch (error) {
      toast({ title: "Could not publish", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  async function retryJob(jobId: string) {
    setAction(`retry:${jobId}`);
    try {
      const response = await apiFetch<{ outcome: { status: string; error?: string } }>(
        `/api/jobs/${jobId}/retry`,
        { method: "POST" },
      );
      await load({ quiet: true });
      const ok = response.outcome.status === "published";
      toast({
        title:
          response.outcome.status === "published"
            ? "Retry published successfully"
            : response.outcome.status === "retry_scheduled"
              ? "Retry scheduled with backoff"
              : "Retry requested",
        description: response.outcome.error,
        tone: ok ? "success" : response.outcome.status === "failed" ? "error" : "info",
      });
    } catch (error) {
      toast({ title: "Retry failed", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  async function recheck() {
    setValidating(true);
    try {
      const response = await apiFetch<{ compliance: ComplianceReport }>(
        `/api/posts/${postId}/validate`,
        { method: "POST" },
      );
      setReport(response.compliance);
      setData((previous) =>
        previous
          ? {
              ...previous,
              post: {
                ...previous.post,
                compliance: response.compliance,
                complianceScore: response.compliance.score,
                blockingIssues: response.compliance.blocking,
              },
            }
          : previous,
      );
      toast({
        title: `Compliance score ${response.compliance.score}/100`,
        description: response.compliance.passed
          ? "No blocking claim issues."
          : `${response.compliance.blocking} blocker(s) must be fixed before approval.`,
        tone: response.compliance.passed ? "success" : "warning",
      });
    } catch (error) {
      toast({ title: "Re-check failed", description: errorMessage(error), tone: "error" });
    } finally {
      setValidating(false);
    }
  }

  async function cancelPost() {
    setAction("cancel");
    try {
      await apiFetch(`/api/posts/${postId}/cancel`, { method: "POST" });
      setCancelOpen(false);
      await load({ quiet: true });
      toast({ title: "Schedule cancelled", description: "No pending jobs remain for this post.", tone: "info" });
    } catch (error) {
      toast({ title: "Could not cancel", description: errorMessage(error), tone: "error" });
    } finally {
      setAction(null);
    }
  }

  async function duplicatePost() {
    setAction("duplicate");
    try {
      const response = await apiFetch<{ post: { id: string } }>(`/api/posts/${postId}/duplicate`, {
        method: "POST",
      });
      toast({ title: "Duplicated as a new draft", tone: "success" });
      router.push(`/posts/${response.post.id}`);
    } catch (error) {
      toast({ title: "Could not duplicate", description: errorMessage(error), tone: "error" });
      setAction(null);
    }
  }

  async function deletePost() {
    setAction("delete");
    try {
      await apiFetch(`/api/posts/${postId}`, { method: "DELETE" });
      setDeleteOpen(false);
      toast({ title: "Post deleted", tone: "success" });
      router.push("/posts");
    } catch (error) {
      toast({ title: "Could not delete", description: errorMessage(error), tone: "error" });
      setAction(null);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-4 animate-fade-up">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-16 w-full rounded-2xl" />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px]">
          <Skeleton className="h-[420px] w-full rounded-3xl" />
          <Skeleton className="h-[320px] w-full rounded-3xl" />
        </div>
      </div>
    );
  }

  if (fatal || !data) {
    return (
      <div className="animate-fade-up">
        <EmptyState
          icon={<AlertTriangle className="h-4 w-4" />}
          title="Post not available"
          description={fatal ?? "This post may have been deleted or belongs to another workspace."}
          action={
            <Link href="/posts" className={buttonClasses("secondary", "sm")}>
              Back to posts
            </Link>
          }
        />
      </div>
    );
  }

  const { post, aiRun, latestRuns, activity } = data;
  const reportView = report ?? post.compliance;
  const blocking = reportView?.blocking ?? post.blockingIssues;
  const canEdit = canWrite && EDITABLE.includes(post.status);
  const publishable = canReview && Boolean(post.approvedAt) && !["PUBLISHED", "PROCESSING"].includes(post.status);
  const activeJob = post.jobs.find((job) => ["QUEUED", "PROCESSING", "SCHEDULED"].includes(job.status));
  const rejectedBy = post.approvals.find((entry) => entry.action === "REJECTED");
  const approvedBy = post.approvals.find((entry) => entry.action === "APPROVED");
  const lifecycleIndex = LIFECYCLE_INDEX[post.status] ?? 0;
  const strictestMax = draft?.platforms.length
    ? Math.min(...draft.platforms.map((platform) => PLATFORMS[platform].captionMax))
    : PLATFORMS.INSTAGRAM.captionMax;
  const overLimit = (draft?.caption.length ?? 0) > strictestMax;
  const editedAfterApproval =
    editing && (Boolean(post.approvedAt) || ["APPROVED", "SCHEDULED"].includes(post.status));

  function openPublish(mode: "now" | "schedule") {
    setPublishMode(mode);
    if (mode === "schedule" && post.scheduledAt) {
      setScheduledAt(toLocalInputValue(new Date(post.scheduledAt)));
    }
    setPublishOpen(true);
  }

  return (
    <div className="animate-fade-up">
      <Link
        href="/posts"
        className="mb-4 inline-flex items-center gap-1.5 text-[11px] text-faint transition-colors hover:text-ink"
      >
        <ArrowLeft className="h-3 w-3" /> Back to posts
      </Link>

      <PageHeader
        eyebrow={
          <>
            <StatusPill status={post.status} />
            <span>v{post.version}</span>
            <span className="text-line">·</span>
            <span>{post.platforms.map((platform) => PLATFORMS[platform].label).join(" + ")}</span>
            {post.aiDegraded ? <span className="text-amber-300">offline draft</span> : null}
          </>
        }
        title={post.title}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Updated {relativeTime(post.updatedAt)}</span>
            {post.author ? (
              <span className="inline-flex items-center gap-1.5">
                · <Avatar name={post.author.name} color={post.author.avatarColor} size="sm" />
                {post.author.name}
              </span>
            ) : null}
            {post.scheduledAt && ["SCHEDULED", "QUEUED"].includes(post.status) ? (
              <span>· next run {formatDateTime(post.scheduledAt)}</span>
            ) : null}
            {post.publishedAt ? <span>· published {formatDateTime(post.publishedAt)}</span> : null}
          </span>
        }
        actions={
          <>
            {!canWrite ? <Badge tone="neutral">Read-only account</Badge> : null}

            {canReview && post.status === "PENDING_APPROVAL" ? (
              <>
                <Button variant="success" onClick={() => setApproveOpen(true)} disabled={!!action}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve
                </Button>
                <Button variant="danger" onClick={() => setRejectOpen(true)} disabled={!!action}>
                  <XCircle className="h-3.5 w-3.5" /> Reject
                </Button>
              </>
            ) : null}

            {canWrite && ["DRAFT", "REJECTED"].includes(post.status) ? (
              <Button onClick={() => void submitForApproval()} loading={action === "submit"}>
                <Send className="h-3.5 w-3.5" /> Submit for approval
              </Button>
            ) : null}

            {publishable && ["APPROVED", "SCHEDULED"].includes(post.status) ? (
              <Button onClick={() => openPublish("now")}>
                <Rocket className="h-3.5 w-3.5" /> Publish now
              </Button>
            ) : null}

            {publishable ? (
              <Button variant="secondary" onClick={() => openPublish("schedule")}>
                <CalendarClock className="h-3.5 w-3.5" /> Schedule
              </Button>
            ) : null}

            {["QUEUED", "PROCESSING"].includes(post.status) ? (
              <Badge tone="active" dot>
                Delivery in progress
              </Badge>
            ) : null}

            {post.status === "PUBLISHED" && post.publishes[0]?.permalink ? (
              <a
                href={post.publishes[0].permalink}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses("primary", "md")}
              >
                <ExternalLink className="h-3.5 w-3.5" /> View live post
              </a>
            ) : null}
          </>
        }
      />

      {rejectedBy && post.status === "REJECTED" ? (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <div className="text-[11px] leading-relaxed text-rose-100">
            <p className="font-semibold">
              Rejected by {rejectedBy.actor?.name ?? "a reviewer"} {relativeTime(rejectedBy.createdAt)}
            </p>
            <p className="mt-0.5 text-rose-100/80">{post.rejectedReason ?? rejectedBy.comment}</p>
          </div>
        </div>
      ) : null}

      {post.status === "FAILED" ? (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] px-4 py-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
          <div className="flex-1 text-[11px] leading-relaxed text-rose-100">
            <p className="font-semibold">Delivery failed</p>
            <p className="mt-0.5 text-rose-100/80">
              {post.jobs.find((job) => job.status === "FAILED")?.lastError ??
                "Every attempt failed. Retry from the job list below or publish again."}
            </p>
          </div>
          <Link href="/jobs?status=FAILED" className={buttonClasses("secondary", "sm")}>
            Job monitor
          </Link>
        </div>
      ) : null}

      {editedAfterApproval ? (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] px-4 py-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p className="text-[11px] leading-relaxed text-amber-100">
            Saving changes to approved content will revoke the current approval, increment the version and cancel
            any queued jobs. A reviewer must approve the new version before it can publish.
          </p>
        </div>
      ) : null}

      <Card className="mb-4 p-4">
        <div className="flex items-center gap-1 overflow-x-auto">
          {LIFECYCLE.map((stage, index) => {
            const complete = index < lifecycleIndex;
            const current = index === lifecycleIndex;
            return (
              <React.Fragment key={stage.key}>
                <div
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-3 py-1.5 text-[10px] transition-colors",
                    current
                      ? "border-violet-400/40 bg-violet-500/10 text-violet-100"
                      : complete
                        ? "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-200"
                        : "border-line bg-white/[0.015] text-faint",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 items-center justify-center rounded-full text-[8px]",
                      current
                        ? "bg-violet-500 text-white"
                        : complete
                          ? "bg-emerald-500/80 text-black"
                          : "bg-white/10",
                    )}
                  >
                    {complete ? "✓" : index + 1}
                  </span>
                  {stage.label}
                </div>
                {index < LIFECYCLE.length - 1 ? (
                  <span className={cn("h-px w-4 shrink-0", complete ? "bg-emerald-500/40" : "bg-line")} />
                ) : null}
              </React.Fragment>
            );
          })}
          {post.status === "REJECTED" || post.status === "CANCELLED" ? (
            <Badge tone="danger" className="ml-auto">
              {post.status === "REJECTED" ? "Revision needed" : "Cancelled"}
            </Badge>
          ) : post.status === "FAILED" ? (
            <Badge tone="danger" className="ml-auto" dot>
              Retry available
            </Badge>
          ) : null}
        </div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_370px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Post content</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  {editing
                    ? "Edit the copy, then save. Compliance re-runs as you type."
                    : "The exact content that will be (or was) delivered to each platform."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {reportView ? <ScoreRing score={reportView.score} size={38} /> : null}
                {canEdit && !editing ? (
                  <Button variant="secondary" size="sm" onClick={beginEdit}>
                    <Pencil className="h-3 w-3" /> Edit
                  </Button>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {editing && draft ? (
                <div className="space-y-3.5">
                  <Field label="Internal title" hint="Used in the library and job monitor — not published.">
                    <Input
                      value={draft.title}
                      onChange={(event) => patchDraft("title", event.target.value)}
                      maxLength={140}
                    />
                  </Field>

                  <Field
                    label="Caption"
                    hint={
                      overLimit
                        ? `Over the strictest platform limit (${strictestMax} characters).`
                        : `${draft.caption.length} / ${strictestMax} characters · strictest selected platform`
                    }
                  >
                    <Textarea
                      value={draft.caption}
                      onChange={(event) => patchDraft("caption", event.target.value)}
                      rows={11}
                      className={cn(overLimit && "border-rose-500/50")}
                    />
                  </Field>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Hashtags">
                      <TagInput
                        values={draft.hashtags}
                        onChange={(values) => patchDraft("hashtags", values)}
                        prefix="#"
                        max={30}
                      />
                    </Field>
                    <Field label="Call to action">
                      <Input
                        value={draft.cta}
                        onChange={(event) => patchDraft("cta", event.target.value)}
                        maxLength={300}
                      />
                    </Field>
                  </div>

                  <div>
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
                      Platforms
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(["FACEBOOK", "INSTAGRAM"] as Platform[]).map((platform) => {
                        const active = draft.platforms.includes(platform);
                        return (
                          <button
                            key={platform}
                            type="button"
                            onClick={() =>
                              patchDraft(
                                "platforms",
                                active
                                  ? draft.platforms.filter((value) => value !== platform)
                                  : [...draft.platforms, platform],
                              )
                            }
                            className={cn(
                              "flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] transition-colors",
                              active
                                ? "border-violet-400/40 bg-violet-500/10 text-ink"
                                : "border-line bg-white/[0.015] text-muted hover:text-ink",
                            )}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: PLATFORMS[platform].color }}
                            />
                            {PLATFORMS[platform].label}
                            <span
                              className={cn(
                                "ml-auto flex h-3.5 w-3.5 items-center justify-center rounded border text-[8px]",
                                active
                                  ? "border-violet-400/60 bg-violet-500 text-white"
                                  : "border-line text-transparent",
                              )}
                            >
                              ✓
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Field label="Visual direction" optional>
                    <Textarea
                      value={draft.imageIdea}
                      onChange={(event) => patchDraft("imageIdea", event.target.value)}
                      rows={2}
                    />
                  </Field>

                  <Field label="Media URL" optional hint="Public image URL for a real Instagram delivery.">
                    <div className="relative">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                      <Input
                        value={draft.mediaUrl}
                        onChange={(event) => patchDraft("mediaUrl", event.target.value)}
                        placeholder="https://…/image.jpg"
                        className="pl-9"
                      />
                    </div>
                  </Field>

                  {pendingAi ? (
                    <div className="flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/[0.06] px-3 py-2">
                      <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                      <p className="text-[10px] text-violet-100">
                        Regenerated with {pendingAi.aiProvider} · {pendingAi.aiModel}. Save to attach it to this post.
                      </p>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                    <Button onClick={() => void saveChanges()} loading={saving} disabled={!!action || regenerating}>
                      <Save className="h-3.5 w-3.5" /> Save changes
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => void regenerate()}
                      loading={regenerating}
                      disabled={saving}
                    >
                      <Wand2 className="h-3.5 w-3.5" /> Regenerate with AI
                    </Button>
                    <Button variant="ghost" onClick={cancelEdit} disabled={saving || regenerating}>
                      <X className="h-3.5 w-3.5" /> Cancel
                    </Button>
                    <span className="ml-auto text-[9px] text-faint">
                      {blocking > 0 ? `${blocking} blocker(s) — save is allowed, approval is not` : "No blockers"}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="overflow-hidden rounded-2xl border border-line bg-panel-2/40">
                    <div className="flex items-center gap-2 border-b border-line/70 px-4 py-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-cyan-500 text-[10px] font-bold text-white">
                        {(workspaceName ?? "Cadence").slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] font-medium text-ink">
                          {workspaceName ?? "Cadence"}
                        </p>
                        <p className="text-[9px] text-faint">
                          {post.publishedAt
                            ? `Published ${relativeTime(post.publishedAt)}`
                            : post.scheduledAt
                              ? `Scheduled ${relativeTime(post.scheduledAt)}`
                              : "Draft preview"}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        {post.platforms.map((platform) => (
                          <PlatformBadge key={platform} platform={platform} compact />
                        ))}
                      </div>
                    </div>
                    <div className="px-4 py-4">
                      <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink">{post.caption}</p>
                      {post.cta ? (
                        <p className="mt-3 text-[12px] font-medium text-violet-200">{post.cta}</p>
                      ) : null}
                      {post.hashtags.length ? (
                        <p className="mt-3 text-[11px] leading-relaxed text-sky-300">
                          {post.hashtags.map((tag) => `#${tag}`).join(" ")}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <MetaBlock label="Topic" value={post.topic} />
                    <MetaBlock label="Audience" value={post.audience} />
                    <MetaBlock label="Tone" value={post.tone} />
                    <MetaBlock
                      label="Visual direction"
                      value={post.imageIdea ?? "No image direction provided."}
                      icon={ImageIcon}
                    />
                  </div>

                  {post.mediaUrl ? (
                    <a
                      href={post.mediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-[11px] text-sky-300 hover:underline"
                    >
                      <Link2 className="h-3 w-3" /> {truncate(post.mediaUrl, 80)}
                    </a>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                    <CopyButton
                      label="Copy caption"
                      value={[post.caption, post.cta, post.hashtags.map((tag) => `#${tag}`).join(" ")]
                        .filter(Boolean)
                        .join("\n\n")}
                    />
                    {post.aiProvider ? (
                      <Badge tone={post.aiDegraded ? "warning" : "brand"}>
                        <Sparkles className="h-2.5 w-2.5" /> {post.aiProvider} · {post.aiModel}
                      </Badge>
                    ) : (
                      <Badge tone="neutral">Written manually</Badge>
                    )}
                    {blocking > 0 ? (
                      <Badge tone="danger">
                        <ShieldAlert className="h-2.5 w-2.5" /> {blocking} blocking claim(s)
                      </Badge>
                    ) : (
                      <Badge tone="success">
                        <ShieldCheck className="h-2.5 w-2.5" /> Claims clear
                      </Badge>
                    )}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Delivery jobs</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  One durable job per platform. Retries use exponential backoff; the idempotency key prevents
                  double-posting.
                </p>
              </div>
              <Badge tone={post.jobs.some((job) => job.status === "FAILED") ? "danger" : "neutral"}>
                {post.jobs.length} job{post.jobs.length === 1 ? "" : "s"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {post.jobs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center">
                  <Clock className="mx-auto h-4 w-4 text-faint" />
                  <p className="mt-2 text-[11px] text-muted">
                    No delivery job yet. Approve this post, then publish now or schedule it.
                  </p>
                </div>
              ) : (
                post.jobs.map((job) => {
                  const retryable =
                    canReview &&
                    Boolean(post.approvedAt) &&
                    ["FAILED", "CANCELLED"].includes(job.status) &&
                    job.postVersion === post.version;
                  return (
                    <div
                      key={job.id}
                      className={cn(
                        "rounded-2xl border px-4 py-3",
                        job.status === "FAILED"
                          ? "border-rose-500/25 bg-rose-500/[0.035]"
                          : job.status === "PUBLISHED"
                            ? "border-emerald-500/20 bg-emerald-500/[0.03]"
                            : "border-line bg-white/[0.015]",
                      )}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <PlatformBadge platform={job.platform} />
                        <JobStatusPill status={job.status} />
                        <span className="text-[10px] text-faint">
                          attempt {job.attempts}/{job.maxAttempts}
                        </span>
                        <span className="ml-auto text-[10px] text-faint">
                          {job.runAt ? `run ${relativeTime(job.runAt)}` : ""}
                        </span>
                      </div>

                      <div className="mt-2 grid gap-1 text-[10px] text-muted sm:grid-cols-2">
                        <p>
                          Run at <span className="text-ink">{formatDateTime(job.runAt)}</span>
                        </p>
                        {job.nextRetryAt ? (
                          <p className="text-amber-300">Next retry {formatDateTime(job.nextRetryAt)}</p>
                        ) : null}
                        {job.externalId ? (
                          <p className="font-mono text-[9px] text-faint">id {job.externalId}</p>
                        ) : null}
                        <p className="font-mono text-[9px] text-faint">{job.idempotencyKey}</p>
                      </div>

                      {job.lastError ? (
                        <p className="mt-2 rounded-lg border border-rose-500/20 bg-rose-500/[0.06] px-2.5 py-1.5 text-[10px] leading-relaxed text-rose-200">
                          {job.lastError}
                        </p>
                      ) : null}

                      {job.permalink ? (
                        <a
                          href={job.permalink}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[10px] text-sky-300 hover:underline"
                        >
                          <ExternalLink className="h-2.5 w-2.5" /> {job.permalink}
                        </a>
                      ) : null}

                      {job.attemptsLog.length ? (
                        <details className="group mt-2">
                          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[10px] text-faint hover:text-muted">
                            <Timer className="h-2.5 w-2.5" /> {job.attemptsLog.length} attempt
                            {job.attemptsLog.length === 1 ? "" : "s"} logged
                          </summary>
                          <ol className="mt-2 space-y-1.5">
                            {job.attemptsLog.map((attempt) => (
                              <li
                                key={attempt.id}
                                className="flex items-start gap-2 rounded-lg border border-line/70 bg-black/20 px-2.5 py-2"
                              >
                                <span
                                  className={cn(
                                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px]",
                                    attempt.status === "SUCCESS"
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-rose-500/15 text-rose-300",
                                  )}
                                >
                                  {attempt.status === "SUCCESS" ? "✓" : "!"}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[10px] text-ink">
                                    Attempt {attempt.attemptNumber} · {attempt.status.toLowerCase()}
                                    {attempt.errorCode ? ` · ${attempt.errorCode}` : ""}
                                  </p>
                                  {attempt.errorMessage ? (
                                    <p className="mt-0.5 text-[9px] leading-relaxed text-rose-200/80">
                                      {attempt.errorMessage}
                                    </p>
                                  ) : null}
                                  <p className="mt-0.5 text-[9px] text-faint">
                                    {relativeTime(attempt.createdAt)} · {attempt.durationMs}ms
                                    {attempt.retryable ? " · retryable" : ""}
                                  </p>
                                </div>
                              </li>
                            ))}
                          </ol>
                        </details>
                      ) : null}

                      {retryable ? (
                        <div className="mt-2.5 flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => void retryJob(job.id)}
                            loading={action === `retry:${job.id}`}
                            disabled={!!action}
                          >
                            <RotateCcw className="h-3 w-3" /> Retry job
                          </Button>
                          <span className="text-[9px] text-faint">
                            Resets attempts and dispatches this platform only.
                          </span>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>AI orchestration</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  The persisted node trace for the generation run behind this post.
                </p>
              </div>
              <Badge tone={aiRun?.degraded ? "warning" : "brand"}>
                <Cpu className="h-2.5 w-2.5" /> {latestRuns.length} run{latestRuns.length === 1 ? "" : "s"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {aiRun?.steps?.length ? (
                <AiTrace
                  steps={aiRun.steps}
                  provider={aiRun.provider}
                  model={aiRun.model}
                  latencyMs={aiRun.latencyMs}
                  tokens={aiRun.promptTokens + aiRun.outputTokens}
                  degraded={aiRun.degraded}
                  offline={aiRun.provider === "mock"}
                  defaultOpen
                />
              ) : (
                <div className="rounded-xl border border-dashed border-line px-4 py-5 text-center">
                  <Cpu className="mx-auto h-4 w-4 text-faint" />
                  <p className="mt-2 text-[11px] text-muted">
                    This post was written manually or the AI run is no longer available.
                  </p>
                </div>
              )}

              {latestRuns.length > 1 ? (
                <div className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-faint">
                    Earlier runs
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {latestRuns
                      .filter((run) => run.id !== aiRun?.id)
                      .slice(0, 4)
                      .map((run) => (
                        <li key={run.id} className="flex items-center gap-2 text-[10px] text-muted">
                          <span className="h-1 w-1 rounded-full bg-violet-400" />
                          <span className="font-mono text-[9px]">
                            {run.provider}/{run.model}
                          </span>
                          <span className="ml-auto text-faint">
                            {run.findingsCount} findings · {relativeTime(run.createdAt)}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Audit trail</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Every state-changing action on this post.</p>
              </div>
              <History className="h-4 w-4 text-faint" />
            </CardHeader>
            <CardContent>
              {activity.length === 0 ? (
                <p className="text-[11px] text-faint">No audit entries yet.</p>
              ) : (
                <ol className="space-y-2">
                  {activity.map((entry) => (
                    <li key={entry.id} className="flex gap-2.5">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400/70" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-[11px] text-ink">
                            {ACTION_LABELS[entry.action] ?? entry.action}
                          </p>
                          {entry.actor ? (
                            <span className="text-[10px] text-faint">by {entry.actor.name}</span>
                          ) : (
                            <span className="text-[10px] text-faint">by system</span>
                          )}
                          <span className="ml-auto text-[9px] text-faint">
                            {relativeTime(entry.createdAt)}
                          </span>
                        </div>
                        {entry.metadata && Object.keys(entry.metadata).length ? (
                          <p className="mt-0.5 truncate font-mono text-[9px] text-faint">
                            {Object.entries(entry.metadata)
                              .slice(0, 3)
                              .map(([key, value]) => `${key}: ${String(value)}`)
                              .join(" · ")}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Publishing readiness</CardTitle>
                <p className="mt-1 text-[11px] text-muted">The hard gates between a draft and a live post.</p>
              </div>
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                {
                  label: "AI draft generated",
                  ok: Boolean(post.aiRunId || post.aiProvider),
                  detail: post.aiProvider ? `${post.aiProvider} · ${post.aiModel}` : "Written manually",
                },
                {
                  label: "Claim checks clear",
                  ok: blocking === 0,
                  detail:
                    blocking === 0
                      ? `Score ${reportView?.score ?? post.complianceScore}/100`
                      : `${blocking} blocking issue${blocking === 1 ? "" : "s"}`,
                },
                {
                  label: "Explicit human approval",
                  ok: Boolean(post.approvedAt),
                  detail:
                    post.approvedAt && approvedBy
                      ? `${approvedBy.actor?.name ?? "Reviewer"} · ${relativeTime(post.approvedAt)}`
                      : "Locked until reviewed",
                },
                {
                  label: "Delivery job dispatched",
                  ok: post.jobs.length > 0,
                  detail:
                    post.jobs.length > 0
                      ? `${post.jobs.length} job${post.jobs.length === 1 ? "" : "s"} · ${
                          post.jobs.filter((job) => job.status === "PUBLISHED").length
                        } published`
                      : "Nothing scheduled",
                },
              ].map((check) => (
                <div key={check.label} className="flex items-start gap-2.5 rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
                  <span
                    className={cn(
                      "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px]",
                      check.ok ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300",
                    )}
                  >
                    {check.ok ? "✓" : "!"}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-ink">{check.label}</p>
                    <p className="mt-0.5 text-[10px] text-faint">{check.detail}</p>
                  </div>
                </div>
              ))}

              {activeJob ? (
                <div className="flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/[0.06] px-3 py-2.5">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-violet-300" />
                  <p className="text-[10px] leading-relaxed text-violet-100">
                    {activeJob.status === "SCHEDULED"
                      ? `Next delivery ${formatDateTime(activeJob.runAt)}.`
                      : `A ${activeJob.status.toLowerCase()} job is being processed now.`}
                  </p>
                </div>
              ) : !post.approvedAt && post.status !== "PUBLISHED" ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <p className="text-[10px] leading-relaxed text-amber-100">
                    Publishing is hard-locked until this version has explicit approval.
                  </p>
                </div>
              ) : null}

              {publishable ? (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Button size="sm" onClick={() => openPublish("now")}>
                    <Rocket className="h-3 w-3" /> Publish now
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => openPublish("schedule")}>
                    <CalendarClock className="h-3 w-3" /> Schedule
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Claim & compliance review</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  {editing ? "Live checks on your unsaved edits." : "Deterministic checks against brand facts."}
                </p>
              </div>
              <Badge tone={reportView?.passed ? "success" : "danger"} dot>
                {validating ? "Checking…" : reportView?.passed ? "Clear" : `${blocking} blockers`}
              </Badge>
            </CardHeader>
            <CardContent>
              <CompliancePanel
                report={reportView}
                onRecheck={canWrite && !editing ? () => void recheck() : undefined}
                rechecking={validating}
                compact
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Approval trail</CardTitle>
                <p className="mt-1 text-[11px] text-muted">
                  {post.approvals.length} decision{post.approvals.length === 1 ? "" : "s"} recorded
                </p>
              </div>
              <Users className="h-4 w-4 text-faint" />
            </CardHeader>
            <CardContent>
              {post.approvals.length === 0 ? (
                <p className="text-[11px] text-faint">Not submitted for review yet.</p>
              ) : (
                <ol className="relative space-y-3 pl-1">
                  {post.approvals.map((entry, index) => {
                    const meta = APPROVAL_META[entry.action];
                    return (
                      <li key={entry.id} className="flex gap-2.5">
                        <div className="flex flex-col items-center">
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border",
                              entry.action === "APPROVED"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : entry.action === "REJECTED"
                                  ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                                  : "border-line bg-white/[0.03] text-muted",
                            )}
                          >
                            <meta.Icon className="h-3 w-3" />
                          </span>
                          {index < post.approvals.length - 1 ? (
                            <span className="mt-1 w-px flex-1 bg-line" />
                          ) : null}
                        </div>
                        <div className="min-w-0 flex-1 pb-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[11px] font-medium text-ink">{meta.label}</p>
                            <Badge tone={meta.tone}>{entry.fromStatus ?? "—"} → {entry.toStatus ?? "—"}</Badge>
                          </div>
                          <p className="mt-0.5 text-[10px] text-faint">
                            {entry.actor?.name ?? "System"}
                            {entry.actor?.id === currentUserId ? " (you)" : ""} ·{" "}
                            {relativeTime(entry.createdAt)}
                          </p>
                          {entry.comment ? (
                            <p className="mt-1 rounded-lg border border-line bg-white/[0.02] px-2 py-1.5 text-[10px] leading-relaxed text-muted">
                              {entry.comment}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Post details</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Ownership and version metadata.</p>
              </div>
              <Copy className="h-4 w-4 text-faint" />
            </CardHeader>
            <CardContent className="space-y-2.5 text-[10px]">
              {post.author ? (
                <div className="flex items-center gap-2 rounded-xl border border-line bg-white/[0.015] px-3 py-2">
                  <Avatar name={post.author.name} color={post.author.avatarColor} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-ink">{post.author.name}</p>
                    <p className="truncate text-[9px] text-faint">{post.author.email}</p>
                  </div>
                </div>
              ) : null}
              <DetailRow label="Created" value={formatDateTime(post.createdAt)} />
              <DetailRow label="Updated" value={formatDateTime(post.updatedAt)} />
              <DetailRow label="Approved" value={post.approvedAt ? formatDateTime(post.approvedAt) : "Not approved"} />
              <DetailRow label="Scheduled" value={post.scheduledAt ? formatDateTime(post.scheduledAt) : "—"} />
              <DetailRow label="Published" value={post.publishedAt ? formatDateTime(post.publishedAt) : "—"} />
              <DetailRow label="Version" value={`v${post.version}`} />
              <DetailRow label="Post ID" value={post.id} mono />
              {post.publishes.length ? (
                <div className="space-y-1 border-t border-line/70 pt-2.5">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.16em] text-faint">
                    Deliveries
                  </p>
                  {post.publishes.map((delivery) => (
                    <div key={delivery.id} className="flex items-center gap-2">
                      <PlatformBadge platform={delivery.platform} compact />
                      <span className="truncate font-mono text-[9px] text-faint">{delivery.externalPostId}</span>
                      {delivery.permalink ? (
                        <a
                          href={delivery.permalink}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-auto text-sky-300 hover:underline"
                        >
                          open
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle>Actions</CardTitle>
                <p className="mt-1 text-[11px] text-muted">Duplicate, withdraw or delete this post.</p>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {canWrite ? (
                <Button
                  variant="secondary"
                  className="w-full justify-start"
                  onClick={() => void duplicatePost()}
                  loading={action === "duplicate"}
                  disabled={!!action}
                >
                  <Copy className="h-3.5 w-3.5" /> Duplicate as new draft
                </Button>
              ) : null}

              {canReview && ["PENDING_APPROVAL", "APPROVED", "SCHEDULED", "QUEUED", "FAILED"].includes(post.status) ? (
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() => setCancelOpen(true)}
                  disabled={!!action}
                >
                  <Ban className="h-3.5 w-3.5" /> Cancel scheduled delivery
                </Button>
              ) : null}

              {canWrite && ["DRAFT", "REJECTED", "CANCELLED", "FAILED"].includes(post.status) ? (
                <Button
                  variant="danger"
                  className="w-full justify-start"
                  onClick={() => setDeleteOpen(true)}
                  disabled={!!action}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete post
                </Button>
              ) : null}

              {post.status === "PENDING_APPROVAL" ? (
                <p className="pt-1 text-[10px] leading-relaxed text-faint">
                  Requested by {post.author?.name ?? "the author"}. Reviewers can approve or reject; authors can
                  still edit (which updates this version).
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        title={publishMode === "schedule" ? "Schedule delivery" : "Publish now"}
        description="Both platforms run as durable jobs with retries and an idempotency key. The mock provider is clearly labelled as simulated."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPublishOpen(false)} disabled={action === "publish"}>
              Cancel
            </Button>
            <Button onClick={() => void publish()} loading={action === "publish"}>
              {publishMode === "schedule" ? (
                <>
                  <CalendarClock className="h-3.5 w-3.5" /> Schedule jobs
                </>
              ) : (
                <>
                  <Rocket className="h-3.5 w-3.5" /> Publish now
                </>
              )}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPublishMode("now")}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left text-[11px] transition-colors",
                publishMode === "now"
                  ? "border-violet-400/50 bg-violet-500/15 text-ink"
                  : "border-line bg-white/[0.015] text-muted hover:text-ink",
              )}
            >
              <span className="flex items-center gap-1.5 font-medium">
                <Rocket className="h-3.5 w-3.5" /> Publish immediately
              </span>
              <span className="mt-0.5 block text-[10px] text-faint">Dispatch both platform jobs now.</span>
            </button>
            <button
              type="button"
              onClick={() => setPublishMode("schedule")}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left text-[11px] transition-colors",
                publishMode === "schedule"
                  ? "border-violet-400/50 bg-violet-500/15 text-ink"
                  : "border-line bg-white/[0.015] text-muted hover:text-ink",
              )}
            >
              <span className="flex items-center gap-1.5 font-medium">
                <CalendarClock className="h-3.5 w-3.5" /> Schedule
              </span>
              <span className="mt-0.5 block text-[10px] text-faint">Queue for a future time.</span>
            </button>
          </div>

          {publishMode === "schedule" ? (
            <Field label="Run at" hint="The sweeper or worker picks this up within seconds of the scheduled time.">
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(event) => setScheduledAt(event.target.value)}
              />
            </Field>
          ) : null}

          <div className="rounded-xl border border-line bg-white/[0.015] px-3 py-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-ink">Simulate provider failures</p>
                <p className="mt-0.5 text-[10px] leading-relaxed text-faint">
                  Fail the first N attempts with a retryable 429/504 so the backoff pipeline is visible in the job
                  monitor. Set to 0 for a clean delivery.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  size="icon"
                  variant="secondary"
                  onClick={() => setSimulateFailures((value) => Math.max(0, value - 1))}
                  disabled={simulateFailures === 0}
                  aria-label="Decrease simulated failures"
                >
                  −
                </Button>
                <span className="w-6 text-center text-sm font-semibold tabular-nums text-ink">
                  {simulateFailures}
                </span>
                <Button
                  size="icon"
                  variant="secondary"
                  onClick={() => setSimulateFailures((value) => Math.min(5, value + 1))}
                  disabled={simulateFailures === 5}
                  aria-label="Increase simulated failures"
                >
                  +
                </Button>
              </div>
            </div>
            {simulateFailures > 0 ? (
              <p className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.05] px-2 py-1.5 text-[9px] text-amber-200">
                With maxAttempts 4, {simulateFailures >= 4 ? "this job will exhaust its retry budget and end FAILED" : "the job will recover on a later attempt"}.
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
            <p className="text-[10px] text-muted">
              Target platforms:{" "}
              <span className="text-ink">
                {post.platforms.map((platform) => PLATFORMS[platform].label).join(", ")}
              </span>
            </p>
            <p className="mt-1 font-mono text-[9px] text-faint">
              {post.platforms.map((platform) => `cadence:${post.id}:${platform}:v${post.version}`).join(" · ")}
            </p>
          </div>
        </div>
      </Modal>

      <Modal
        open={approveOpen}
        onClose={() => setApproveOpen(false)}
        title="Approve this post?"
        description="Approval is the explicit human gate. It unlocks publishing for this version only."
        footer={
          <>
            <Button variant="ghost" onClick={() => setApproveOpen(false)} disabled={action === "approve"}>
              Not yet
            </Button>
            <Button variant="success" onClick={() => void approve()} loading={action === "approve"}>
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve version {post.version}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
            <ScoreRing score={reportView?.score ?? post.complianceScore} size={44} />
            <div>
              <p className="text-[11px] font-medium text-ink">
                {blocking === 0 ? "No blocking claim issues" : `${blocking} blocker(s) must be fixed first`}
              </p>
              <p className="mt-0.5 text-[10px] text-faint">
                Approving will also re-run the compliance engine on the stored content.
              </p>
            </div>
          </div>
          <Field label="Review note" optional>
            <Textarea
              value={approveComment}
              onChange={(event) => setApproveComment(event.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Looks good — brand voice and claims check out."
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject this post"
        description="The author sees your reason and can revise, edit and resubmit."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRejectOpen(false)} disabled={action === "reject"}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void reject()} loading={action === "reject"}>
              <XCircle className="h-3.5 w-3.5" /> Reject post
            </Button>
          </>
        }
      >
        <Field label="Rejection reason" hint="Required — at least 5 characters.">
          <Textarea
            value={rejectReason}
            onChange={(event) => setRejectReason(event.target.value)}
            rows={4}
            maxLength={500}
            placeholder="The second claim is unsupported. Please remove the revenue number and resubmit."
          />
        </Field>
      </Modal>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel scheduled delivery?"
        description="Pending and queued jobs for this post will be cancelled. Published history is not affected."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelOpen(false)} disabled={action === "cancel"}>
              Keep schedule
            </Button>
            <Button variant="danger" onClick={() => void cancelPost()} loading={action === "cancel"}>
              <Ban className="h-3.5 w-3.5" /> Cancel delivery
            </Button>
          </>
        }
      >
        <p className="text-[11px] leading-relaxed text-muted">
          The post becomes <span className="text-ink">CANCELLED</span>. You can edit it or publish it again later —
          but only while its approval is still valid.
        </p>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this post?"
        description="This permanently removes the post, its jobs, attempts and approval trail. This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)} disabled={action === "delete"}>
              Keep post
            </Button>
            <Button variant="danger" onClick={() => void deletePost()} loading={action === "delete"}>
              <Trash2 className="h-3.5 w-3.5" /> Delete permanently
            </Button>
          </>
        }
      >
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.06] px-3 py-2.5">
          <p className="text-[11px] font-medium text-rose-100">{post.title}</p>
          <p className="mt-1 text-[10px] text-rose-100/70">
            Status {post.status} · v{post.version} · {post.jobs.length} jobs
          </p>
        </div>
      </Modal>
    </div>
  );
}

function MetaBlock({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-line bg-white/[0.015] px-3 py-2.5">
      <p className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-faint">
        {Icon ? <Icon className="h-2.5 w-2.5" /> : null}
        {label}
      </p>
      <p className="mt-1 line-clamp-3 text-[10px] leading-relaxed text-muted">{value}</p>
    </div>
  );
}

function DetailRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-faint">{label}</span>
      <span className={cn("truncate text-right text-muted", mono && "font-mono text-[9px]")}>{value}</span>
    </div>
  );
}
