import { NextRequest } from "next/server";
import { json, parseBody, withApi } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { validateContentSchema } from "@/lib/validation";
import { validateContent } from "@/lib/ai/compliance";
import { normalizeHashtags } from "@/lib/ai/compliance";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  return withApi(async (request) => {
    const user = await requireUser();
    const body = await parseBody(request, validateContentSchema);
    const tags = normalizeHashtags(body.hashtags).tags;

    const report = validateContent({
      caption: body.caption,
      hashtags: tags,
      cta: body.cta,
      platforms: body.platforms,
      businessDescription: user.workspace.businessDescription,
      brandKeywords: user.workspace.brandKeywords,
      bannedPhrases: user.workspace.bannedPhrases,
    });

    return json({ compliance: report, normalizedHashtags: tags });
  })(req);
}
