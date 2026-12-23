import { z } from "zod";
import { Prisma } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";

export const buybackItemSchema = z.object({
  id: z.string().cuid().optional(),
  productId: z.string().cuid().optional().nullable(),
  productName: z.string().trim().min(1, "Buyback product name is required").max(255),
  sku: z.string().trim().max(100).optional().nullable(),
  quantity: z.coerce
    .number()
    .finite("Buyback quantity must be finite")
    .positive("Buyback quantity must be greater than 0")
    .default(1),
  totalCost: z.coerce
    .number()
    .finite("Buyback total cost must be finite")
    .transform((val) => Math.abs(val)),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

export type BuybackItemInput = z.infer<typeof buybackItemSchema>;

export const UpdateBuybackCollectionDto = z.object({
  collectionStatus: z.enum(["PENDING", "COLLECTED"]),
});

export function computeBuybackTotals(
  buybacks: ReadonlyArray<{ totalCost: number | string | Prisma.Decimal }>,
  grandTotal: number | string | Prisma.Decimal
): { buybackTotal: Prisma.Decimal; payableAmount: Prisma.Decimal } {
  const grandTotalDec = new Prisma.Decimal(grandTotal).toDecimalPlaces(2);
  let sum = new Prisma.Decimal(0);

  for (const item of buybacks) {
    const cost = new Prisma.Decimal(item.totalCost);
    if (!cost.isFinite()) {
      throw new AppError("Buyback total cost must be a finite number", 400);
    }
    sum = sum.add(cost.abs());
  }

  const buybackTotal = sum.toDecimalPlaces(2);
  if (buybackTotal.gt(grandTotalDec)) {
    throw new AppError(
      `Buyback total credit (${buybackTotal.toFixed(2)}) cannot exceed invoice total (${grandTotalDec.toFixed(2)})`,
      400,
    );
  }

  const payableAmount = grandTotalDec.sub(buybackTotal).toDecimalPlaces(2);
  return { buybackTotal, payableAmount };
}
