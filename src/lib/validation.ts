import { z } from "zod";

export const platformSchema = z.enum(["FACEBOOK", "INSTAGRAM"]);

const trimmed = (min: number, max: number, label: string) =>
  z
    .string({ message: `${label} is required` })
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be under ${max} characters`);

export const hashtagList = z
  .array(z.string().trim().min(1).max(60))
  .max(40, "Use at most 40 hashtags")
  .default([]);

export const contentFields = {
  caption: trimmed(1, 9_000, "Caption"),
  hashtags: hashtagList,
  cta: z.string().trim().max(300, "CTA must be under 300 characters").nullish(),
  imageIdea: z.string().trim().max(800).nullish(),
  mediaUrl: z
    .string()
    .trim()
    .max(1000)
    .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Media URL must be a public http(s) URL")
    .nullish(),
  platforms: z.array(platformSchema).min(1, "Select at least one platform").max(2),
};

export const generateSchema = z.object({
  topic: trimmed(8, 600, "Topic"),
  audience: trimmed(3, 300, "Audience"),
  tone: trimmed(2, 40, "Tone"),
  platforms: z.array(platformSchema).min(1, "Select at least one platform").max(2),
  keywords: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  offer: z.string().trim().max(400).optional(),
  businessName: trimmed(1, 120, "Business name").optional(),
  businessDescription: z.string().trim().min(20).max(2_000).optional(),
  industry: z.string().trim().max(120).optional(),
  website: z.string().trim().max(300).optional(),
  bannedPhrases: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  saveAsDraft: z.boolean().default(false),
  variation: z.number().int().min(0).max(30).optional(),
});

export const createPostSchema = z.object({
  title: trimmed(3, 140, "Title"),
  topic: trimmed(3, 600, "Topic"),
  audience: trimmed(2, 300, "Audience"),
  tone: trimmed(2, 40, "Tone"),
  ...contentFields,
  aiRunId: z.string().cuid().nullish(),
  aiProvider: z.string().max(40).nullish(),
  aiModel: z.string().max(80).nullish(),
  aiDegraded: z.boolean().default(false),
});

export const updatePostSchema = z
  .object({
    title: trimmed(3, 140, "Title").optional(),
    topic: trimmed(3, 600, "Topic").optional(),
    audience: trimmed(2, 300, "Audience").optional(),
    tone: trimmed(2, 40, "Tone").optional(),
    caption: contentFields.caption.optional(),
    hashtags: hashtagList.optional(),
    cta: contentFields.cta.optional(),
    imageIdea: contentFields.imageIdea.optional(),
    mediaUrl: contentFields.mediaUrl.optional(),
    platforms: contentFields.platforms.optional(),
    aiRunId: z.string().cuid().nullish(),
    aiProvider: z.string().max(40).nullish(),
    aiModel: z.string().max(80).nullish(),
    aiDegraded: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, "No changes supplied");

export const submitSchema = z.object({ note: z.string().trim().max(500).optional() }).default({});

export const approveSchema = z.object({
  comment: z.string().trim().max(500).optional(),
});

export const rejectSchema = z.object({
  reason: trimmed(5, 500, "Rejection reason"),
});

const futureDate = z.coerce.date().refine((d) => d.getTime() > Date.now() - 60_000, {
  message: "Scheduled time must be in the future",
});
const boundedDate = futureDate.refine(
  (d) => d.getTime() < Date.now() + 365 * 86_400_000,
  { message: "Scheduled time must be within the next 12 months" },
);

export const publishSchema = z.object({
  scheduledAt: boundedDate.optional(),
  simulateFailures: z.number().int().min(0).max(5).default(0),
});

export const workspaceSchema = z.object({
  businessName: trimmed(1, 120, "Business name"),
  businessDescription: trimmed(20, 2_000, "Business description"),
  industry: z.string().trim().max(120).nullish(),
  website: z.string().trim().max(300).nullish(),
  targetAudience: z.string().trim().max(300).nullish(),
  defaultTone: z.string().trim().max(40),
  brandKeywords: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  bannedPhrases: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  timezone: z.string().trim().max(60).default("UTC"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(200).regex(/^\S+@\S+\.\S+$/, "Enter a valid email"),
  password: z.string().min(1, "Password is required").max(200),
});

export const listPostsQuerySchema = z.object({
  status: z.string().optional(),
  platform: platformSchema.optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  sort: z.enum(["newest", "oldest", "scheduled"]).default("newest"),
});

export const listJobsQuerySchema = z.object({
  status: z.string().optional(),
  platform: platformSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const validateContentSchema = z.object({
  caption: z.string().max(9_000),
  hashtags: hashtagList,
  cta: z.string().trim().max(300).nullish(),
  platforms: z.array(platformSchema).min(1),
});

export type GenerateInput = z.infer<typeof generateSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
