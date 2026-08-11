// Bulk customer import — JSON body or spreadsheet (.xlsx / .csv).
// Spreadsheet rows use category / customerType **names** (see template).
import { z } from "zod";

const nameField = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .min(2)
    .max(100)
    .trim();

const phoneField = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number");

const emailField = z.string().email("Invalid email").toLowerCase().trim();

const gstNumberField = z
  .string()
  .regex(
    /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
    "Invalid GST number format (e.g. 22ABCDE1234F1Z5)",
  );

const gmapLinkField = z
  .string()
  .url("Must be a valid URL")
  .refine(
    (v) =>
      /maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|google\.[a-z]+\/maps/i.test(
        v,
      ),
    "Must be a Google Maps link",
  );

/** Internal create shape (after name → id resolution for sheet uploads). */
export const BulkCustomerRowSchema = z.object({
  companyName: nameField("Company name"),
  pocName: nameField("POC name"),
  pocPhone: phoneField,
  pocEmail: emailField,
  city: nameField("City"),
  address: z.string().min(2).max(300).trim().optional(),
  gmapLink: gmapLinkField.optional(),
  gstNumber: gstNumberField.optional(),
  categoryId: z.string().cuid("Invalid category ID"),
  customerTypeId: z.string().cuid("Invalid customer type ID"),
  productCategoryIds: z
    .array(z.string().cuid("Invalid product category ID"))
    .optional(),
});

export type BulkCustomerRowType = z.infer<typeof BulkCustomerRowSchema>;

/** Spreadsheet / template row — minimum required + a few optional fields. */
export const BulkCustomerSheetRowSchema = z.object({
  companyName: nameField("Company name"),
  pocName: nameField("POC name"),
  pocPhone: phoneField,
  pocEmail: emailField,
  city: nameField("City"),
  category: nameField("Category"),
  customerType: nameField("Customer type"),
  address: z.string().min(2).max(300).trim().optional(),
  gstNumber: gstNumberField.optional(),
});

export type BulkCustomerSheetRowType = z.infer<typeof BulkCustomerSheetRowSchema>;

export const BulkCreateCustomerDto = z.object({
  customers: z
    .array(z.unknown())
    .min(1, "Provide at least 1 customer")
    .max(500, "Maximum 500 customers per request"),
});

export type BulkCreateCustomerDtoType = z.infer<typeof BulkCreateCustomerDto>;

export const CUSTOMER_SHEET_ALIASES: Record<string, string> = {
  companyname: "companyName",
  company: "companyName",
  companynamecompany: "companyName",
  companynameregistered: "companyName",
  pocname: "pocName",
  contactname: "pocName",
  contactperson: "pocName",
  contactpersonname: "pocName",
  pointofcontact: "pocName",
  pocphone: "pocPhone",
  phone: "pocPhone",
  mobile: "pocPhone",
  mobilenumber: "pocPhone",
  contactphone: "pocPhone",
  phonenumber: "pocPhone",
  pocemail: "pocEmail",
  email: "pocEmail",
  contactemail: "pocEmail",
  emailaddress: "pocEmail",
  city: "city",
  category: "category",
  categoryname: "category",
  customercategory: "category",
  customertype: "customerType",
  type: "customerType",
  customertypename: "customerType",
  address: "address",
  gstnumber: "gstNumber",
  gst: "gstNumber",
  gstin: "gstNumber",
};

export interface BulkRowError {
  index: number;
  /** 1-based Excel row number when available. */
  excelRow?: number;
  company: string | null;
  errors: string[];
}

export interface BulkCreateResult {
  totalSubmitted: number;
  totalCreated: number;
  totalFailed: number;
  created: Array<{ id: string; customerId: string; companyName: string }>;
  failed: BulkRowError[];
}
