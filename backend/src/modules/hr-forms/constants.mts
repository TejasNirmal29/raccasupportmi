/** Shared retirement return-document codes (employee asks HR for these). */
export const HR_RETURN_DOC_TYPES = [
  "RELIEVING_LETTER",
  "EXPERIENCE_LETTER",
  "FULL_AND_FINAL",
  "OTHER",
] as const;

export type HrReturnDocType = (typeof HR_RETURN_DOC_TYPES)[number];

export const HR_RETURN_DOC_LABELS: Record<HrReturnDocType, string> = {
  RELIEVING_LETTER: "Relieving letter",
  EXPERIENCE_LETTER: "Experience letter",
  FULL_AND_FINAL: "Full & final settlement letter",
  OTHER: "Other document",
};

export function isHrReturnDocType(value: string): value is HrReturnDocType {
  return (HR_RETURN_DOC_TYPES as readonly string[]).includes(value);
}
