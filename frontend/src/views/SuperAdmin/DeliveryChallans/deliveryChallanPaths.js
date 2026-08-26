/** Delivery challan list/detail base path (admin vs technician portal). */
export function deliveryChallanBasePath(pathname = "") {
  return pathname.startsWith("/technician")
    ? "/technician/delivery-challans"
    : "/super-admin/delivery-challans";
}

export function deliveryChallanHomePath(pathname = "") {
  return pathname.startsWith("/technician")
    ? "/technician/home"
    : "/super-admin/home";
}
