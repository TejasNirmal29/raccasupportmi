/** Inventory list/detail base path for admin vs technician portals. */
export function inventoryBasePath(pathname = "") {
  return pathname.startsWith("/technician")
    ? "/technician/inventory"
    : "/super-admin/inventory";
}
