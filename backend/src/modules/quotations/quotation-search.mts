import type { Prisma } from "@prisma/client.ts";

/**
 * Build the broad quotation-list search without weakening the caller's
 * status, date, deletion, technician, or branch filters.
 */
export function buildQuotationSearchFilter(
  search?: string,
): Prisma.QuotationWhereInput["OR"] | undefined {
  const q = search?.trim();
  if (!q) return undefined;

  return [
    { quoteNo: { contains: q, mode: "insensitive" } },
    { referenceNo: { contains: q, mode: "insensitive" } },
    { notes: { contains: q, mode: "insensitive" } },
    {
      customer: {
        OR: [
          { companyName: { contains: q, mode: "insensitive" } },
          { customerId: { contains: q, mode: "insensitive" } },
          { pocName: { contains: q, mode: "insensitive" } },
        ],
      },
    },
    {
      lineItems: {
        some: {
          OR: [
            { description: { contains: q, mode: "insensitive" } },
            { sku: { contains: q, mode: "insensitive" } },
            { hsnSac: { contains: q, mode: "insensitive" } },
            {
              product: {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { sku: { contains: q, mode: "insensitive" } },
                ],
              },
            },
          ],
        },
      },
    },
  ];
}
