import type { PDFDoc } from "../types.mts";

export type FittedImageSize = { width: number; height: number };

export function measureFittedImageSize(
  doc: PDFDoc,
  image: Buffer | string,
  maxWidth: number,
  maxHeight: number,
  allowEnlargement = false,
): FittedImageSize {
  const img = (
    doc as PDFDoc & {
      openImage(src: Buffer | string): { width: number; height: number };
    }
  ).openImage(image);
  const scale = Math.min(
    maxWidth / img.width,
    maxHeight / img.height,
    allowEnlargement ? Number.POSITIVE_INFINITY : 1,
  );
  return {
    width: img.width * scale,
    height: img.height * scale,
  };
}

export function drawFittedImage(
  doc: PDFDoc,
  image: Buffer | string,
  x: number,
  y: number,
  maxWidth: number,
  maxHeight: number,
  align: "left" | "center" = "center",
  allowEnlargement = false,
): FittedImageSize {
  const { width, height } = measureFittedImageSize(
    doc,
    image,
    maxWidth,
    maxHeight,
    allowEnlargement,
  );
  const drawX = align === "center" ? x + (maxWidth - width) / 2 : x;
  doc.image(image, drawX, y, { width, height });
  return { width, height };
}
