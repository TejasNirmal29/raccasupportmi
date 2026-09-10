/** True when the current URL is under the technician portal. */
export function isTechnicianPortal(pathname = "") {
  return pathname.startsWith("/technician");
}

/** `/super-admin/{segment}` or `/technician/{segment}`. */
export function portalModulePath(pathname, segment) {
  const root = isTechnicianPortal(pathname) ? "/technician" : "/super-admin";
  return `${root}/${segment}`;
}

export function portalHomePath(pathname = "") {
  return isTechnicianPortal(pathname) ? "/technician/home" : "/super-admin/home";
}

export function customerBasePath(pathname = "") {
  return portalModulePath(pathname, "customers");
}

export function leadsBasePath(pathname = "") {
  return portalModulePath(pathname, "leads");
}

export function vendorBasePath(pathname = "") {
  return portalModulePath(pathname, "vendors");
}

export function warrantyBasePath(pathname = "") {
  return portalModulePath(pathname, "warranty");
}

export function purchaseOrderBasePath(pathname = "") {
  return portalModulePath(pathname, "purchase-orders");
}

export function purchaseEnquiryBasePath(pathname = "") {
  return portalModulePath(pathname, "purchase-enquiries");
}

export function customerPoBasePath(pathname = "") {
  return portalModulePath(pathname, "customer-pos");
}
