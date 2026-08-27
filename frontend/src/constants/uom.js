export const DEFAULT_UOM = "No.";

export const UOM_OTHERS = "Others";

export const UOM_UNIT_META = [
  { value: "No.", hint: "Number (1 piece)" },
  { value: "Nos.", hint: "Numbers (multiple)" },
  { value: "Mtr", hint: "Meter" },
  { value: "Mtrs", hint: "Meters" },
  { value: "Lot", hint: "Lot / batch" },
  { value: "Job", hint: "Job work" },
];

export const UOM_PRESETS = UOM_UNIT_META.map((u) => u.value);

/** Common spellings that should map to a preset (avoid “Custom unit” UI). */
const UOM_ALIASES = {
  no: "No.",
  "no.": "No.",
  nos: "Nos.",
  "nos.": "Nos.",
  mtr: "Mtr",
  mtrs: "Mtrs",
  lot: "Lot",
  job: "Job",
};

/**
 * Map free-text / legacy values onto presets when possible.
 * e.g. "NOS" → "Nos.", "NO" → "No."
 */
export function normalizeUom(value) {
  const v = String(value ?? "").trim();
  if (!v || v === UOM_OTHERS) return v;
  if (UOM_PRESETS.includes(v)) return v;
  const alias = UOM_ALIASES[v.toLowerCase()];
  if (alias) return alias;
  // Case-insensitive match against presets (e.g. "NO." → "No.")
  const lower = v.toLowerCase();
  const preset = UOM_PRESETS.find((p) => p.toLowerCase() === lower);
  return preset || v;
}

export const UOM_SELECT_OPTIONS = [
  {
    label: "Common units",
    options: UOM_UNIT_META.map((u) => ({
      value: u.value,
      label: u.value,
      hint: u.hint,
    })),
  },
  {
    label: "Custom",
    options: [
      {
        value: UOM_OTHERS,
        label: "Others",
        hint: "Type your own unit",
      },
    ],
  },
];

export function isPresetUom(value) {
  const normalized = normalizeUom(value);
  return UOM_PRESETS.includes(normalized);
}

export function isStoredUom(value) {
  const v = normalizeUom(value);
  return Boolean(v) && v !== UOM_OTHERS;
}

export function storedUomOrNull(value) {
  const v = normalizeUom(value);
  return isStoredUom(v) ? v : null;
}

export function uomFieldRules({ required = false, max = 20 } = {}) {
  return [
    ...(required
      ? [{ required: true, whitespace: true, message: "Select a UOM" }]
      : []),
    { max, message: `Maximum ${max} characters` },
    {
      validator(_, value) {
        const v = normalizeUom(value);
        if (!v) return Promise.resolve();
        if (v === UOM_OTHERS) {
          return Promise.reject(new Error("Enter a custom unit"));
        }
        return Promise.resolve();
      },
    },
  ];
}
