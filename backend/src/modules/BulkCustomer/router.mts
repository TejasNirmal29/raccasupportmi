// src/modules/customer/bulk/router.mts
import { Router } from "express";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { requireRole } from "@/middlewares/authMiddleware.mts";
import bulkCustomerController from "./controller.mts";
import { BulkCreateCustomerDto } from "./dto.mts";
import authMiddleware from "@/middlewares/authMiddleware.mts";
const router = Router();

// POST /customers/bulk
//
// Body (application/json):
// {
//   "customers": [
//     {
//       "companyName": "Acme Corp",
//       "pocName": "Ravi Kumar",
//       "pocPhone": "9876543210",
//       "pocEmail": "ravi@acme.com",
//       "city": "Mumbai",
//       "categoryId": "cld...",
//       "address": "123 Main St",        // optional
//       "gmapLink":  "https://maps.app.goo.gl/...", // optional
//       "gstNumber": "22ABCDE1234F1Z5"   // optional
//     },
//     ...up to 500 rows
//   ]
// }
//
router.post(
  "/",
  authMiddleware, // must be authenticated
  requireRole("SUPER_ADMIN"),
  validate(BulkCreateCustomerDto), // validates outer shape: { customers: unknown[] }
  asyncHandler(bulkCustomerController.bulkCreate),
);

export default router;
