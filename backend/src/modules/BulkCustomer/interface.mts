// src/modules/customer/bulk/interface.mts
//
// Re-exports the shared result types so other parts of the codebase
// can depend on the interface without importing the DTO layer.
//
export type {
  BulkRowError,
  BulkCreateResult,
  BulkCustomerRowType,
} from "./dto.mts";
