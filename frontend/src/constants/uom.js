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
  return UOM_PRESETS.includes(String(value ?? "").trim());
}

export function isStoredUom(value) {
  const v = String(value ?? "").trim();
  return Boolean(v) && v !== UOM_OTHERS;
}

export function storedUomOrNull(value) {
  const v = String(value ?? "").trim();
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
        const v = String(value ?? "").trim();
        if (!v) return Promise.resolve();
        if (v === UOM_OTHERS) {
          return Promise.reject(new Error("Enter a custom unit"));
        }
        return Promise.resolve();
      },
    },
  ];
}
