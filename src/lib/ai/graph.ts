import type { Prisma, Workspace } from "@prisma/client";
import { prisma } from "../db";
import { logger, errorToLog } from "../logger";
import { ApiError } from "../errors";
import { normalizeHashtags, validateContent, type ComplianceReport, type Finding } from "./compliance";
import { offlineEngine, resolveEngine } from "./index";
import type { AiEngine, GeneratedContent, GenerationBrief, Usage } from "./types";

export type GraphStep = {
  id: string;
  label: string;
  status: "ok" | "skipped" | "failed";
  durationMs: number;
  summary: string;
  meta?: Record<string, unknown>;
};

export type GenerationResult = {
  content: GeneratedContent;
  compliance: ComplianceReport;
  runId: string | null;
  provider: string;
  model: string;
  offline: boolean;
  degraded: boolean;
  steps: GraphStep[];
  usage: Usage;
  latencyMs: number;
  notice?: string;
};

const AI_RUNS_PER_HOUR = 60;

export async function assertAiQuota(workspaceId: string) {
  const since = new Date(Date.now() - 3_600_000);
  const used = await prisma.aiRun.count({
    where: { workspaceId, purpose: "GENERATE", createdAt: { gte: since } },
  });
  if (used >= AI_RUNS_PER_HOUR) {
    throw new ApiError(
      "RATE_LIMITED",
      `Generation limit reached (${AI_RUNS_PER_HOUR} runs/hour per workspace). Try again later.`,
      { used, limit: AI_RUNS_PER_HOUR, window: "1h" },
    );
  }
  return { used, limit: AI_RUNS_PER_HOUR };
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Last-resort deterministic cleanup. Used only when the model cannot repair
 * its own copy (offline mode), so approval is still possible after the
 * offending spans are removed.
 */
export function stripBlockingSpans(content: GeneratedContent, findings: Finding[]): GeneratedContent {
  let caption = content.caption;
  for (const finding of findings) {
    if (finding.severity !== "block" || !finding.match) continue;
    caption = caption.replace(new RegExp(escapeRegExp(finding.match), "gi"), " ");
  }
  const cleaned = caption
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return {
    ...content,
    caption: cleaned.length > 25 ? cleaned : content.caption,
  };
}

export function complianceFor(
  workspace: Pick<Workspace, "businessDescription" | "brandKeywords" | "bannedPhrases">,
  content: GeneratedContent,
  platforms: GenerationBrief["platforms"],
): ComplianceReport {
  return validateContent({
    caption: content.caption,
    hashtags: content.hashtags,
    cta: content.cta,
    platforms,
    businessDescription: workspace.businessDescription,
    brandKeywords: workspace.brandKeywords,
    bannedPhrases: workspace.bannedPhrases,
  });
}

export function composeFinalCaption(content: GeneratedContent): string {
  const parts = [content.caption.trim()];
  if (content.cta.trim()) parts.push(content.cta.trim());
  if (content.hashtags.length) parts.push(content.hashtags.map((t) => `#${t}`).join(" "));
  return parts.filter(Boolean).join("\n\n");
}

function pickBest(
  candidates: Array<{ content: GeneratedContent; compliance: ComplianceReport; usage: Usage }>,
) {
  return candidates.reduce((best, current) => {
    if (current.compliance.blocking !== best.compliance.blocking) {
      return current.compliance.blocking < best.compliance.blocking ? current : best;
    }
    if (current.compliance.score !== best.compliance.score) {
      return current.compliance.score > best.compliance.score ? current : best;
    }
    return current;
  });
}

/**
 * Explicit, observable AI orchestration graph:
 *
 *   guardrails → generate → validate → (repair) → sanitize → finalize → persist
 *
 * Each node records timing and a human-readable summary that is persisted on
 * the AiRun row and surfaced in the post's "AI run" panel. This is a small,
 * purpose-built state machine rather than a generic framework: the graph is
 * linear with one conditional loop, so a typed pipeline is easier to reason
 * about (and cheaper) than pulling in a full agent runtime.
 */
export async function generateContent(params: {
  workspace: Workspace;
  brief: GenerationBrief;
  postId?: string;
}): Promise<GenerationResult> {
  const started = Date.now();
  const steps: GraphStep[] = [];
  const { workspace, brief } = params;
  let usage: Usage = { promptTokens: 0, outputTokens: 0 };
  let degraded = false;
  let notice: string | undefined;
  let failure: string | undefined;

  const record = async <T>(
    id: string,
    label: string,
    fn: () => Promise<{ result: T; summary: string; meta?: Record<string, unknown> }>,
  ): Promise<T> => {
    const t0 = Date.now();
    try {
      const { result, summary, meta } = await fn();
      steps.push({ id, label, status: "ok", durationMs: Date.now() - t0, summary, meta });
      return result;
    } catch (error) {
      steps.push({
        id,
        label,
        status: "failed",
        durationMs: Date.now() - t0,
        summary: error instanceof Error ? error.message : "Unknown error",
      });
      throw error;
    }
  };

  const resolved = resolveEngine();
  let engine: AiEngine = resolved.engine;
  if (resolved.notice) notice = resolved.notice;

  await record("guardrails", "Brand guardrails", async () => {
    const checks = [
      brief.bannedPhrases.length ? `${brief.bannedPhrases.length} banned phrases` : null,
      brief.keywords.length ? `${brief.keywords.length} brand keywords` : null,
      `${brief.platforms.length} platform target${brief.platforms.length === 1 ? "" : "s"}`,
    ].filter(Boolean);
    return {
      result: true,
      summary: `Loaded brand facts and applied ${checks.join(" · ") || "default guardrails"}.`,
    };
  });

  let draft = await record("generate", `Generate with ${engine.id}`, async () => {
    try {
      const out = await engine.generate(brief);
      usage = out.usage;
      return {
        result: out.content,
        summary: `${out.content.caption.length} characters, ${out.content.hashtags.length} hashtags drafted by ${engine.model}.`,
        meta: { provider: engine.id, model: engine.model, offline: engine.offline },
      };
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
      logger.warn("ai.generate_failed", { provider: engine.id, ...errorToLog(error) });
      if (engine.offline) throw error;
      // Degrade gracefully instead of failing the request.
      engine = offlineEngine();
      degraded = true;
      const out = await engine.generate(brief);
      return {
        result: out.content,
        summary: `Hosted provider failed (${failure.slice(0, 120)}). Fell back to the offline generator.`,
        meta: { provider: engine.id, fallback: true },
      };
    }
  });

  let compliance = await record("validate", "Compliance validation", async () => {
    const report = complianceFor(workspace, draft, brief.platforms);
    return {
      result: report,
      summary: `${report.blocking} blocking · ${report.warnings} warnings · score ${report.score}/100.`,
      meta: { findings: report.findings.map((f) => f.rule) },
    };
  });

  if (compliance.blocking > 0) {
    const repairable = !engine.offline;
    if (repairable) {
      try {
        const repaired = await record("repair", "AI self-repair", async () => {
          const out = await engine.repair(brief, draft, compliance.findings);
          const report = complianceFor(workspace, out.content, brief.platforms);
          usage = {
            promptTokens: usage.promptTokens + out.usage.promptTokens,
            outputTokens: usage.outputTokens + out.usage.outputTokens,
          };
          return {
            result: { content: out.content, compliance: report, usage: out.usage },
            summary: `Rewrote the draft; blocking issues reduced to ${report.blocking}.`,
          };
        });

        const chosen = pickBest([
          { content: draft, compliance, usage },
          repaired,
        ]);
        draft = chosen.content;
        compliance = chosen.compliance;
      } catch (error) {
        steps.push({
          id: "repair",
          label: "AI self-repair",
          status: "skipped",
          durationMs: 0,
          summary: `Repair attempt failed: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
    } else {
      steps.push({
        id: "repair",
        label: "AI self-repair",
        status: "skipped",
        durationMs: 0,
        summary: "Offline generator in use — deterministic cleanup applied instead.",
      });
    }

    if (compliance.blocking > 0) {
      draft = stripBlockingSpans(draft, compliance.findings);
      compliance = complianceFor(workspace, draft, brief.platforms);
      steps.push({
        id: "sanitize",
        label: "Blocking-span cleanup",
        status: "ok",
        durationMs: 0,
        summary: `Removed flagged spans. Remaining blocking issues: ${compliance.blocking}.`,
      });
    }
  } else {
    steps.push({
      id: "repair",
      label: "AI self-repair",
      status: "skipped",
      durationMs: 0,
      summary: "Draft passed compliance on the first pass.",
    });
  }

  const finalized = await record("finalize", "Normalise & score", async () => {
    const tags = normalizeHashtags(draft.hashtags);
    const content: GeneratedContent = {
      caption: draft.caption.trim(),
      hashtags: tags.tags,
      cta: draft.cta.trim().slice(0, 280),
      imageIdea: draft.imageIdea.trim().slice(0, 600),
      claims: draft.claims.slice(0, 20),
    };
    const report = complianceFor(workspace, content, brief.platforms);
    return {
      result: { content, report },
      summary: `Final score ${report.score}/100 — ${report.passed ? "ready for review" : "needs a human edit before approval"}.`,
    };
  });

  const latencyMs = Date.now() - started;
  let runId: string | null = null;

  try {
    const run = await prisma.aiRun.create({
      data: {
        workspaceId: workspace.id,
        postId: params.postId ?? null,
        purpose: "GENERATE",
        provider: engine.id,
        model: engine.model,
        status: degraded ? "DEGRADED" : "SUCCESS",
        prompt: {
          brief,
          guardrails: {
            bannedPhrases: workspace.bannedPhrases,
            keywords: workspace.brandKeywords,
            businessDescription: workspace.businessDescription,
          },
        } as unknown as Prisma.InputJsonValue,
        output: {
          content: finalized.content,
          compliance: finalized.report,
        } as unknown as Prisma.InputJsonValue,
        steps: steps as unknown as Prisma.InputJsonValue,
        findingsCount: finalized.report.blocking,
        promptTokens: usage.promptTokens,
        outputTokens: usage.outputTokens,
        latencyMs,
        degraded,
        error: failure ? failure.slice(0, 2000) : null,
      },
      select: { id: true },
    });
    runId = run.id;
  } catch (error) {
    logger.error("ai.persist_failed", errorToLog(error));
  }

  return {
    content: finalized.content,
    compliance: finalized.report,
    runId,
    provider: engine.id,
    model: engine.model,
    offline: engine.offline,
    degraded,
    steps: [
      ...steps,
      {
        id: "persist",
        label: "Persist run",
        status: runId ? "ok" : "failed",
        durationMs: 0,
        summary: runId ? `Saved AiRun ${runId}.` : "Run could not be persisted.",
      },
    ],
    usage,
    latencyMs,
    notice,
  };
}

/** Re-validates stored content against current brand rules. */
export function validatePostContent(
  workspace: Pick<Workspace, "businessDescription" | "brandKeywords" | "bannedPhrases">,
  post: {
    caption: string;
    hashtags: string[];
    cta: string | null;
    platforms: GenerationBrief["platforms"];
  },
): ComplianceReport {
  return validateContent({
    caption: post.caption,
    hashtags: post.hashtags,
    cta: post.cta,
    platforms: post.platforms,
    businessDescription: workspace.businessDescription,
    brandKeywords: workspace.brandKeywords,
    bannedPhrases: workspace.bannedPhrases,
  });
}
