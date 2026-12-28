import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import antd from "antd";
import { createServer } from "vite";

test("PO line shows a required SKU / HSN label only when enabled", async () => {
  const server = await createServer({
    server: { middlewareMode: true, watch: { ignored: ["**/*"] } },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const { default: PoLineItemRow } = await server.ssrLoadModule(
      "/src/views/SuperAdmin/PurchaseOrders/CreateEdit/PoLineItemRow.jsx",
    );
    const { Form } = antd;
    const render = (showSkuHsn) =>
      renderToStaticMarkup(
        React.createElement(
          Form,
          { initialValues: { lineItems: [{ hsnSac: "8471" }] } },
          React.createElement(Form.List, { name: "lineItems" }, (fields) =>
            React.createElement(PoLineItemRow, {
              field: fields[0],
              serialNo: 1,
              showSkuHsn,
              ProductLinePicker: () => null,
            }),
          ),
        ),
      );
    const visible = render(true);
    assert.match(visible, /ant-form-item-required[^>]*title="SKU \/ HSN"/);
    assert.match(visible, /value="8471"/);
    const hidden = render(false);
    assert.doesNotMatch(hidden, /title="SKU \/ HSN"/);
    assert.match(hidden, /value="8471"/);
  } finally {
    await server.close();
  }
});
