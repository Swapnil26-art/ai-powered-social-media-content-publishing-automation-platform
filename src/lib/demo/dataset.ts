import type { Platform, PrismaClient, Role } from "@prisma/client";
import { validateContent } from "../ai/compliance";

type Db = PrismaClient;

const HOUR = 3_600_000;
const DAY = 86_400_000;

type Draft = {
  title: string;
  topic: string;
  audience: string;
  tone: string;
  caption: string;
  cta: string;
  hashtags: string[];
  imageIdea: string;
  platforms: Platform[];
  status:
    | "DRAFT"
    | "PENDING_APPROVAL"
    | "APPROVED"
    | "REJECTED"
    | "SCHEDULED"
    | "QUEUED"
    | "PUBLISHED"
    | "FAILED";
  ageDays: number;
  scheduleInHours?: number;
  simulateFailures?: number;
  rejectedReason?: string;
  failedPlatform?: Platform;
};

const DRAFTS: Draft[] = [
  {
    title: "Why a rebrand is rarely about the logo",
    topic: "Explaining that a rebrand is a strategy project, not a logo swap",
    audience: "founders and marketing leads at small DTC brands",
    tone: "friendly",
    caption:
      "Your logo is not your brand.\n\nYour brand is what people say about you when the deck is closed and the website is shut.\n\nWe start every identity project with three questions:\n\n• Who are we actually for?\n• What do we want to be known for?\n• What should people feel in the first five seconds?\n\nThe logo comes later — and it usually lands faster because the thinking already did the work.\n\nSave this for your next refresh.",
    cta: "Save this post for your next brand refresh.",
    hashtags: ["BrandStrategy", "BrandIdentity", "DesignStudio", "CreativeProcess"],
    imageIdea:
      "Sketchbook spread with word maps and a bold black wordmark, photographed on a warm concrete desk.",
    platforms: ["FACEBOOK", "INSTAGRAM"],
    status: "PUBLISHED",
    ageDays: 3,
  },
  {
    title: "Packaging that survives the shelf",
    topic: "Packaging design decisions that hold up in real retail environments",
    audience: "consumer brand owners preparing for retail",
    tone: "professional",
    caption:
      "A beautiful pack that disappears under supermarket lighting is a failed pack.\n\nBefore we finalise any label, we test it in the three places it will actually live:\n\n• two metres away on a crowded shelf\n• in a phone photo for social\n• in a hand, at arm's length\n\nIf the hierarchy still reads in all three, the design works. If it only works in the studio, it doesn't.\n\nWhat's the last pack you bought purely because it was easy to read?",
    cta: "Tell us the last pack that made you stop and look.",
    hashtags: ["PackagingDesign", "BrandDesign", "RetailDesign", "DesignProcess"],
    imageIdea:
      "Three packaging mockups photographed at shelf distance with soft directional light and a blurred aisle behind.",
    platforms: ["INSTAGRAM"],
    status: "PUBLISHED",
    ageDays: 5,
  },
  {
    title: "We rebuilt our own site in nine days",
    topic: "A behind-the-scenes story about rebuilding the studio website quickly",
    audience: "in-house marketing teams",
    tone: "bold",
    caption:
      "We rebuilt our studio site in nine days. Here's the unglamorous version.\n\nDay 1: we deleted two thirds of the old pages. Nobody missed them.\nDay 2–4: one designer, one developer, no committee.\nDay 5: we shipped it to real visitors and watched five people use it.\nDay 6–9: we fixed only what confused them.\n\nThe lesson wasn't speed. It was subtraction — most sites don't need more sections, they need fewer decisions.\n\nWe wrote up the full process on the journal.",
    cta: "Read the full nine-day breakdown on our journal.",
    hashtags: ["WebDesign", "DesignProcess", "StudioLife", "BuildInPublic"],
    imageIdea:
      "Split screen of a messy wireframe wall and the final site on a laptop, studio desk context.",
    platforms: ["FACEBOOK", "INSTAGRAM"],
    status: "PUBLISHED",
    ageDays: 8,
  },
  {
    title: "Three questions before any identity project",
    topic: "The intake questions a design studio asks before starting brand work",
    audience: "startup founders",
    tone: "authoritative",
    caption:
      "The quality of an identity project is decided before the first sketch.\n\nThree questions we ask every client:\n\n1. What decision should this brand make easier for your customer?\n2. Which three words should never describe you again?\n3. Who inside the business will defend this system in a year?\n\nIf those answers are vague, the work will be too — and no amount of typography fixes it.\n\nBookmark this for your next kickoff.",
    cta: "Bookmark this for your next brand kickoff.",
    hashtags: ["BrandStrategy", "DesignLeadership", "CreativeBrief", "StartupBranding"],
    imageIdea:
      "Minimal whiteboard with three handwritten questions, warm studio lighting.",
    platforms: ["FACEBOOK"],
    status: "PUBLISHED",
    ageDays: 11,
  },
  {
    title: "Colour systems that scale",
    topic: "Building a colour system that works across product, print and social",
    audience: "designers and brand managers",
    tone: "professional",
    caption:
      "One hero colour is not a colour system.\n\nA system needs roles, not just swatches:\n\n• an anchor for recognition\n• a neutral range for long-form reading\n• an accent for interaction and emphasis\n• a signal colour reserved for states and alerts\n\nWhen every element knows its job, new pages almost design themselves — and nothing drifts off-brand six months later.\n\nWe share our full token structure in the journal.",
    cta: "Read the colour token breakdown on our journal.",
    hashtags: ["DesignSystems", "ColorTheory", "BrandGuidelines", "WebDesign"],
    imageIdea:
      "Colour chips arranged in a grid with Pantone-style labels and a laptop showing tokens.",
    platforms: ["INSTAGRAM"],
    status: "PUBLISHED",
    ageDays: 13,
  },
  {
    title: "Case study: Lumen Coffee's new shelf presence",
    topic: "Launching a new identity and packaging system for a specialty coffee brand",
    audience: "consumer brand founders",
    tone: "friendly",
    caption:
      "New work: Lumen Coffee.\n\nA specialty roaster with brilliant beans and packaging that whispered on a shelf built for shouting.\n\nWe kept the warmth, rebuilt the hierarchy, and gave each roast its own colour signal. The result is a system the team can extend to new origins without a designer in the room.\n\nSix weeks from kickoff to first print run — a proper studio sprint.\n\nSwipe through for the before and after.",
    cta: "Swipe through the before and after, then tell us what you think.",
    hashtags: ["PackagingDesign", "BrandIdentity", "CoffeeBrand", "CaseStudy"],
    imageIdea:
      "Before-and-after packaging lineup on a coffee bar, warm morning light, shallow depth of field.",
    platforms: ["FACEBOOK", "INSTAGRAM"],
    status: "SCHEDULED",
    ageDays: 1,
    scheduleInHours: 26,
  },
  {
    title: "How to brief a designer without wasting a week",
    topic: "A practical guide to writing a design brief that gets better work",
    audience: "marketing managers",
    tone: "witty",
    caption:
      "'Make it pop' is not a brief. It's a wish.\n\nA brief that actually works fits on one page:\n\n• the problem, in plain language\n• who it's for and what they currently believe\n• what success looks like in numbers or behaviour\n• what is fixed and what is genuinely open\n• who signs off, and by when\n\nEverything else is a moodboard.\n\nWe've turned ours into a free template — comment 'brief' and we'll send it over.",
    cta: "Comment 'brief' and we'll send you the one-page template.",
    hashtags: ["CreativeBrief", "DesignProcess", "MarketingTips", "StudioWorkflow"],
    imageIdea:
      "One-page brief template on a clipboard next to a coffee cup and pencil.",
    platforms: ["INSTAGRAM"],
    status: "SCHEDULED",
    ageDays: 1,
    scheduleInHours: 74,
  },
  {
    title: "Behind the scenes: our 2026 type specimen",
    topic: "A peek into the studio's typography exploration for the coming year",
    audience: "designers and type lovers",
    tone: "luxury",
    caption:
      "A type specimen is a mood you can hold.\n\nWe spent the quiet week between projects pulling together ours: six weights, three scripts, and far too many opinions about the letter 'g'.\n\nThe final book is 48 pages, printed on an uncoated stock that takes ink like a good notebook. It exists mostly because we wanted it to — and because the best typography decisions are made by looking, not scrolling.\n\nA few spreads are on the journal.",
    cta: "See the spreads on our journal.",
    hashtags: ["Typography", "TypeSpecimen", "PrintDesign", "StudioLife"],
    imageIdea:
      "Open type specimen book on a linen surface, raking light, one large lowercase 'g'.",
    platforms: ["INSTAGRAM"],
    status: "PENDING_APPROVAL",
    ageDays: 0,
  },
  {
    title: "Should your startup DIY its brand?",
    topic: "Honest guidance on when a startup should design in-house versus hire a studio",
    audience: "pre-seed and seed-stage founders",
    tone: "authoritative",
    caption:
      "You can absolutely DIY your first brand. For some teams, it's the right call.\n\nDIY works when you're pre-revenue, still changing the product every month, and need speed above all.\n\nA studio makes more sense when you're hiring, raising, or entering a crowded category — somewhere a confused identity costs real money.\n\nHere's the decision rule we give founders: if you can't explain your positioning in two sentences, don't buy a logo yet. Fix the sentences first.\n\nBoth paths are valid. Guessing is not.",
    cta: "Book a 20-minute positioning call if you're stuck on those two sentences.",
    hashtags: ["StartupBranding", "BrandStrategy", "Founders", "DesignStudio"],
    imageIdea:
      "Two-column comparison layout sketched on a whiteboard, warm studio background.",
    platforms: ["FACEBOOK"],
    status: "PENDING_APPROVAL",
    ageDays: 0,
  },
  {
    title: "Five signs your website needs a refresh",
    topic: "Practical signals that a marketing site is costing conversions",
    audience: "small business owners",
    tone: "friendly",
    caption:
      "Your site doesn't need a full rebuild because you're bored of it. It needs one when these show up:\n\n• visitors can't tell what you do in five seconds\n• the mobile layout hides your main action\n• every new page needs a developer\n• your team writes 'we need a designer' in every sprint\n• analytics show people leaving before the first scroll\n\nTwo of those? Start with a targeted fix. Four or five? It's time for a proper system.\n\nWe run free 15-minute site reviews every Friday.",
    cta: "Claim a free 15-minute site review this Friday.",
    hashtags: ["WebDesign", "ConversionTips", "SmallBusiness", "UX"],
    imageIdea:
      "Laptop and phone showing the same page side by side on a bright desk.",
    platforms: ["FACEBOOK", "INSTAGRAM"],
    status: "DRAFT",
    ageDays: 0,
  },
  {
    title: "Meet the studio: Priya, design lead",
    topic: "Introducing a team member and how she approaches identity work",
    audience: "clients and design followers",
    tone: "playful",
    caption:
      "Meet Priya, our design lead and the person most likely to notice a 1px misalignment from across the room. 🎯\n\nShe joined from a packaging agency three years ago and has since led identity work for coffee, skincare and one very opinionated bicycle brand.\n\nHer rule for any new project: 'If the idea only works in the presentation, it isn't finished.'\n\nAsk her anything in the comments — she's faster at replying than the rest of us.",
    cta: "Ask Priya a question in the comments.",
    hashtags: ["MeetTheTeam", "DesignStudio", "StudioLife", "DesignLeadership"],
    imageIdea:
      "Portrait of a designer at her desk with printed work pinned behind her, natural light.",
    platforms: ["INSTAGRAM"],
    status: "DRAFT",
    ageDays: 0,
  },
  {
    title: "Why we're the best studio in Berlin",
    topic: "A deliberately non-compliant example post used to demo claim validation",
    audience: "everyone",
    tone: "bold",
    caption:
      "We are the best studio in Berlin, guaranteed.\n\n100% risk-free branding that always works, with 250% more engagement for every client. Our process never fails — and unlike every other agency, we actually care.\n\nBook now before our unbeatable rates disappear.",
    cta: "Book now.",
    hashtags: ["BestStudio", "Guaranteed", "BerlinDesign"],
    imageIdea: "Bold typographic statement card (example only).",
    platforms: ["FACEBOOK"],
    status: "REJECTED",
    ageDays: 2,
    rejectedReason:
      "Absolute guarantees, unverifiable statistics and a competitor comparison. Rewrite with substantiated, specific claims before resubmitting.",
  },
  {
    title: "Last-minute festive campaign slots",
    topic: "Announcing limited production slots for holiday campaigns",
    audience: "e-commerce marketing teams",
    tone: "bold",
    caption:
      "Two festive production slots left.\n\nIf your holiday campaign still lives in a doc, this is the week to lock it. We can take two more projects with assets delivered before the first week of December.\n\nWhat we need from you: the product shots, the offer, and one decision-maker. We'll handle the rest.\n\nSlots go to the first two briefs that land.",
    cta: "Send a brief today to claim one of the two slots.",
    hashtags: ["HolidayCampaign", "ContentDesign", "Ecommerce", "CreativeStudio"],
    imageIdea:
      "Festive campaign flat-lay with product shots, bold type overlay and warm lighting.",
    platforms: ["FACEBOOK", "INSTAGRAM"],
    status: "FAILED",
    ageDays: 4,
    failedPlatform: "INSTAGRAM",
  },
];

const AI_STEPS = [
  {
    id: "guardrails",
    label: "Brand guardrails",
    status: "ok",
    durationMs: 4,
    summary: "Loaded brand facts and applied 2 banned phrases · 4 brand keywords · 2 platform targets.",
  },
  {
    id: "generate",
    label: "Generate with gemini",
    status: "ok",
    durationMs: 1840,
    summary: "412 characters, 4 hashtags drafted by gemini-2.5-flash.",
    meta: { provider: "gemini", model: "gemini-2.5-flash", offline: false },
  },
  {
    id: "validate",
    label: "Compliance validation",
    status: "ok",
    durationMs: 2,
    summary: "0 blocking · 1 warnings · score 94/100.",
  },
  {
    id: "repair",
    label: "AI self-repair",
    status: "skipped",
    durationMs: 0,
    summary: "Draft passed compliance on the first pass.",
  },
  {
    id: "finalize",
    label: "Normalise & score",
    status: "ok",
    durationMs: 1,
    summary: "Final score 94/100 — ready for review.",
  },
];

export async function clearDemoContent(db: Db, workspaceId: string) {
  await db.publishJob.deleteMany({ where: { post: { workspaceId } } });
  await db.publish.deleteMany({ where: { post: { workspaceId } } });
  await db.approval.deleteMany({ where: { post: { workspaceId } } });
  await db.aiRun.deleteMany({ where: { workspaceId } });
  await db.auditLog.deleteMany({ where: { workspaceId } });
  await db.providerDelivery.deleteMany({ where: { workspaceId } });
  await db.post.deleteMany({ where: { workspaceId } });
}

function hashtags(values: string[]) {
  return values.map((h) => h.replace(/^#/, ""));
}

export async function seedDemoContent(
  db: Db,
  workspace: {
    id: string;
    businessDescription: string;
    brandKeywords: string[];
    bannedPhrases: string[];
  },
  users: Array<{ id: string; role: Role; name: string }>,
) {
  await clearDemoContent(db, workspace.id);

  const admin = users.find((u) => u.role === "ADMIN") ?? users[0];
  if (!admin) throw new Error("seed: at least one user is required");

  const now = Date.now();

  for (const draft of DRAFTS) {
    const createdAt = new Date(now - draft.ageDays * DAY - 2 * HOUR);
    const platforms = draft.platforms;
    const tags = hashtags(draft.hashtags);
    const report = validateContent({
      caption: draft.caption,
      hashtags: tags,
      cta: draft.cta,
      platforms,
      businessDescription: workspace.businessDescription,
      brandKeywords: workspace.brandKeywords,
      bannedPhrases: workspace.bannedPhrases,
    });

    const isPublished = draft.status === "PUBLISHED" || draft.status === "FAILED";
    const scheduledAt =
      draft.status === "SCHEDULED" && draft.scheduleInHours
        ? new Date(now + draft.scheduleInHours * HOUR)
        : null;

    const post = await db.post.create({
      data: {
        workspaceId: workspace.id,
        authorId: admin.id,
        title: draft.title,
        topic: draft.topic,
        audience: draft.audience,
        tone: draft.tone,
        caption: draft.caption,
        hashtags: tags,
        cta: draft.cta,
        imageIdea: draft.imageIdea,
        platforms,
        status: draft.status === "FAILED" ? "FAILED" : draft.status,
        scheduledAt,
        approvedAt:
          ["APPROVED", "SCHEDULED", "QUEUED", "PUBLISHED", "FAILED"].includes(draft.status)
            ? new Date(createdAt.getTime() + 4 * HOUR)
            : null,
        approvedById:
          ["APPROVED", "SCHEDULED", "QUEUED", "PUBLISHED", "FAILED"].includes(draft.status)
            ? users.find((u) => u.role === "MANAGER")?.id ?? admin.id
            : null,
        rejectedReason: draft.rejectedReason ?? null,
        publishedAt:
          draft.status === "PUBLISHED" ? new Date(createdAt.getTime() + 26 * HOUR) : null,
        compliance: report as unknown as never,
        complianceScore: report.score,
        blockingIssues: report.blocking,
        aiProvider: "gemini",
        aiModel: "gemini-2.5-flash",
        aiDegraded: false,
        createdAt,
        updatedAt: createdAt,
        version: 1,
      },
    });

    // A couple of representative AI runs.
    if (["PUBLISHED", "SCHEDULED", "PENDING_APPROVAL"].includes(draft.status)) {
      await db.aiRun.create({
        data: {
          workspaceId: workspace.id,
          postId: post.id,
          purpose: "GENERATE",
          provider: "gemini",
          model: "gemini-2.5-flash",
          status: "SUCCESS",
          prompt: { brief: { topic: draft.topic, audience: draft.audience, tone: draft.tone } } as never,
          output: { caption: draft.caption, hashtags: tags, cta: draft.cta } as never,
          steps: AI_STEPS as never,
          findingsCount: report.blocking,
          promptTokens: 640 + Math.floor(Math.random() * 300),
          outputTokens: 280 + Math.floor(Math.random() * 200),
          latencyMs: 1600 + Math.floor(Math.random() * 1200),
          degraded: false,
          createdAt: new Date(createdAt.getTime() - 20 * 60_000),
        },
      });
    }

    // Approval trail.
    if (["PENDING_APPROVAL", "APPROVED", "SCHEDULED", "PUBLISHED", "FAILED", "REJECTED"].includes(draft.status)) {
      await db.approval.create({
        data: {
          postId: post.id,
          actorId: admin.id,
          action: "SUBMITTED",
          fromStatus: "DRAFT",
          toStatus: "PENDING_APPROVAL",
          comment: "Ready for review.",
          snapshot: { version: 1, caption: draft.caption, complianceScore: report.score },
          createdAt: new Date(createdAt.getTime() + 2 * HOUR),
        },
      });
    }
    if (["APPROVED", "SCHEDULED", "PUBLISHED", "FAILED"].includes(draft.status)) {
      await db.approval.create({
        data: {
          postId: post.id,
          actorId: users.find((u) => u.role === "MANAGER")?.id ?? admin.id,
          action: "APPROVED",
          fromStatus: "PENDING_APPROVAL",
          toStatus: "APPROVED",
          comment: "Tone is on-brand, claims are clean. Ship it.",
          snapshot: { version: 1, caption: draft.caption, complianceScore: report.score },
          createdAt: new Date(createdAt.getTime() + 4 * HOUR),
        },
      });
    }
    if (draft.status === "REJECTED") {
      await db.approval.create({
        data: {
          postId: post.id,
          actorId: users.find((u) => u.role === "MANAGER")?.id ?? admin.id,
          action: "REJECTED",
          fromStatus: "PENDING_APPROVAL",
          toStatus: "REJECTED",
          comment: draft.rejectedReason,
          snapshot: { version: 1, complianceScore: report.score },
          createdAt: new Date(createdAt.getTime() + 3 * HOUR),
        },
      });
    }

    // Platform jobs + deliveries.
    if (isPublished || draft.status === "SCHEDULED") {
      for (const platform of platforms) {
        const key = `cadence:${post.id}:${platform}:v1`;
        const isFailedJob = draft.status === "FAILED" && draft.failedPlatform === platform;
        const isScheduledJob = draft.status === "SCHEDULED";
        const attempts = isFailedJob ? 3 : isScheduledJob ? 0 : 1;
        const runAt =
          isScheduledJob && scheduledAt
            ? scheduledAt
            : new Date(createdAt.getTime() + 26 * HOUR);

        const job = await db.publishJob.create({
          data: {
            postId: post.id,
            platform,
            status: isFailedJob ? "FAILED" : isScheduledJob ? "SCHEDULED" : "PUBLISHED",
            runAt,
            attempts,
            maxAttempts: 4,
            postVersion: 1,
            idempotencyKey: key,
            simulateFailures: isFailedJob ? 3 : 0,
            lastError: isFailedJob
              ? "Instagram API returned 429 (rate limit) after 3 attempts. The retry budget was exhausted."
              : null,
            lastErrorCode: isFailedJob ? "provider_rate_limited" : null,
            externalId:
              isFailedJob || isScheduledJob
                ? null
                : `${platform === "FACEBOOK" ? "fb" : "ig"}_${post.id.slice(-10)}`,
            permalink:
              isFailedJob || isScheduledJob
                ? null
                : platform === "FACEBOOK"
                  ? `https://m.facebook.com/mock/posts/${post.id.slice(-10)}`
                  : `https://www.instagram.com/mock/p/${post.id.slice(-10)}`,
            publishedAt: isFailedJob || isScheduledJob ? null : runAt,
            finishedAt: isFailedJob
              ? new Date(runAt.getTime() + 4 * 60_000)
              : isScheduledJob
                ? null
                : runAt,
            startedAt: isFailedJob ? runAt : isScheduledJob ? null : runAt,
            createdAt: new Date(createdAt.getTime() + 25 * HOUR),
          },
        });

        if (isFailedJob) {
          for (let attempt = 1; attempt <= 3; attempt += 1) {
            await db.jobAttempt.create({
              data: {
                jobId: job.id,
                attemptNumber: attempt,
                status: "FAILED",
                errorCode: "provider_rate_limited",
                errorMessage:
                  "Instagram API returned 429 (rate limit). The delivery will be retried with exponential backoff.",
                retryable: true,
                durationMs: 420 + attempt * 120,
                response: { status: 429, simulated: true },
                createdAt: new Date(runAt.getTime() + attempt * 15_000),
              },
            });
          }
        } else if (!isScheduledJob) {
          await db.jobAttempt.create({
            data: {
              jobId: job.id,
              attemptNumber: 1,
              status: "SUCCESS",
              durationMs: 380,
              response: { externalPostId: job.externalId, provider: "mock" },
              createdAt: runAt,
            },
          });
        }

        if (job.status === "PUBLISHED") {
          await db.publish.create({
            data: {
              postId: post.id,
              jobId: job.id,
              platform,
              externalPostId: job.externalId!,
              permalink: job.permalink,
              idempotencyKey: key,
              provider: "mock",
              publishedAt: runAt,
              createdAt: runAt,
            },
          });
        }
      }
    }

    await db.auditLog.create({
      data: {
        workspaceId: workspace.id,
        actorId: admin.id,
        action: "post.created",
        entityType: "post",
        entityId: post.id,
        metadata: { status: draft.status, complianceScore: report.score },
        createdAt,
      },
    });
  }
}
