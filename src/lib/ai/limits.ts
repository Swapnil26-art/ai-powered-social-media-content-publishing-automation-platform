import type { Platform } from "@prisma/client";

/** Hard platform constraints, kept separate from UI metadata so the
 * compliance engine can be unit-tested without importing React/UI modules. */
export const PLATFORM_LIMITS: Record<
  Platform,
  {
    label: string;
    captionMax: number;
    hashtagsMax: number;
    recommendedHashtags: number;
  }
> = {
  FACEBOOK: {
    label: "Facebook",
    captionMax: 63_206,
    hashtagsMax: 30,
    recommendedHashtags: 3,
  },
  INSTAGRAM: {
    label: "Instagram",
    captionMax: 2_200,
    hashtagsMax: 30,
    recommendedHashtags: 8,
  },
};

export const ALL_PLATFORMS: Platform[] = ["FACEBOOK", "INSTAGRAM"];
