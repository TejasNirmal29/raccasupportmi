export const LEAD_STATUS_OPTIONS = [
  { label: "New", value: "NEW" },
  { label: "Contacted", value: "CONTACTED" },
  { label: "Qualified", value: "QUALIFIED" },
  { label: "Converted", value: "CONVERTED" },
  { label: "Lost", value: "LOST" },
];

export const LEAD_STATUS_COLORS = {
  NEW: "blue",
  CONTACTED: "processing",
  QUALIFIED: "gold",
  CONVERTED: "success",
  LOST: "default",
};

export const LEAD_PLATFORM_LABELS = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  LINKEDIN: "LinkedIn",
  WHATSAPP: "WhatsApp",
  GOOGLE_MAPS: "Google Maps",
  GOOGLE_ADS: "Google Ads",
  TWITTER: "Twitter / X",
  THREADS: "Threads",
  WEBSITE: "Website",
  EMAIL: "Email",
  YOUTUBE: "YouTube",
  REFERRAL: "Referral",
  OTHER: "Other",
  MANUAL: "Manual",
};

/** Keep in sync with backend PLATFORM_SLUGS (public capture links). */
export const PUBLIC_PLATFORM_SLUGS = [
  "instagram",
  "facebook",
  "linkedin",
  "whatsapp",
  "google-maps",
  "google-ads",
  "twitter",
  "threads",
  "website",
  "email",
  "youtube",
  "referral",
  "other",
  "manual",
];

export function assigneeLabel(lead) {
  if (lead?.assigneeUser?.name) return lead.assigneeUser.name;
  if (lead?.assigneeTech?.fullName) {
    return `${lead.assigneeTech.fullName}${
      lead.assigneeTech.techId ? ` (${lead.assigneeTech.techId})` : ""
    }`;
  }
  return "—";
}

export function creatorLabel(lead) {
  if (lead?.createdByUser?.name) return lead.createdByUser.name;
  if (lead?.createdByTech?.fullName) {
    return `${lead.createdByTech.fullName}${
      lead.createdByTech.techId ? ` (${lead.createdByTech.techId})` : ""
    }`;
  }
  if (lead?.platform) return "Public form";
  return "—";
}

export function hasUtm(lead) {
  return Boolean(
    lead?.utmSource ||
      lead?.utmMedium ||
      lead?.utmCampaign ||
      lead?.utmContent ||
      lead?.utmTerm,
  );
}

export function utmEntries(lead) {
  return [
    { label: "Source", value: lead?.utmSource },
    { label: "Medium", value: lead?.utmMedium },
    { label: "Campaign", value: lead?.utmCampaign },
    { label: "Content", value: lead?.utmContent },
    { label: "Term", value: lead?.utmTerm },
  ].filter((e) => e.value);
}
