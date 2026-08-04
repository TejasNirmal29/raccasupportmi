/**
 * Seeds clean sample quotations with 5 / 10 / 15 / 20 line items.
 * Run: npm run seed:quotations
 *
 * Re-runs replace the seeded quote numbers so counts stay correct.
 */
import {
  PrismaClient,
  QuotationStatus,
  type Customer,
} from "./generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import dotenv from "dotenv";
import { computeQuotationTotals } from "../src/modules/quotations/gst.mts";
import {
  DEFAULT_QUOTATION_TERMS,
  DEFAULT_PDF_TEMPLATE,
  DEFAULT_EXCEL_TEMPLATE,
} from "../src/modules/quotations/settings.service.mts";

const envFile = `.env.${process.env.NODE_ENV || "development"}`;
dotenv.config({ path: envFile });

const getRequiredEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`${key} is required`);
  return value;
};

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: getRequiredEnv("DATABASE_URL"),
  }),
});

const COMPANY_GST_STATE = process.env.COMPANY_GST_STATE?.trim() || "27";

type CatalogItem = {
  description: string;
  sku: string;
  uom: string;
  hsnSac: string;
  unitPrice: number;
  gstRate: number;
  warrantyMonths?: number;
  warrantyNotes?: string;
};

type SeedLine = CatalogItem & {
  quantity: number;
  discountPercent?: number;
};

type SeedQuotation = {
  quoteNo: string;
  status: QuotationStatus;
  issueDate: Date;
  validUntil: Date;
  customerIndex: number;
  notes: string;
  lineCount: 5 | 10 | 15 | 20;
  /** Optional per-line qty / discount overrides (by catalog index). */
  overrides?: Partial<Record<number, { quantity?: number; discountPercent?: number }>>;
};

const SAMPLE_CUSTOMERS = [
  {
    customerId: "CUS-SEED-0001",
    companyName: "Mutha Engineering Pvt Ltd",
    pocName: "Rajesh Mutha",
    pocPhone: "9876543210",
    pocEmail: "rajesh@muthaengg.com",
    city: "Pune",
    address: "Plot 12, MIDC Bhosari",
    gstNumber: "27AABCM1234A1Z5",
    billingState: "Maharashtra",
    billingPincode: "411026",
  },
  {
    customerId: "CUS-SEED-0002",
    companyName: "Bangalore IT Solutions",
    pocName: "Priya Nair",
    pocPhone: "9988776655",
    pocEmail: "priya@bitsolutions.in",
    city: "Bengaluru",
    address: "5th Block, Koramangala",
    gstNumber: "29AABCB5678B2Z6",
    billingState: "Karnataka",
    billingPincode: "560034",
  },
  {
    customerId: "CUS-SEED-0003",
    companyName: "Pune Retail Corp",
    pocName: "Amit Deshmukh",
    pocPhone: "9123456789",
    pocEmail: "amit@puneretail.com",
    city: "Pune",
    address: "FC Road, Shivajinagar",
    gstNumber: null,
    billingState: "Maharashtra",
    billingPincode: "411005",
  },
];

/** Shared catalog — first N items are used for each seeded quote. */
const PRODUCT_CATALOG: CatalogItem[] = [
  {
    description:
      "Dell Pro Max 18 Plus (MB18250) XCTO\nProcessor: Intel Core Ultra 9 285HX\nMemory: 64GB DDR5\nGraphics: NVIDIA RTX PRO 3000",
    sku: "210-BRXJ",
    uom: "Nos.",
    hsnSac: "84713010",
    unitPrice: 285000,
    gstRate: 18,
    warrantyMonths: 36,
    warrantyNotes: "Onsite parts & labour",
  },
  {
    description: 'Dell 27" UltraSharp Monitor U2724D',
    sku: "210-BKXY",
    uom: "Nos.",
    hsnSac: "85285210",
    unitPrice: 42000,
    gstRate: 18,
    warrantyMonths: 36,
  },
  {
    description: "Dell WD19TB Thunderbolt Dock",
    sku: "210-ARRT",
    uom: "Nos.",
    hsnSac: "84718000",
    unitPrice: 18500,
    gstRate: 18,
    warrantyMonths: 12,
  },
  {
    description: "Logitech MX Keys Keyboard + MX Master 3S Mouse Combo",
    sku: "920-009418",
    uom: "Nos.",
    hsnSac: "84716060",
    unitPrice: 14500,
    gstRate: 18,
    warrantyMonths: 12,
  },
  {
    description: "APC Back-UPS Pro 1500VA",
    sku: "BR1500G-IN",
    uom: "Nos.",
    hsnSac: "85044090",
    unitPrice: 22000,
    gstRate: 18,
    warrantyMonths: 24,
  },
  {
    description:
      "Dell PowerEdge R760 Server\n2x Intel Xeon Gold 6430\n256GB RAM, 4x 1.92TB SSD",
    sku: "210-AXYZ",
    uom: "Nos.",
    hsnSac: "84715000",
    unitPrice: 1250000,
    gstRate: 18,
    warrantyMonths: 60,
  },
  {
    description: "Cisco Catalyst 9300 48-port PoE+ Switch",
    sku: "C9300-48P",
    uom: "Nos.",
    hsnSac: "85176290",
    unitPrice: 185000,
    gstRate: 18,
    warrantyMonths: 12,
  },
  {
    description: "Ubiquiti UniFi Access Point U6 Pro",
    sku: "U6-PRO",
    uom: "Nos.",
    hsnSac: "85176290",
    unitPrice: 18500,
    gstRate: 18,
    warrantyMonths: 12,
  },
  {
    description: "Structured cabling — CAT6 labour & materials",
    sku: "SVC-LAN",
    uom: "Lot",
    hsnSac: "998314",
    unitPrice: 95000,
    gstRate: 18,
  },
  {
    description: "HP LaserJet Pro MFP 4103fdw",
    sku: "3QA75A",
    uom: "Nos.",
    hsnSac: "84433220",
    unitPrice: 38500,
    gstRate: 18,
    warrantyMonths: 12,
  },
  {
    description: "Hikvision 4MP IP Dome Camera",
    sku: "DS-2CD2143G2",
    uom: "Nos.",
    hsnSac: "85258020",
    unitPrice: 8500,
    gstRate: 18,
    warrantyMonths: 24,
  },
  {
    description: "16-channel NVR with 4TB HDD",
    sku: "DS-7616NI",
    uom: "Nos.",
    hsnSac: "85219000",
    unitPrice: 42000,
    gstRate: 18,
    warrantyMonths: 24,
  },
  {
    description: "Samsung 55\" QLED Commercial Display",
    sku: "QH55C",
    uom: "Nos.",
    hsnSac: "85287219",
    unitPrice: 98000,
    gstRate: 18,
    warrantyMonths: 36,
  },
  {
    description: "Wall mount kit for 55\" display",
    sku: "WM-55",
    uom: "Nos.",
    hsnSac: "83025000",
    unitPrice: 4500,
    gstRate: 18,
  },
  {
    description: "Microsoft 365 Business Standard — annual licence",
    sku: "M365-BS-1Y",
    uom: "Nos.",
    hsnSac: "998313",
    unitPrice: 9200,
    gstRate: 18,
  },
  {
    description: "Seagate IronWolf 8TB NAS HDD",
    sku: "ST8000VN004",
    uom: "Nos.",
    hsnSac: "84717020",
    unitPrice: 16500,
    gstRate: 18,
    warrantyMonths: 36,
  },
  {
    description: "Synology DS923+ 4-bay NAS",
    sku: "DS923+",
    uom: "Nos.",
    hsnSac: "84718000",
    unitPrice: 62000,
    gstRate: 18,
    warrantyMonths: 24,
  },
  {
    description: "Installation & configuration — onsite",
    sku: "SVC-INST",
    uom: "Lot",
    hsnSac: "998314",
    unitPrice: 25000,
    gstRate: 18,
  },
  {
    description: "Cat6 UTP Cable Box 305m",
    sku: "C6-305",
    uom: "Box",
    hsnSac: "85444999",
    unitPrice: 7800,
    gstRate: 18,
  },
  {
    description: "Rack 42U floor standing with PDU",
    sku: "RACK-42U",
    uom: "Nos.",
    hsnSac: "94032090",
    unitPrice: 48000,
    gstRate: 18,
    warrantyMonths: 12,
  },
];

const SAMPLE_QUOTATIONS: SeedQuotation[] = [
  {
    quoteNo: "QUO-0001",
    status: QuotationStatus.DRAFT,
    issueDate: new Date("2026-07-01"),
    validUntil: new Date("2026-07-31"),
    customerIndex: 0,
    notes: "Workstation bundle — 5 line items (intra-state CGST/SGST)",
    lineCount: 5,
    overrides: {
      0: { quantity: 2, discountPercent: 5 },
      1: { quantity: 2 },
      2: { quantity: 2 },
      3: { quantity: 2 },
      4: { quantity: 1 },
    },
  },
  {
    quoteNo: "QUO-0002",
    status: QuotationStatus.SENT,
    issueDate: new Date("2026-07-05"),
    validUntil: new Date("2026-08-05"),
    customerIndex: 0,
    notes: "Office IT refresh — 10 line items (intra-state)",
    lineCount: 10,
    overrides: {
      0: { quantity: 4, discountPercent: 3 },
      1: { quantity: 4 },
      5: { quantity: 1, discountPercent: 2 },
      6: { quantity: 2 },
      7: { quantity: 6 },
      9: { quantity: 3 },
    },
  },
  {
    quoteNo: "QUO-0003",
    status: QuotationStatus.ACCEPTED,
    issueDate: new Date("2026-06-15"),
    validUntil: new Date("2026-07-15"),
    customerIndex: 1,
    notes: "Network + AV package — 15 line items (inter-state IGST)",
    lineCount: 15,
    overrides: {
      6: { quantity: 2 },
      7: { quantity: 8 },
      10: { quantity: 12 },
      11: { quantity: 1 },
      12: { quantity: 2 },
      14: { quantity: 25, discountPercent: 5 },
    },
  },
  {
    quoteNo: "QUO-0004",
    status: QuotationStatus.SENT,
    issueDate: new Date("2026-07-10"),
    validUntil: new Date("2026-08-10"),
    customerIndex: 1,
    notes: "Full infrastructure quote — 20 line items (inter-state IGST)",
    lineCount: 20,
    overrides: {
      0: { quantity: 6, discountPercent: 4 },
      1: { quantity: 6 },
      5: { quantity: 2, discountPercent: 3 },
      6: { quantity: 3 },
      7: { quantity: 16 },
      10: { quantity: 24 },
      14: { quantity: 40, discountPercent: 5 },
      18: { quantity: 4 },
      19: { quantity: 2 },
    },
  },
  {
    quoteNo: "QUO-0005",
    status: QuotationStatus.EXPIRED,
    issueDate: new Date("2026-05-01"),
    validUntil: new Date("2026-05-31"),
    customerIndex: 2,
    notes: "Retail counters package — 5 line items (no customer GSTIN)",
    lineCount: 5,
    overrides: {
      9: { quantity: 4, discountPercent: 2 },
      3: { quantity: 4 },
      4: { quantity: 2 },
      12: { quantity: 1 },
      13: { quantity: 1 },
    },
  },
];

function buildLineItems(seed: SeedQuotation): SeedLine[] {
  if (PRODUCT_CATALOG.length < seed.lineCount) {
    throw new Error(
      `Catalog has ${PRODUCT_CATALOG.length} items; need ${seed.lineCount} for ${seed.quoteNo}`,
    );
  }

  return PRODUCT_CATALOG.slice(0, seed.lineCount).map((item, index) => {
    const override = seed.overrides?.[index];
    return {
      ...item,
      quantity: override?.quantity ?? 1,
      discountPercent: override?.discountPercent ?? 0,
    };
  });
}

async function ensureCustomers(): Promise<Customer[]> {
  const category = await prisma.customerCategory.findFirst({
    orderBy: { createdAt: "asc" },
  });
  const customerType = await prisma.customerType.findFirst({
    where: { isActive: true },
    orderBy: { name: "asc" },
  });

  if (!category || !customerType) {
    throw new Error(
      "Run main seed first (customer categories and types are required).",
    );
  }

  const customers: Customer[] = [];

  for (const sample of SAMPLE_CUSTOMERS) {
    const existing = await prisma.customer.findFirst({
      where: {
        OR: [{ customerId: sample.customerId }, { pocEmail: sample.pocEmail }],
      },
    });

    if (existing) {
      customers.push(existing);
      continue;
    }

    const created = await prisma.customer.create({
      data: {
        customerId: sample.customerId,
        companyName: sample.companyName,
        pocName: sample.pocName,
        pocPhone: sample.pocPhone,
        pocEmail: sample.pocEmail,
        city: sample.city,
        address: sample.address,
        gstNumber: sample.gstNumber,
        categoryId: category.id,
        customerTypeId: customerType.id,
        isActive: true,
      },
    });
    customers.push(created);
  }

  return customers;
}

async function ensureQuotationSettings() {
  await prisma.quotationSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      companyName: "Racca Infotech Pvt Ltd",
      companyAddress: "Office 101, Business Park, Pune",
      companyCity: "Pune",
      companyState: "Maharashtra",
      companyPincode: "411001",
      companyPhone: "+91-20-12345678",
      companyEmail: "sales@raccainfotech.com",
      companyGstin: "27AABCR1234A1Z5",
      companyGstState: COMPANY_GST_STATE,
      pan: "AABCR1234A",
      bankName: "HDFC Bank",
      bankAccount: "50200012345678",
      ifsc: "HDFC0001234",
      bankBranch: "Shivajinagar, Pune",
      bankAccountName: "Racca Infotech Pvt Ltd",
      defaultTerms: DEFAULT_QUOTATION_TERMS,
      defaultUom: "Nos.",
      defaultValidityDays: 30,
      defaultWarranty:
        "Warranty and support as per manufacturer / supplier policy.",
      defaultDelivery:
        "Material delivery included to customer location unless otherwise specified.",
      introText:
        "Your quote is ready for review. Please contact us if you need any changes before the expiry date.",
      closingText: "Thank you for your business.",
      signatoryName: "Sales Team",
      signatoryTitle: "Authorized Signatory",
      defaultCurrency: "INR",
      defaultGstRate: 18,
      gstEnabled: true,
      pdfTemplate: DEFAULT_PDF_TEMPLATE,
      excelTemplate: DEFAULT_EXCEL_TEMPLATE,
    },
  });
}

async function seedQuotations(
  customers: Customer[],
  createdByUserId: string | null,
  createdByName: string | null,
) {
  let created = 0;
  let updated = 0;

  const defaultBranch = await prisma.branch.findFirst({
    where: { OR: [{ isDefault: true }, { id: "branch_main_default" }], isActive: true },
    select: { id: true },
  });
  if (!defaultBranch) {
    throw new Error(
      "No default branch found. Run branch migration / main seed before seed:quotations.",
    );
  }
  const branchId = defaultBranch.id;

  for (const sample of SAMPLE_QUOTATIONS) {
    const customerSeed = SAMPLE_CUSTOMERS[sample.customerIndex];
    const customer = customers[sample.customerIndex];
    if (!customer || !customerSeed) {
      throw new Error(`Missing customer for index ${sample.customerIndex}`);
    }

    const lineItems = buildLineItems(sample);
    const totals = computeQuotationTotals(lineItems, {
      companyGstState: COMPANY_GST_STATE,
      customerGstNumber: customer.gstNumber,
      placeOfSupply: customerSeed.billingState,
    });

    const payload = {
      customerId: customer.id,
      branchId,
      status: sample.status,
      issueDate: sample.issueDate,
      validUntil: sample.validUntil,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      cgstAmount: totals.cgstAmount,
      sgstAmount: totals.sgstAmount,
      igstAmount: totals.igstAmount,
      taxTotal: totals.taxTotal,
      grandTotal: totals.grandTotal,
      placeOfSupply: customerSeed.billingState,
      isInterState: totals.isInterState,
      billingCompanyName: customer.companyName,
      billingContactName: customer.pocName,
      billingPhone: customer.pocPhone,
      billingAddress: customer.address,
      billingCity: customer.city,
      billingState: customerSeed.billingState,
      billingPincode: customerSeed.billingPincode,
      billingGstNumber: customer.gstNumber,
      shippingSameAsBilling: true,
      shippingCompanyName: customer.companyName,
      shippingContactName: customer.pocName,
      shippingPhone: customer.pocPhone,
      shippingAddress: customer.address,
      shippingCity: customer.city,
      shippingState: customerSeed.billingState,
      shippingPincode: customerSeed.billingPincode,
      shippingGstNumber: customer.gstNumber,
      notes: sample.notes,
      terms: null as string | null,
      currency: "INR",
      createdByUserId,
      createdByActorName: createdByName,
      isDeleted: false,
      deletedAt: null as Date | null,
    };

    const existing = await prisma.quotation.findUnique({
      where: { quoteNo: sample.quoteNo },
      select: { id: true },
    });

    if (existing) {
      await prisma.$transaction([
        prisma.quotationLineItem.deleteMany({
          where: { quotationId: existing.id },
        }),
        prisma.quotationStatusHistory.deleteMany({
          where: { quotationId: existing.id },
        }),
        prisma.quotation.update({
          where: { id: existing.id },
          data: {
            ...payload,
            lineItems: {
              create: totals.lineItems.map((li) => ({
                sortOrder: li.sortOrder,
                lineType: "PRODUCT",
                description: li.description,
                sku: li.sku ?? null,
                uom: li.uom ?? "Nos.",
                hsnSac: li.hsnSac ?? null,
                quantity: li.quantity,
                unitPrice: li.unitPrice,
                discountPercent: li.discountPercent ?? 0,
                taxableAmount: li.taxableAmount,
                gstRate: li.gstRate,
                cgst: li.cgst,
                sgst: li.sgst,
                igst: li.igst,
                lineTotal: li.lineTotal,
                warrantyMonths: li.warrantyMonths ?? null,
                warrantyNotes: li.warrantyNotes ?? null,
              })),
            },
            statusHistory: {
              create: {
                fromStatus: null,
                toStatus: sample.status,
                changedByUserId: createdByUserId,
                changedByName: createdByName,
                note: `Reseeded — ${sample.lineCount} line items`,
              },
            },
          },
        }),
      ]);
      updated++;
      console.log(`  ↻ ${sample.quoteNo} — ${sample.lineCount} items (${sample.status})`);
      continue;
    }

    await prisma.quotation.create({
      data: {
        quoteNo: sample.quoteNo,
        ...payload,
        lineItems: {
          create: totals.lineItems.map((li) => ({
            sortOrder: li.sortOrder,
            lineType: "PRODUCT",
            description: li.description,
            sku: li.sku ?? null,
            uom: li.uom ?? "Nos.",
            hsnSac: li.hsnSac ?? null,
            quantity: li.quantity,
            unitPrice: li.unitPrice,
            discountPercent: li.discountPercent ?? 0,
            taxableAmount: li.taxableAmount,
            gstRate: li.gstRate,
            cgst: li.cgst,
            sgst: li.sgst,
            igst: li.igst,
            lineTotal: li.lineTotal,
            warrantyMonths: li.warrantyMonths ?? null,
            warrantyNotes: li.warrantyNotes ?? null,
          })),
        },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: sample.status,
            changedByUserId: createdByUserId,
            changedByName: createdByName,
            note: `Seeded — ${sample.lineCount} line items`,
          },
        },
      },
    });
    created++;
    console.log(`  + ${sample.quoteNo} — ${sample.lineCount} items (${sample.status})`);
  }

  const maxNum = SAMPLE_QUOTATIONS.reduce((max, q) => {
    const n = Number.parseInt(q.quoteNo.replace("QUO-", ""), 10);
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);

  await prisma.idCounter.upsert({
    where: { prefix: "QUO" },
    update: { lastValue: Math.max(maxNum, 5) },
    create: { prefix: "QUO", lastValue: maxNum },
  });

  return { created, updated };
}

async function main() {
  console.log("🌱 Seeding quotations (5 / 10 / 15 / 20 line items)...\n");

  const admin = await prisma.user.findFirst({
    where: { isSystemAdmin: true, isActive: true },
    orderBy: { createdAt: "asc" },
  });

  const customers = await ensureCustomers();
  console.log(`✅ ${customers.length} sample customers ready`);

  await ensureQuotationSettings();
  console.log("✅ Quotation settings ready\n");

  const { created, updated } = await seedQuotations(
    customers,
    admin?.id ?? null,
    admin?.name ?? "Seed",
  );

  console.log(`\n✅ Quotations: ${created} created, ${updated} updated`);
  console.log("   QUO-0001 → 5 items (DRAFT)");
  console.log("   QUO-0002 → 10 items (SENT)");
  console.log("   QUO-0003 → 15 items (ACCEPTED)");
  console.log("   QUO-0004 → 20 items (SENT)");
  console.log("   QUO-0005 → 5 items (EXPIRED)");
  console.log("\n🎉 Quotation seed completed.\n");
}

main()
  .catch((err) => {
    console.error("❌ Quotation seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
