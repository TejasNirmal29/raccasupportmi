import assert from "node:assert/strict";
import { validateHeaderValue } from "node:http";
import { afterEach, describe, it } from "node:test";
import type { Request, Response } from "express";

process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";

const { default: deliveryChallanController } = await import(
  "../src/modules/delivery-challans/controller.mts"
);
const { default: deliveryChallanService } = await import(
  "../src/modules/delivery-challans/service.mts"
);

const originalExportPdf = deliveryChallanService.exportPdf.bind(
  deliveryChallanService,
);

function createMockResponse() {
  const headers = new Map<string, string | number>();
  let statusCode = 0;
  let body: Buffer | undefined;

  const res = {
    setHeader(name: string, value: string | number) {
      validateHeaderValue(name, value);
      headers.set(name.toLowerCase(), value);
      return this;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    end(chunk?: Buffer) {
      body = chunk;
      return this;
    },
  } as unknown as Response;

  return {
    res,
    headers,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
  };
}

describe("delivery-challans exportPdf Content-Disposition header", () => {
  afterEach(() => {
    deliveryChallanService.exportPdf = originalExportPdf;
  });

  const cases = [
    {
      name: "Unicode with U+202F narrow no-break space",
      filename: "DC 2026\u202F01.pdf",
      expectedAscii: "DC 2026_01.pdf",
      expectedEncodedSubstring: encodeURIComponent("DC 2026\u202F01.pdf"),
    },
    {
      name: "Marathi Unicode filename",
      filename: "वितरण चलन 01.pdf",
      expectedAscii: "_____ ___ 01.pdf",
      expectedEncodedSubstring: "%E0%A4%B5%E0%A4%BF%E0%A4%A4%E0%A4%B0%E0%A4%A3",
    },
    {
      name: "unsafe characters and control bytes",
      filename: 'DC "test"/..\\\r\n\x00\x1f.pdf',
      expectedAscii: "DC test...pdf",
      expectedEncodedSubstring: "DC%20test...pdf",
    },
    {
      name: "safe original ASCII filename",
      filename: "DC-001.pdf",
      expectedAscii: "DC-001.pdf",
      expectedEncodedSubstring: "DC-001.pdf",
    },
  ];

  for (const tc of cases) {
    it(`sets valid Content-Disposition for ${tc.name}`, async () => {
      const pdfBuffer = Buffer.from("%PDF-1.4\n");
      const mockUser = { id: 42, role: "ADMIN" };
      let receivedId: number | undefined;
      let receivedUser: unknown;

      deliveryChallanService.exportPdf = async (id, user) => {
        receivedId = id;
        receivedUser = user;
        return { buffer: pdfBuffer, filename: tc.filename };
      };

      const req = {
        parsedParams: { id: 123 },
        user: mockUser,
      } as unknown as Request;
      const mockRes = createMockResponse();

      await deliveryChallanController.exportPdf(req, mockRes.res);

      assert.equal(receivedId, 123);
      assert.equal(receivedUser, mockUser);
      assert.equal(mockRes.statusCode, 200);
      assert.equal(mockRes.body, pdfBuffer);
      assert.equal(mockRes.headers.get("content-type"), "application/pdf");

      const disposition = String(mockRes.headers.get("content-disposition"));
      assert.doesNotThrow(() =>
        validateHeaderValue("Content-Disposition", disposition),
      );
      assert.match(
        disposition,
        new RegExp(`^attachment; filename="${tc.expectedAscii.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"; filename\\*=UTF-8''`),
      );
      assert.ok(disposition.includes(tc.expectedEncodedSubstring));
    });
  }
});
