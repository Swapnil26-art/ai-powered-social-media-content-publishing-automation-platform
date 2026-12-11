import type { Platform, PostStatus } from "@prisma/client";

export const TONES = [
  { value: "professional", label: "Professional", hint: "Clear, credible, corporate-safe" },
  { value: "friendly", label: "Friendly", hint: "Warm and conversational" },
  { value: "bold", label: "Bold", hint: "Punchy, opinionated, high energy" },
  { value: "witty", label: "Witty", hint: "Playful with a clever twist" },
  { value: "luxury", label: "Luxury", hint: "Refined, premium, understated" },
  { value: "eco", label: "Eco-conscious", hint: "Purpose-led and sustainable" },
  { value: "playful", label: "Playful", hint: "Fun, emoji-friendly, casual" },
  { value: "authoritative", label: "Authoritative", hint: "Expert, data-led, direct" },
] as const;

export type ToneValue = (typeof TONES)[number]["value"];

export const PLATFORMS: Record<
  Platform,
  { label: string; captionMax: number; hashtagsMax: number; recommendedHashtags: number; color: string }
> = {
  FACEBOOK: {
    label: "Facebook",
    captionMax: 63_206,
    hashtagsMax: 30,
    recommendedHashtags: 3,
    color: "#1877F2",
  },
  INSTAGRAM: {
    label: "Instagram",
    captionMax: 2_200,
    hashtagsMax: 30,
    recommendedHashtags: 8,
    color: "#E1306C",
  },
};

export const POST_STATUSES: PostStatus[] = [
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "SCHEDULED",
  "QUEUED",
  "PROCESSING",
  "PUBLISHED",
  "FAILED",
  "REJECTED",
  "CANCELLED",
];

export const STATUS_META: Record<
  PostStatus,
  { label: string; tone: "neutral" | "info" | "warning" | "success" | "danger" | "active" }
> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  PENDING_APPROVAL: { label: "Pending approval", tone: "warning" },
  APPROVED: { label: "Approved", tone: "info" },
  SCHEDULED: { label: "Scheduled", tone: "info" },
  QUEUED: { label: "Queued", tone: "info" },
  PROCESSING: { label: "Processing", tone: "active" },
  PUBLISHED: { label: "Published", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
  REJECTED: { label: "Rejected", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

export const JOB_STATUS_META: Record<
  string,
  { label: string; tone: "neutral" | "info" | "warning" | "success" | "danger" | "active" }
> = {
  SCHEDULED: { label: "Scheduled", tone: "info" },
  QUEUED: { label: "Queued", tone: "info" },
  PROCESSING: { label: "Processing", tone: "active" },
  PUBLISHED: { label: "Published", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

/** Statuses where the content can still be edited by the author. */
export const EDITABLE_STATUSES: PostStatus[] = [
  "DRAFT",
  "PENDING_APPROVAL",
  "REJECTED",
  "APPROVED",
  "SCHEDULED",
  "FAILED",
  "CANCELLED",
];

/** Statuses in which a publish job may still be created. */
export const PUBLISHABLE_STATUSES: PostStatus[] = ["APPROVED", "SCHEDULED", "FAILED", "CANCELLED"];
