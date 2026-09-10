// src/modules/leads/platform.mts

import { LeadPlatform } from "@prisma/client.ts";

/** URL slug → enum (campaign-first public paths). */
export const PLATFORM_SLUGS: Record<string, Exclude<LeadPlatform, "MANUAL">> = {
  instagram: LeadPlatform.INSTAGRAM,
  facebook: LeadPlatform.FACEBOOK,
  linkedin: LeadPlatform.LINKEDIN,
  whatsapp: LeadPlatform.WHATSAPP,
  "google-maps": LeadPlatform.GOOGLE_MAPS,
  "google-ads": LeadPlatform.GOOGLE_ADS,
  twitter: LeadPlatform.TWITTER,
  threads: LeadPlatform.THREADS,
};

export const PUBLIC_PLATFORM_SLUGS = Object.keys(PLATFORM_SLUGS);

export function platformFromSlug(slug: string): LeadPlatform | null {
  const key = slug.trim().toLowerCase();
  return PLATFORM_SLUGS[key] ?? null;
}

export function slugFromPlatform(platform: LeadPlatform): string {
  if (platform === LeadPlatform.MANUAL) return "manual";
  const entry = Object.entries(PLATFORM_SLUGS).find(([, v]) => v === platform);
  return entry?.[0] ?? platform.toLowerCase();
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
  [LeadPlatform.MANUAL]: "Manual",
};
