import { lazy } from "react";

/**
 * React.lazy that fails loudly when a module has no default export.
 * Prevents the opaque "Cannot convert object to primitive value" warning
 * that happens when React tries to String() an ES module namespace.
 */
export function lazyPage(importer, label = "page") {
  return lazy(async () => {
    const mod = await importer();
    if (mod?.default == null) {
      throw new Error(
        `Lazy load failed for "${label}": module has no default export. ` +
          `Use "export default function …" (or restart Vite if the file was empty in cache).`,
      );
    }
    return mod;
  });
}

export default lazyPage;
