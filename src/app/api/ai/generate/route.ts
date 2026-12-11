import { NextRequest } from "next/server";
import { json, parseBody, withApi } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { generateSchema } from "@/lib/validation";
import { assertAiQuota, generateContent } from "@/lib/ai/graph";
import { ApiError } from "@/lib/errors";
import { rateLimit } from "@/lib/rate-limit";
import { createPost } from "@/lib/posts/service";
import type { GenerationBrief } from "@/lib/ai/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

function titleFrom(topic: string) {
  const clean = topic.trim().replace(/\s+/g, " ");
  const sentence = clean.charAt(0).toUpperCase() + clean.slice(1);
  return sentence.length > 120 ? `${sentence.slice(0, 117)}…` : sentence;
}

export async function POST(req: NextRequest) {
  return withApi(async (request) => {
    const user = await requireRole("ADMIN", "MANAGER");
    const limit = rateLimit(`ai:generate:${user.id}`, 12, 60_000);
    if (!limit.ok) {
      throw new ApiError("RATE_LIMITED", "You are generating too quickly. Wait a few seconds.", {
        retryAfterSeconds: limit.retryAfterSeconds,
      });
    }
    await assertAiQuota(user.workspaceId);

    const body = await parseBody(request, generateSchema);
    const workspace = user.workspace;

    const brief: GenerationBrief = {
      businessName: body.businessName?.trim() || workspace.businessName,
      businessDescription: body.businessDescription?.trim() || workspace.businessDescription,
      industry: body.industry ?? workspace.industry,
      website: body.website ?? workspace.website,
      topic: body.topic,
      audience: body.audience,
      tone: body.tone,
      platforms: body.platforms,
      keywords: body.keywords.length ? body.keywords : workspace.brandKeywords,
      bannedPhrases: [
        ...new Set([...(workspace.bannedPhrases ?? []), ...(body.bannedPhrases ?? [])]),
      ],
      offer: body.offer ?? null,
      variation: body.variation ?? Math.floor(Math.random() * 5),
    };

    let result;
    try {
      result = await generateContent({ workspace, brief });
    } catch (error) {
      throw new ApiError(
        "AI_UNAVAILABLE",
        error instanceof Error
          ? `Content generation failed: ${error.message}`
          : "Content generation failed.",
      );
    }

    let post = null;
    if (body.saveAsDraft) {
      const created = await createPost(user, {
        title: titleFrom(body.topic),
        topic: body.topic,
        audience: body.audience,
        tone: body.tone,
        caption: result.content.caption,
        hashtags: result.content.hashtags,
        cta: result.content.cta || null,
        imageIdea: result.content.imageIdea || null,
        mediaUrl: null,
        platforms: body.platforms,
        aiRunId: result.runId,
        aiProvider: result.provider,
        aiModel: result.model,
        aiDegraded: result.offline || result.degraded,
      });
      post = created.post;
    }

    return json(
      {
        content: result.content,
        compliance: result.compliance,
        aiRunId: result.runId,
        provider: result.provider,
        model: result.model,
        offline: result.offline,
        degraded: result.degraded,
        steps: result.steps,
        usage: result.usage,
        latencyMs: result.latencyMs,
        notice: result.notice,
        brief,
        post,
      },
      { status: post ? 201 : 200 },
    );
  })(req);
}
