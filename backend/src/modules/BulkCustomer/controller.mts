// src/modules/customer/bulk/controller.mts
import type { Response } from "express";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import bulkCustomerService from "./service.mts";
import HttpResponse from "@/utils/response.mts";

class BulkCustomerController {
  // POST /customers/bulk
  //
  // Returns:
  //   201  — all rows created successfully
  //   207  — partial success (some rows failed)
  //   400  — entire payload rejected (no rows could be processed)
  //   422  — outer schema wrong (not an array, exceeds 500, etc.)
  //
  bulkCreate = async (req: AuthRequest, res: Response): Promise<void> => {
    // parsedBody is set by validate(BulkCreateCustomerDto) middleware
    const { customers } = ((req as any).parsedBody ?? req.body) as {
      customers: unknown[];
    };

    const result = await bulkCustomerService.bulkCreate(
      customers,
      req.user,
      req.ip,
    );

    if (result.totalCreated === 0) {
      // Nothing was created — treat as a client error
      HttpResponse.badRequest(res, "No customers could be created", result);
      return;
    }

    if (result.totalFailed > 0) {
      // Partial success → 207 Multi-Status
      res.status(207).json({
        success: true,
        message: `${result.totalCreated} customer(s) created, ${result.totalFailed} failed`,
        data: result,
      });
      return;
    }

    // All rows created
    HttpResponse.created(
      res,
      result,
      `${result.totalCreated} customer(s) created successfully`,
    );
  };
}

export default new BulkCustomerController();
