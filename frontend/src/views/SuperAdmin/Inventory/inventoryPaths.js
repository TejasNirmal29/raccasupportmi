/** Inventory stock list/detail base path. */
export function inventoryStockPath(pathname = "") {
  return pathname.startsWith("/technician")
    ? "/technician/inventory"
    : "/super-admin/inventory";
}

/** Product catalog list/detail base path. */
export function productsCatalogPath(pathname = "") {
  return pathname.startsWith("/technician")
    ? "/technician/products"
    : "/super-admin/products";
}

export function isProductsCatalogPath(pathname = "") {
  return pathname.includes("/products");
}

export function homePath(pathname = "") {
  return pathname.startsWith("/technician")
    ? "/technician/home"
    : "/super-admin/home";
}

/** Current module list path (catalog vs stock). */
export function catalogOrInventoryBasePath(pathname = "") {
  return isProductsCatalogPath(pathname)
    ? productsCatalogPath(pathname)
    : inventoryStockPath(pathname);
}

/** List/detail base for the current module (catalog vs stock). */
export const inventoryBasePath = catalogOrInventoryBasePath;
