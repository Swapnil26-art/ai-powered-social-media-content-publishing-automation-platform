"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Wand2,
  Save,
  Send,
  Image as ImageIcon,
  Link2,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  ChevronDown,
  Info,
  AlertTriangle,
  Hash,
  Target,
  Zap,
} from "lucide-react";
import type { ComplianceReport, GenerationResponse, Platform } from "@/lib/client/types";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, SectionLabel } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, TagInput, Textarea } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { CompliancePanel } from "@/components/compliance-panel";
import { AiTrace } from "@/components/ai-trace";
import { CopyButton } from "@/components/ui/misc";
import { TONES } from "@/lib/constants";
import { cn } from "@/lib/cn";
import { truncate } from "@/lib/format";

const EXAMPLES = [
  {
    label: "Launch an offer",
    topic: "Announcing a two-week brand identity sprint for early-stage founders",
    audience: "pre-seed founders preparing to launch",
    offer: "A two-week sprint covering positioning, identity and a launch-ready site",
    keywords: ["brand sprint", "startup branding", "launch"],
    tone: "friendly",
  },
  {
    label: "Share a case study",
    topic: "Case study: how we rebuilt Lumen Coffee's packaging for shelf",
    audience: "consumer brand founders and marketing leads",
    offer: "Packaging design and a scalable brand system",
    keywords: ["packaging design", "case study", "retail"],
    tone: "professional",
  },
  {
    label: "Behind the scenes",
    topic: "What our typography exploration week looked like in the studio",
    audience: "designers and creative directors",
    offer: "",
    keywords: ["typography", "studio life", "print"],
    tone: "witty",
  },
];

const GENERATION_STEPS = [
  "Loading brand facts & guardrails",
  "Calling the language model",
  "Running claim validation",
  "Repairing flagged copy if needed",
  "Scoring & normalising output",
];

type BriefState = {
  topic: string;
  audience: string;
  tone: string;
  platforms: Platform[];
  keywords: string[];
  offer: string;
  businessName: string;
  businessDescription: string;
  industry: string;
  website: string;
  bannedPhrases: string[];
};

export function ComposeView({
  role,
  ai,
  workspace,
}: {
  role: string;
  ai: { provider: string; model: string; offline: boolean; notice?: string };
  workspace: {
    businessName: string;
    businessDescription: string;
    industry: string | null;
    website: string | null;
    targetAudience: string | null;
    defaultTone: string;
    brandKeywords: string[];
    bannedPhrases: string[];
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const canWrite = role !== "VIEWER";

  const [brief, setBrief] = React.useState<BriefState>({
    topic: "",
    audience: workspace.targetAudience ?? "",
    tone: workspace.defaultTone,
    platforms: ["INSTAGRAM", "FACEBOOK"],
    keywords: workspace.brandKeywords.slice(0, 5),
    offer: "",
    businessName: workspace.businessName,
    businessDescription: workspace.businessDescription,
    industry: workspace.industry ?? "",
    website: workspace.website ?? "",
    bannedPhrases: workspace.bannedPhrases,
  });

  const [result, setResult] = React.useState<GenerationResponse | null>(null);
  const [caption, setCaption] = React.useState("");
  const [hashtags, setHashtags] = React.useState<string[]>([]);
  const [cta, setCta] = React.useState("");
  const [imageIdea, setImageIdea] = React.useState("");
  const [mediaUrl, setMediaUrl] = React.useState("");
  const [report, setReport] = React.useState<ComplianceReport | null>(null);
  const [generating, setGenerating] = React.useState(false);
  const [generationStep, setGenerationStep] = React.useState(0);
  const [saving, setSaving] = React.useState<"draft" | "submit" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [validating, setValidating] = React.useState(false);
  const variation = React.useRef(0);
  const hasDraft = Boolean(result);

  React.useEffect(() => {
    if (!generating) {
      setGenerationStep(0);
      return;
    }
    const id = window.setInterval(() => {
      setGenerationStep((step) => Math.min(step + 1, GENERATION_STEPS.length - 1));
    }, 850);
    return () => window.clearInterval(id);
  }, [generating]);

  // Live re-validation while the copy is edited.
  React.useEffect(() => {
    if (!hasDraft) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setValidating(true);
      try {
        const res = await apiFetch<{ compliance: ComplianceReport }>("/api/ai/validate", {
          method: "POST",
          body: { caption, hashtags, cta: cta || null, platforms: brief.platforms },
          signal: controller.signal,
        });
        setReport(res.compliance);
      } catch {
        /* ignore background validation errors */
      } finally {
        setValidating(false);
      }
    }, 600);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [caption, hashtags, cta, brief.platforms, hasDraft]);

  function update<K extends keyof BriefState>(key: K, value: BriefState[K]) {
    setBrief((prev) => ({ ...prev, [key]: value }));
  }

  async function generate(regenerate = false) {
    if (!brief.topic.trim() || !brief.audience.trim() || !brief.platforms.length) {
      setError("Add a topic, an audience and at least one platform before generating.");
      return;
    }
    setGenerating(true);
    setError(null);
    if (regenerate) variation.current += 1;
    try {
      const response = await apiFetch<GenerationResponse>("/api/ai/generate", {
        method: "POST",
        body: {
          topic: brief.topic,
          audience: brief.audience,
          tone: brief.tone,
          platforms: brief.platforms,
          keywords: brief.keywords,
          offer: brief.offer || undefined,
          businessName: brief.businessName || undefined,
          businessDescription: brief.businessDescription || undefined,
          industry: brief.industry || undefined,
          website: brief.website || undefined,
          bannedPhrases: brief.bannedPhrases,
          variation: variation.current,
          saveAsDraft: false,
        },
      });
      setResult(response);
      setCaption(response.content.caption);
      setHashtags(response.content.hashtags);
      setCta(response.content.cta);
      setImageIdea(response.content.imageIdea);
      setReport(response.compliance);
      toast({
        title: regenerate ? "New variation generated" : "Draft generated",
        description: `${response.provider} · ${(response.latencyMs / 1000).toFixed(1)}s · score ${response.compliance.score}/100`,
        tone: "success",
      });
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast({ title: "Generation failed", description: message, tone: "error" });
    } finally {
      setGenerating(false);
    }
  }

  async function recheck() {
    setValidating(true);
    try {
      const res = await apiFetch<{ compliance: ComplianceReport }>("/api/ai/validate", {
        method: "POST",
        body: { caption, hashtags, cta: cta || null, platforms: brief.platforms },
      });
      setReport(res.compliance);
      toast({ title: `Score ${res.compliance.score}/100`, tone: res.compliance.passed ? "success" : "warning" });
    } catch (err) {
      toast({ title: "Validation failed", description: errorMessage(err), tone: "error" });
    } finally {
      setValidating(false);
    }
  }

  async function save(submitAfter: boolean) {
    if (!result) return;
    setSaving(submitAfter ? "submit" : "draft");
    setError(null);
    try {
      const title = brief.topic.trim().replace(/\s+/g, " ").slice(0, 120);
      const payload: Record<string, unknown> = {
        title: title.charAt(0).toUpperCase() + title.slice(1),
        topic: brief.topic,
        audience: brief.audience,
        tone: brief.tone,
        caption,
        hashtags,
        cta: cta || null,
        imageIdea: imageIdea || null,
        mediaUrl: mediaUrl.trim() || null,
        platforms: brief.platforms,
        aiRunId: result.aiRunId,
        aiProvider: result.provider,
        aiModel: result.model,
        aiDegraded: result.offline || result.degraded,
      };

      const created = await apiFetch<{ post: { id: string } }>("/api/posts", {
        method: "POST",
        body: payload,
      });

      if (submitAfter) {
        try {
          await apiFetch(`/api/posts/${created.post.id}/submit`, { method: "POST", body: {} });
          toast({
            title: "Saved and submitted for approval",
            description: "A reviewer must approve it before anything can be published.",
            tone: "success",
          });
        } catch (err) {
          toast({
            title: "Saved as draft — submission blocked",
            description: errorMessage(err),
            tone: "warning",
          });
        }
      } else {
        toast({ title: "Draft saved", tone: "success" });
      }

      router.push(`/posts/${created.post.id}`);
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast({ title: "Could not save post", description: message, tone: "error" });
      setSaving(null);
    }
  }

  const strictestMax = Math.min(
    ...brief.platforms.map((p) => (p === "INSTAGRAM" ? 2200 : 63_206)),
  );
  const overLimit = caption.length > strictestMax;
  const blocking = report?.blocking ?? 0;
  const editedSinceGeneration =
    result &&
    (caption !== result.content.caption ||
      cta !== result.content.cta ||
      hashtags.join(",") !== result.content.hashtags.join(","));

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={
          <>
            <Sparkles className="h-3 w-3 text-violet-300" /> AI composer · orchestrator trace included
          </>
        }
        title="Generate a post"
        description="Ground the model in your business facts, choose the audience and tone, then review the claim checks before saving."
        actions={
          <Badge tone={ai.offline ? "warning" : "success"} dot>
            {ai.offline ? "Offline copywriter" : `${ai.provider} · ${ai.model}`}
          </Badge>
        }
      />

      {!canWrite ? (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 text-amber-300" />
          <p className="text-[11px] text-amber-100">
            You are signed in as a viewer. Generation and saving are disabled — switch to the Manager or Admin
            demo account to create content.
          </p>
        </div>
      ) : null}

      {ai.offline ? (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.05] px-3 py-2.5">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          <p className="text-[11px] leading-relaxed text-amber-100/90">
            No hosted model key is configured, so Cadence is using its deterministic offline copywriter. Add{" "}
            <code className="rounded bg-black/30 px-1 font-mono text-[10px]">GEMINI_API_KEY</code> (free tier),
            <code className="rounded bg-black/30 px-1 font-mono text-[10px]"> GROQ_API_KEY</code> or
            <code className="rounded bg-black/30 px-1 font-mono text-[10px]"> OPENROUTER_API_KEY</code> to switch
            to live model output. Compliance checks run identically either way.
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[400px_minmax(0,1fr)] xl:grid-cols-[430px_minmax(0,1fr)]">
        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>The brief</CardTitle>
                <p className="mt-1 text-[11px] text-muted">What should this post accomplish?</p>
              </div>
              <Badge tone="brand">Step 1</Badge>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <Field label="Topic / goal" hint="Be specific. The model will not invent facts beyond your brand profile.">
                <Textarea
                  value={brief.topic}
                  onChange={(e) => update("topic", e.target.value)}
                  placeholder="e.g. Announcing a two-week brand identity sprint for early-stage founders"
                  rows={3}
                  maxLength={600}
                />
              </Field>

              <Field label="Target audience">
                <Input
                  value={brief.audience}
                  onChange={(e) => update("audience", e.target.value)}
                  placeholder="e.g. pre-seed founders preparing to launch"
                  maxLength={300}
                />
              </Field>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between">
                  <SectionLabel>Tone</SectionLabel>
                  <span className="text-[10px] text-faint">{TONES.find((t) => t.value === brief.tone)?.hint}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TONES.map((tone) => (
                    <button
                      key={tone.value}
                      type="button"
                      onClick={() => update("tone", tone.value)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors",
                        brief.tone === tone.value
                          ? "border-violet-400/50 bg-violet-500/15 text-violet-100"
                          : "border-line bg-white/[0.015] text-muted hover:border-white/15 hover:text-ink",
                      )}
                    >
                      {tone.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <SectionLabel>Platforms</SectionLabel>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  {(["FACEBOOK", "INSTAGRAM"] as Platform[]).map((platform) => {
                    const active = brief.platforms.includes(platform);
                    return (
                      <button
                        key={platform}
                        type="button"
                        onClick={() =>
                          update(
                            "platforms",
                            active
                              ? brief.platforms.filter((p) => p !== platform)
                              : [...brief.platforms, platform],
                          )
                        }
                        className={cn(
                          "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] transition-colors",
                          active
                            ? "border-violet-400/40 bg-violet-500/10 text-ink"
                            : "border-line bg-white/[0.015] text-muted hover:text-ink",
                        )}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: platform === "FACEBOOK" ? "#1877F2" : "#E1306C" }}
                        />
                        {platform === "FACEBOOK" ? "Facebook" : "Instagram"}
                        <span
                          className={cn(
                            "ml-auto flex h-3.5 w-3.5 items-center justify-center rounded border text-[8px]",
                            active ? "border-violet-400/60 bg-violet-500 text-white" : "border-line text-transparent",
                          )}
                        >
                          ✓
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Field label="Keywords" hint="Optional — hashtags and phrasing lean on these.">
                <TagInput
                  values={brief.keywords}
                  onChange={(values) => update("keywords", values)}
                  max={12}
                  placeholder="brand strategy, packaging…"
                />
              </Field>

              <Field label="Offer / key message" optional>
                <Input
                  value={brief.offer}
                  onChange={(e) => update("offer", e.target.value)}
                  placeholder="e.g. A two-week sprint covering positioning and identity"
                />
              </Field>

              <details className="group rounded-xl border border-line bg-white/[0.015]">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  <span className="flex-1 text-[11px] font-medium text-ink">Brand facts used for grounding</span>
                  <ChevronDown className="h-3 w-3 text-faint transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-3 border-t border-line/70 px-3 py-3">
                  <Field label="Business name">
                    <Input value={brief.businessName} onChange={(e) => update("businessName", e.target.value)} />
                  </Field>
                  <Field label="What the business does">
                    <Textarea
                      value={brief.businessDescription}
                      onChange={(e) => update("businessDescription", e.target.value)}
                      rows={4}
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Industry">
                      <Input value={brief.industry} onChange={(e) => update("industry", e.target.value)} />
                    </Field>
                    <Field label="Website">
                      <Input value={brief.website} onChange={(e) => update("website", e.target.value)} />
                    </Field>
                  </div>
                  <Field label="Banned phrases" hint="Any occurrence blocks approval until removed.">
                    <TagInput
                      values={brief.bannedPhrases}
                      onChange={(values) => update("bannedPhrases", values)}
                      max={20}
                      placeholder="cheap, guaranteed…"
                    />
                  </Field>
                  <p className="text-[9px] leading-relaxed text-faint">
                    These overrides apply to this generation only. Defaults live in{" "}
                    <a href="/settings" className="text-violet-300 hover:underline">
                      Settings
                    </a>
                    .
                  </p>
                </div>
              </details>

              {error ? (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                  {error}
                </div>
              ) : null}

              <Button
                onClick={() => void generate(false)}
                loading={generating}
                disabled={!canWrite}
                className="w-full"
                size="lg"
              >
                <Wand2 className="h-4 w-4" />
                {generating ? "Generating…" : result ? "Generate again" : "Generate content"}
              </Button>
              <p className="text-center text-[9px] text-faint">
                Runs through guardrails → generate → validate → repair → score
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          {!result && !generating ? (
            <>
              <Card className="overflow-hidden">
                <div className="relative border-b border-line/70 bg-gradient-to-br from-violet-500/[0.12] via-transparent to-cyan-500/[0.06] px-6 py-8">
                  <div className="absolute right-6 top-6 hidden text-violet-300/30 sm:block">
                    <Sparkles className="h-16 w-16" />
                  </div>
                  <h2 className="max-w-md text-xl font-semibold leading-tight tracking-[-0.02em] text-ink">
                    A draft you can defend in review.
                  </h2>
                  <p className="mt-2 max-w-lg text-xs leading-relaxed text-muted">
                    The orchestrator keeps a trace of every node, the model output is constrained to your brand
                    facts, and the claim validator blocks guarantees and invented numbers before a human ever
                    sees them.
                  </p>
                  <div className="mt-5 flex flex-wrap gap-2">
                    {["Grounded generation", "Claim validation", "Self-repair pass", "Approval gate"].map((label) => (
                      <span
                        key={label}
                        className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] text-muted"
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 p-5 sm:grid-cols-3">
                  {[
                    { icon: Target, title: "Audience-first", body: "Tone and angle adapt to the people you name." },
                    { icon: Hash, title: "Platform limits", body: "Hashtag and caption rules enforced per network." },
                    { icon: ShieldCheck, title: "Evidence check", body: "Numbers must exist in your brand facts." },
                  ].map((item) => (
                    <div key={item.title} className="rounded-xl border border-line bg-white/[0.015] p-3">
                      <item.icon className="h-3.5 w-3.5 text-violet-300" />
                      <p className="mt-2 text-[11px] font-medium text-ink">{item.title}</p>
                      <p className="mt-1 text-[10px] leading-relaxed text-muted">{item.body}</p>
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Start from an example</CardTitle>
                    <p className="mt-1 text-[11px] text-muted">One click fills the brief with a realistic Nordwave Studio request.</p>
                  </div>
                  <Zap className="h-4 w-4 text-amber-300" />
                </CardHeader>
                <CardContent className="grid gap-2 sm:grid-cols-3">
                  {EXAMPLES.map((example) => (
                    <button
                      key={example.label}
                      onClick={() => {
                        setBrief((prev) => ({
                          ...prev,
                          topic: example.topic,
                          audience: example.audience,
                          tone: example.tone,
                          keywords: example.keywords,
                          offer: example.offer,
                          platforms: ["INSTAGRAM", "FACEBOOK"],
                        }));
                      }}
                      className="group rounded-xl border border-line bg-white/[0.015] p-3 text-left transition-colors hover:border-violet-400/40"
                    >
                      <p className="text-[11px] font-medium text-ink group-hover:text-violet-200">{example.label}</p>
                      <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-muted">
                        {truncate(example.topic, 80)}
                      </p>
                    </button>
                  ))}
                </CardContent>
              </Card>
            </>
          ) : null}

          {generating ? (
            <Card className="p-6">
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/10">
                  <Sparkles className="h-4 w-4 animate-pulse text-violet-300" />
                </div>
                <div>
                  <p className="text-sm font-medium text-ink">Orchestrating your draft…</p>
                  <p className="text-[11px] text-muted">
                    {ai.offline ? "Offline copywriter" : `${ai.provider} · ${ai.model}`} · this usually takes 2–8s
                  </p>
                </div>
              </div>
              <ol className="space-y-3">
                {GENERATION_STEPS.map((step, index) => {
                  const done = index < generationStep;
                  const active = index === generationStep;
                  return (
                    <li key={step} className="flex items-center gap-3">
                      <span
                        className={cn(
                          "flex h-5 w-5 items-center justify-center rounded-full border text-[9px]",
                          done
                            ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                            : active
                              ? "border-violet-400/50 bg-violet-500/15 text-violet-200"
                              : "border-line text-faint",
                        )}
                      >
                        {done ? "✓" : active ? <RefreshCw className="h-2.5 w-2.5 animate-spin" /> : index + 1}
                      </span>
                      <span className={cn("text-[11px]", done || active ? "text-ink" : "text-faint")}>{step}</span>
                    </li>
                  );
                })}
              </ol>
            </Card>
          ) : null}

          {result && !generating ? (
            <>
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>Draft output</CardTitle>
                    <Badge tone="brand">{result.provider}</Badge>
                    <Badge tone="neutral">{(result.latencyMs / 1000).toFixed(1)}s</Badge>
                    {editedSinceGeneration ? (
                      <span className="flex items-center gap-1 text-[10px] text-amber-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> edited
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CopyButton
                      value={[caption, cta, hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n")}
                      label="Copy post"
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Field
                    label="Caption"
                    hint={
                      overLimit
                        ? `Over the strictest platform limit (${strictestMax} chars)`
                        : `${caption.length} / ${strictestMax} characters · strictest selected platform`
                    }
                  >
                    <div className="relative">
                      <Textarea
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        rows={10}
                        className={cn("pr-4", overLimit && "border-rose-500/50")}
                      />
                      <div className="pointer-events-none absolute inset-x-3 bottom-2 h-0.5 overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className={cn(
                            "h-full transition-all",
                            overLimit ? "bg-rose-400" : caption.length > strictestMax * 0.85 ? "bg-amber-400" : "bg-violet-400",
                          )}
                          style={{ width: `${Math.min(100, (caption.length / strictestMax) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </Field>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Hashtags">
                      <TagInput
                        values={hashtags}
                        onChange={setHashtags}
                        max={30}
                        prefix="#"
                        placeholder="Add hashtags…"
                      />
                    </Field>
                    <Field label="Call to action">
                      <Input
                        value={cta}
                        onChange={(e) => setCta(e.target.value)}
                        placeholder="One concrete next step"
                        maxLength={300}
                      />
                    </Field>
                  </div>

                  <Field label="Visual direction" optional>
                    <Textarea
                      value={imageIdea}
                      onChange={(e) => setImageIdea(e.target.value)}
                      rows={2}
                      placeholder="Art direction for the creative"
                    />
                  </Field>

                  <Field
                    label="Media URL"
                    optional
                    hint="Only needed for real Instagram publishing (public image URL). The mock provider ignores it."
                  >
                    <div className="relative">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                      <Input
                        value={mediaUrl}
                        onChange={(e) => setMediaUrl(e.target.value)}
                        placeholder="https://…/image.jpg"
                        className="pl-9"
                      />
                    </div>
                  </Field>

                  <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
                    <Button variant="secondary" onClick={() => void save(false)} loading={saving === "draft"} disabled={!!saving}>
                      <Save className="h-3.5 w-3.5" /> Save draft
                    </Button>
                    <Button
                      onClick={() => void save(true)}
                      loading={saving === "submit"}
                      disabled={!!saving || blocking > 0}
                      title={blocking > 0 ? "Resolve blocking compliance issues first" : undefined}
                    >
                      <Send className="h-3.5 w-3.5" /> Save & request approval
                    </Button>
                    <Button variant="ghost" onClick={() => void generate(true)} disabled={!!saving}>
                      <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                    </Button>
                    <span className="ml-auto text-[9px] text-faint">
                      Image ideas are copy only — no image API is called.
                    </span>
                  </div>
                  {blocking > 0 ? (
                    <p className="text-[10px] text-rose-300">
                      {blocking} blocking claim{blocking === 1 ? "" : "s"} must be fixed before this can be submitted.
                    </p>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Claim & compliance review</CardTitle>
                    <p className="mt-1 text-[11px] text-muted">
                      Deterministic checks against brand facts, banned phrases and platform limits
                    </p>
                  </div>
                  <Badge tone={report?.passed ? "success" : "danger"} dot>
                    {report?.passed ? "No blockers" : `${blocking} blockers`}
                  </Badge>
                </CardHeader>
                <CardContent>
                  <CompliancePanel report={report} onRecheck={() => void recheck()} rechecking={validating} />
                </CardContent>
              </Card>

              <AiTrace
                steps={result.steps}
                provider={result.provider}
                model={result.model}
                latencyMs={result.latencyMs}
                tokens={result.usage.promptTokens + result.usage.outputTokens}
                offline={result.offline}
                degraded={result.degraded}
              />

              {result.notice ? (
                <div className="flex items-start gap-2 rounded-xl border border-line bg-white/[0.02] px-3 py-2.5">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
                  <p className="text-[10px] leading-relaxed text-muted">{result.notice}</p>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
