import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FONTS } from "../constants/fonts.mts";
import type { PDFDoc } from "../types.mts";

const BUNDLED_REGULAR = "TimesNewRoman-Regular.otf";
const BUNDLED_BOLD = "TimesNewRoman-Bold.otf";

function resolveFontsDir(): string | null {
  const fromMeta = (() => {
    try {
      return path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        "../../../../fonts",
      );
    } catch {
      return null;
    }
  })();

  const candidates = [
    path.resolve(process.cwd(), "dist/fonts"),
    path.resolve(process.cwd(), "src/fonts"),
    fromMeta,
  ].filter((d): d is string => Boolean(d));

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, BUNDLED_REGULAR))) return dir;
  }
  return null;
}

type ResolvedFonts =
  | { kind: "files"; regular: string; bold: string }
  | { kind: "standard" };

function resolveFontFiles(): ResolvedFonts {
  const windowsRegular = "C:\\Windows\\Fonts\\times.ttf";
  const windowsBold = "C:\\Windows\\Fonts\\timesbd.ttf";
  if (fs.existsSync(windowsRegular) && fs.existsSync(windowsBold)) {
    return { kind: "files", regular: windowsRegular, bold: windowsBold };
  }

  const fontsDir = resolveFontsDir();
  if (fontsDir) {
    const regular = path.join(fontsDir, BUNDLED_REGULAR);
    const bold = path.join(fontsDir, BUNDLED_BOLD);
    if (fs.existsSync(regular) && fs.existsSync(bold)) {
      return { kind: "files", regular, bold };
    }
  }

  return { kind: "standard" };
}

/**
 * Registers Times under stable aliases (FONTS.regular / FONTS.bold).
 * Never mutates the shared FONTS map — standard fallback is per-document only.
 */
export function registerQuotationPdfFonts(doc: PDFDoc): void {
  const resolved = resolveFontFiles();
  if (resolved.kind === "files") {
    doc.registerFont(FONTS.regular, resolved.regular);
    doc.registerFont(FONTS.bold, resolved.bold);
    return;
  }
  // PDFKit built-ins aliased under our family names for this document only.
  doc.registerFont(FONTS.regular, "Times-Roman");
  doc.registerFont(FONTS.bold, "Times-Bold");
}
