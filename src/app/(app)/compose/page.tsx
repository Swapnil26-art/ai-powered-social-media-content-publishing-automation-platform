import { requireUser } from "@/lib/auth";
import { aiStatus } from "@/lib/ai";
import { ComposeView } from "./compose-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI composer" };

export default async function ComposePage() {
  const user = await requireUser();
  const ai = aiStatus();

  return (
    <ComposeView
      role={user.role}
      ai={{ provider: ai.activeProvider, model: ai.model, offline: ai.offline, notice: ai.notice }}
      workspace={{
        businessName: user.workspace.businessName,
        businessDescription: user.workspace.businessDescription,
        industry: user.workspace.industry,
        website: user.workspace.website,
        targetAudience: user.workspace.targetAudience,
        defaultTone: user.workspace.defaultTone,
        brandKeywords: user.workspace.brandKeywords,
        bannedPhrases: user.workspace.bannedPhrases,
      }}
    />
  );
}
