import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FONTS } from "../constants/fonts.mts";
import type { PDFDoc } from "../types.mts";

const BUNDLED_REGULAR = "TimesNewRoman-Regular.otf";
const BUNDLED_BOLD = "TimesNewRoman-Bold.otf";

function resolveFontsDir(): string {
  const candidates = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../fonts"),
    path.resolve(process.cwd(), "src/fonts"),
    path.resolve(process.cwd(), "dist/fonts"),
  ];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, BUNDLED_REGULAR))) return dir;
  }

  throw new Error(
    `Quotation PDF fonts not found. Add ${BUNDLED_REGULAR} and ${BUNDLED_BOLD} to backend/src/fonts.`,
  );
}

function resolveFontFiles(): { regular: string; bold: string } {
  const windowsRegular = "C:\\Windows\\Fonts\\times.ttf";
  const windowsBold = "C:\\Windows\\Fonts\\timesbd.ttf";
  if (fs.existsSync(windowsRegular) && fs.existsSync(windowsBold)) {
    return { regular: windowsRegular, bold: windowsBold };
  }

  const fontsDir = resolveFontsDir();
  return {
    regular: path.join(fontsDir, BUNDLED_REGULAR),
    bold: path.join(fontsDir, BUNDLED_BOLD),
  };
}

/** Registers Times New Roman (system on Windows, TeX Gyre Termes fallback elsewhere). */
export function registerQuotationPdfFonts(doc: PDFDoc): void {
  const { regular, bold } = resolveFontFiles();
  doc.registerFont(FONTS.regular, regular);
  doc.registerFont(FONTS.bold, bold);
}
