import { AppError } from "@/middlewares/error.middleware.mts";
import { extractGstStateCode, stateLabelMatches } from "./gst.mts";
import { GST_STATE_CODES, resolveCompanyStateFromGstCode } from "./gst-state-codes.mts";

type BranchRegistration = { gstin: string | null; state: string | null } | null;

/** Select the supplier registration used to calculate and snapshot a quotation. */
export function resolveQuotationGstRegistration(
  branch: BranchRegistration,
  settings?: { companyGstin?: string | null; companyGstState?: string | null },
): { companyGstin: string | null; companyGstState: string | null } {
  const branchGstin = branch?.gstin?.trim().toUpperCase() || null;
  const branchCode = extractGstStateCode(branchGstin);

  if (branchGstin && !branchCode) {
    throw new AppError("Branch GSTIN must start with a valid two-digit GST state code.", 400);
  }
  if (branchGstin && branchCode) {
    const branchStateName = resolveCompanyStateFromGstCode(branchCode);
    if (!branchStateName || !GST_STATE_CODES[branchCode]) {
      throw new AppError("Branch GSTIN contains an unsupported GST state code.", 400);
    }
    if (branch?.state?.trim() && !stateLabelMatches(branch.state, branchStateName)) {
      throw new AppError(
        `Branch state (${branch.state}) does not match the state in its GSTIN (${branchStateName}). Correct the branch details before creating a GST document.`,
        400,
      );
    }
    return { companyGstin: branchGstin, companyGstState: branchCode };
  }

  const companyGstin = settings?.companyGstin?.trim().toUpperCase() || null;
  const gstinCode = extractGstStateCode(companyGstin);
  if (companyGstin && (!gstinCode || !GST_STATE_CODES[gstinCode])) {
    throw new AppError(
      "Company GSTIN must start with a supported two-digit GST state code.",
      400,
    );
  }

  const configuredState = settings?.companyGstState?.trim() || null;
  if (configuredState && !GST_STATE_CODES[configuredState]) {
    throw new AppError("Company GST state must be a supported two-digit state code.", 400);
  }
  if (gstinCode && configuredState && gstinCode !== configuredState) {
    throw new AppError(
      "Company GST state does not match the state in the configured GSTIN.",
      400,
    );
  }

  const companyGstState = configuredState ?? gstinCode;
  if (
    branch?.state?.trim() &&
    companyGstState &&
    !stateLabelMatches(
      branch.state,
      resolveCompanyStateFromGstCode(companyGstState),
    )
  ) {
    throw new AppError(
      `Add the GSTIN for ${branch.state.trim()} branch before creating a GST document.`,
      400,
    );
  }

  return { companyGstin, companyGstState };
}
