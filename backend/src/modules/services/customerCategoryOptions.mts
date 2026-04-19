import { Request, Response } from "express";
import { prisma } from "@/lib/prisma.mts";
import HttpResponse from "@/utils/response.mts";

export const getCustomerCategoryOptions = async (
  _req: Request,
  res: Response,
) => {
  const options = await prisma.customerCategory.findMany({
    where: { isDefault: true },
    select: { id: true, name: true, prefix: true },
    orderBy: { name: "asc" },
  });
  HttpResponse.ok(
    res,
    options,
    "Customer category options fetched successfully",
  );
};
