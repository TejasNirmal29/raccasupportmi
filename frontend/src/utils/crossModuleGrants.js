const ACTION_FIELD = {
  view: "canView",
  create: "canCreate",
  edit: "canEdit",
  approve: "canApprove",
};

function grantHasAction(grant, action) {
  if (!grant) return false;
  const field = ACTION_FIELD[action];
  return field ? Boolean(grant[field]) : false;
}

/**
 * Client-side mirror of backend evaluateCrossModuleGrantWarnings.
 * @param {Record<string, object>} grantsMap module → grant flags
 * @param {Array} rules from GET /org-roles/meta crossModuleGrants
 */
export function evaluateCrossModuleWarnings(grantsMap, rules = []) {
  const warnings = [];
  for (const rule of rules) {
    if (rule.navOnly) continue;
    const whenGrant = grantsMap[rule.when?.module];
    if (!grantHasAction(whenGrant, rule.when?.action)) continue;

    const missing = [];
    for (let i = 0; i < (rule.requires ?? []).length; i++) {
      const req = rule.requires[i];
      if (!grantHasAction(grantsMap[req.module], req.action)) {
        missing.push(
          rule.requiresLabels?.[i] ?? `${req.module} → ${req.action}`,
        );
      }
    }
    if (missing.length) {
      warnings.push({
        id: rule.id,
        feature: rule.feature,
        hint: rule.hint,
        missing,
      });
    }
  }
  return warnings;
}

export function formatCrossModuleRule(rule) {
  const needs = (rule.requiresLabels ?? []).join(" + ");
  return `${rule.whenLabel} also needs ${needs || "—"}`;
}

const ACTION_LABEL = {
  view: "View",
  create: "Create",
  edit: "Edit",
  approve: "Approve",
};

/** Drop grant flags the API does not use for this module (display only). */
export function clampGrantForDisplay(grant, allowedActions = ["view"]) {
  const allowed = new Set(allowedActions);
  return {
    canView: allowed.has("view") && Boolean(grant?.canView),
    canCreate: allowed.has("create") && Boolean(grant?.canCreate),
    canEdit: allowed.has("edit") && Boolean(grant?.canEdit),
    canApprove: allowed.has("approve") && Boolean(grant?.canApprove),
  };
}

/** Human-readable action list respecting MODULE_ACTIONS_BY_MODULE. */
export function grantBitsForModule(grant, allowedActions = ["view"]) {
  const g = clampGrantForDisplay(grant, allowedActions);
  const bits = [];
  if (g.canView) bits.push(ACTION_LABEL.view);
  if (g.canCreate) bits.push(ACTION_LABEL.create);
  if (g.canEdit) bits.push(ACTION_LABEL.edit);
  if (g.canApprove) bits.push(ACTION_LABEL.approve);
  return bits;
}

export function hasAnyDisplayGrant(grant, allowedActions = ["view"]) {
  const g = clampGrantForDisplay(grant, allowedActions);
  return Boolean(g.canView || g.canCreate || g.canEdit || g.canApprove);
}
