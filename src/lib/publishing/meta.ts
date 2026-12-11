import { env } from "../env";
import { logger } from "../logger";
import { composeBody, PublishError, type PublishSuccess, type PublishTarget, type SocialPublisher } from "./types";

const RETRYABLE_CODES = new Set([1, 2, 4, 17, 32, 341, 613]);
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

type GraphError = {
  error?: { message?: string; type?: string; code?: number; error_subcode?: number; fbtrace_id?: string };
  id?: string;
};

/**
 * Optional real Meta Graph API publisher.
 *
 * Facebook: text + optional link post on a Page.
 * Instagram: image post (Graph requires a public image URL).
 *
 * Enabled with PUBLISH_PROVIDER=meta. This adapter is not exercised by the
 * automated tests (no credentials in CI) and is documented as optional.
 */
export class MetaPublisher implements SocialPublisher {
  readonly id = "meta";
  private readonly version = env.META_GRAPH_VERSION;

  async publish(target: PublishTarget): Promise<PublishSuccess> {
    if (target.platform === "FACEBOOK") return this.publishFacebook(target);
    return this.publishInstagram(target);
  }

  private async call<T extends GraphError>(url: string, body: FormData | URLSearchParams): Promise<T> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        body,
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      throw new PublishError("meta_network_error", `Meta request failed: ${String(error)}`, {
        retryable: true,
      });
    }

    const text = await response.text();
    let parsed: T;
    try {
      parsed = JSON.parse(text) as T;
    } catch {
      throw new PublishError("meta_invalid_response", `Meta returned invalid JSON (${response.status}).`, {
        retryable: RETRYABLE_STATUS.has(response.status),
      });
    }

    if (!response.ok || parsed.error) {
      const code = parsed.error?.code ?? 0;
      const retryable = RETRYABLE_STATUS.has(response.status) || RETRYABLE_CODES.has(code);
      throw new PublishError(
        `meta_${code || response.status}`,
        parsed.error?.message ?? `Meta API error (HTTP ${response.status}).`,
        { retryable, response: parsed as Record<string, unknown> },
      );
    }
    return parsed;
  }

  private async publishFacebook(target: PublishTarget): Promise<PublishSuccess> {
    if (!env.FACEBOOK_PAGE_ID || !env.FACEBOOK_PAGE_ACCESS_TOKEN) {
      throw new PublishError("meta_not_configured", "Facebook Page credentials are missing.", {
        retryable: false,
      });
    }
    const body = new URLSearchParams({
      message: composeBody(target.post),
      access_token: env.FACEBOOK_PAGE_ACCESS_TOKEN,
    });
    const data = await this.call<GraphError & { id: string }>(
      `https://graph.facebook.com/${this.version}/${env.FACEBOOK_PAGE_ID}/feed`,
      body,
    );
    logger.info("publish.meta.facebook", { externalId: data.id });
    return {
      externalPostId: data.id,
      permalink: `https://www.facebook.com/${data.id}`,
      provider: this.id,
      response: data as Record<string, unknown>,
    };
  }

  private async publishInstagram(target: PublishTarget): Promise<PublishSuccess> {
    if (!env.INSTAGRAM_BUSINESS_ACCOUNT_ID || !env.FACEBOOK_PAGE_ACCESS_TOKEN) {
      throw new PublishError("meta_not_configured", "Instagram credentials are missing.", {
        retryable: false,
      });
    }
    if (!target.post.mediaUrl) {
      throw new PublishError(
        "instagram_media_required",
        "Instagram requires a public image URL. Add a media URL to this post.",
        { retryable: false },
      );
    }

    const container = await this.call<GraphError & { id: string }>(
      `https://graph.facebook.com/${this.version}/${env.INSTAGRAM_BUSINESS_ACCOUNT_ID}/media`,
      new URLSearchParams({
        image_url: target.post.mediaUrl,
        caption: composeBody(target.post),
        access_token: env.FACEBOOK_PAGE_ACCESS_TOKEN,
      }),
    );

    const published = await this.call<GraphError & { id: string }>(
      `https://graph.facebook.com/${this.version}/${env.INSTAGRAM_BUSINESS_ACCOUNT_ID}/media_publish`,
      new URLSearchParams({
        creation_id: container.id,
        access_token: env.FACEBOOK_PAGE_ACCESS_TOKEN,
      }),
    );

    logger.info("publish.meta.instagram", { externalId: published.id });
    return {
      externalPostId: published.id,
      permalink: `https://www.instagram.com/p/${published.id}`,
      provider: this.id,
      response: published as Record<string, unknown>,
    };
  }
}
