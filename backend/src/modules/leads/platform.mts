// src/modules/leads/platform.mts

import { LeadPlatform } from "@prisma/client.ts";

/**
 * Public capture URL slugs → enum.
 * Includes website + manual so campaigns can share those forms too.
 */
export const PLATFORM_SLUGS: Record<string, LeadPlatform> = {
  instagram: LeadPlatform.INSTAGRAM,
  facebook: LeadPlatform.FACEBOOK,
  linkedin: LeadPlatform.LINKEDIN,
  whatsapp: LeadPlatform.WHATSAPP,
  "google-maps": LeadPlatform.GOOGLE_MAPS,
  "google-ads": LeadPlatform.GOOGLE_ADS,
  twitter: LeadPlatform.TWITTER,
  threads: LeadPlatform.THREADS,
  website: LeadPlatform.WEBSITE,
  email: LeadPlatform.EMAIL,
  youtube: LeadPlatform.YOUTUBE,
  referral: LeadPlatform.REFERRAL,
  other: LeadPlatform.OTHER,
  manual: LeadPlatform.MANUAL,
};

export const PUBLIC_PLATFORM_SLUGS = Object.keys(PLATFORM_SLUGS);

export function platformFromSlug(slug: string): LeadPlatform | null {
  const key = slug.trim().toLowerCase();
  return PLATFORM_SLUGS[key] ?? null;
}

export function slugFromPlatform(platform: LeadPlatform): string {
  const entry = Object.entries(PLATFORM_SLUGS).find(([, v]) => v === platform);
  return entry?.[0] ?? platform.toLowerCase().replace(/_/g, "-");
}

export const PLATFORM_LABELS: Record<LeadPlatform, string> = {
  [LeadPlatform.INSTAGRAM]: "Instagram",
  [LeadPlatform.FACEBOOK]: "Facebook",
  [LeadPlatform.LINKEDIN]: "LinkedIn",
  [LeadPlatform.WHATSAPP]: "WhatsApp",
  [LeadPlatform.GOOGLE_MAPS]: "Google Maps",
  [LeadPlatform.GOOGLE_ADS]: "Google Ads",
  [LeadPlatform.TWITTER]: "Twitter / X",
  [LeadPlatform.THREADS]: "Threads",
  [LeadPlatform.WEBSITE]: "Website",
  [LeadPlatform.EMAIL]: "Email",
  [LeadPlatform.YOUTUBE]: "YouTube",
  [LeadPlatform.REFERRAL]: "Referral",
  [LeadPlatform.OTHER]: "Other",
  [LeadPlatform.MANUAL]: "Manual",
};
