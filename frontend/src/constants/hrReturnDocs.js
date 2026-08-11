/** Shared with backend hr-forms/constants */
export const HR_RETURN_DOC_OPTIONS = [
  { value: "RELIEVING_LETTER", label: "Relieving letter" },
  { value: "EXPERIENCE_LETTER", label: "Experience letter" },
  { value: "FULL_AND_FINAL", label: "Full & final settlement letter" },
  { value: "OTHER", label: "Other document" },
];

export const HR_RETURN_DOC_LABEL = Object.fromEntries(
  HR_RETURN_DOC_OPTIONS.map((o) => [o.value, o.label]),
);
