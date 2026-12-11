import type { AiEngine, GenerationBrief, ProviderContentResult, Usage, GeneratedContent } from "../types";
import type { Finding } from "../compliance";
import { buildRepairPrompt, buildSystemPrompt, buildUserPrompt } from "../prompts";
import { parseGeneratedContent } from "./shared";

export abstract class ChatJsonEngine implements AiEngine {
  abstract readonly id: AiEngine["id"];
  abstract readonly model: string;
  readonly offline = false;

  protected abstract complete(system: string, user: string): Promise<{ text: string; usage: Usage }>;

  async generate(brief: GenerationBrief): Promise<ProviderContentResult> {
    const { text, usage } = await this.complete(buildSystemPrompt(brief), buildUserPrompt(brief));
    return { content: parseGeneratedContent(text), usage, raw: text };
  }

  async repair(
    brief: GenerationBrief,
    draft: GeneratedContent,
    findings: Finding[],
  ): Promise<ProviderContentResult> {
    const prompt = buildRepairPrompt(brief, draft, findings);
    const { text, usage } = await this.complete(prompt.system, prompt.user);
    return { content: parseGeneratedContent(text), usage, raw: text };
  }
}
