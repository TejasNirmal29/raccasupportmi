import React, { useMemo } from "react";
import {
  Form,
  Input,
  InputNumber,
  Button,
  Card,
  Row,
  Col,
  Typography,
  Space,
  Collapse,
  Spin,
  Alert,
  message,
} from "antd";
import {
  DeleteOutlined,
  CloseCircleOutlined,
  HolderOutlined,
} from "@ant-design/icons";
import { useSelector } from "react-redux";
import UomSelect from "@components/UomSelect";
import ProductSearchSelect from "@components/ProductSearchSelect";
import LineReorderButtons from "@components/LineReorderButtons";
import { uomFieldRules, DEFAULT_UOM } from "@constants/uom";
import {
  computeLinePreview,
  formatQuotationCurrency,
  LINE_ITEM_LIMITS,
} from "../quotationUtils";
import {
  applyProductToQuoteLine,
  SKU_HSN_LINE_MAX,
} from "@views/SuperAdmin/Inventory/productUtils";
import { Q } from "../design/tokens";
import { cloneSnapshot, quoteLineLabel, showUndo } from "@utils/undoToast";
import { useGetProductSourcingNotesQuery } from "@redux/api/quotationApi";

const { Text } = Typography;
const LINE_UNDO_KEY = "quotation-line-undo";

function readLineSnapshot(form, name) {
  const items = form.getFieldValue("lineItems") ?? [];
  return cloneSnapshot(items[name] ?? {});
}

function writeLineSnapshot(form, name, snapshot) {
  const items = [...(form.getFieldValue("lineItems") ?? [])];
  if (!items[name]) return;
  items[name] = cloneSnapshot(snapshot);
  form.setFieldsValue({ lineItems: items });
}

export default function LineItemRow({
  name,
  restField,
  serialNo,
  onRemove,
  canRemove,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  canDrag = false,
  isDragging = false,
  isDragOver = false,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  defaultUom,
  defaultWarrantyMonths,
  gstEnabled = true,
  showSkuHsn = false,
  showUom = true,
  showDiscount = false,
  singleTotalPricing = false,
  canViewSourcingNotes = false,
  canSyncCatalogPurchasePrice = false,
  excludeQuotationId,
}) {
  const form = Form.useFormInstance();
  const isTechnician =
    useSelector((s) => s.auth?.user?.role) === "TECHNICIAN";
  const productId = Form.useWatch(["lineItems", name, "productId"]);
  const productLabel = Form.useWatch(["lineItems", name, "productLabel"]);
  const branchId = Form.useWatch("branchId");
  const internalNote = Form.useWatch(["lineItems", name, "internalNote"]);
  const qty = Form.useWatch(["lineItems", name, "quantity"]);
  const unitPrice = Form.useWatch(["lineItems", name, "unitPrice"]);
  const discountPercent = Form.useWatch(["lineItems", name, "discountPercent"]);
  const gstRate = Form.useWatch(["lineItems", name, "gstRate"]);
  const purchasePrice = Form.useWatch(["lineItems", name, "purchasePrice"]);
  const {
    data: sourcingNotesResponse,
    isFetching: isLoadingSourcingNotes,
    isError: sourcingNotesFailed,
    refetch: refetchSourcingNotes,
  } = useGetProductSourcingNotesQuery(
    {
      productId,
      ...(branchId ? { branchId } : {}),
      ...(excludeQuotationId ? { excludeQuotationId } : {}),
    },
    { skip: !canViewSourcingNotes || !productId },
  );
  const sourcingNotes = sourcingNotesResponse?.data ?? [];

  const appendSourcingNote = (reference) => {
    const noteText = reference.note?.trim();
    if (!noteText) return;

    const date = new Date(reference.issueDate);
    const issueDate = Number.isNaN(date.getTime())
      ? "date unavailable"
      : date.toLocaleDateString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
    const sourceText = `Reference from ${reference.quoteNo} (${issueDate}):\n${noteText}`;
    const currentNote = String(internalNote ?? "").trim();

    if (currentNote.includes(noteText)) {
      message.info("This reference is already in the current note.");
      return;
    }

    const nextNote = currentNote
      ? `${currentNote}\n\n${sourceText}`
      : sourceText;
    if (nextNote.length > 2000) {
      message.warning(
        "The current note has no room for this reference. Shorten it first.",
      );
      return;
    }

    form.setFieldValue(["lineItems", name, "internalNote"], nextNote);
  };

  const applyHistoricalPurchasePrice = (reference) => {
    if (reference.purchasePrice == null) return;
    form.setFieldValue(
      ["lineItems", name, "purchasePrice"],
      reference.purchasePrice,
    );
    message.success(
      `Applied purchase price ${formatQuotationCurrency(reference.purchasePrice)} from ${reference.quoteNo}.`,
    );
  };

  const preview = useMemo(
    () =>
      computeLinePreview(
        {
          quantity: qty,
          unitPrice,
          discountPercent,
          gstRate,
        },
        gstEnabled,
        showDiscount,
      ),
    [qty, unitPrice, discountPercent, gstRate, gstEnabled, showDiscount],
  );

  const patchLine = (patch) => {
    Object.entries(patch).forEach(([key, value]) => {
      form.setFieldValue(["lineItems", name, key], value);
    });
  };

  const clearProduct = () => {
    const before = readLineSnapshot(form, name);
    if (!before?.productId && !before?.productLabel) {
      patchLine({ productId: null, productLabel: null });
      return;
    }
    patchLine({ productId: null, productLabel: null });
    showUndo({
      key: LINE_UNDO_KEY,
      content: "Cleared product link",
      onUndo: () => writeLineSnapshot(form, name, before),
    });
  };

  const handleProductSelect = (_id, product) => {
    if (!product) {
      clearProduct();
      return;
    }
    const before = readLineSnapshot(form, name);
    patchLine(applyProductToQuoteLine(product));
    showUndo({
      key: LINE_UNDO_KEY,
      content: `Applied “${product.name || quoteLineLabel(before)}”`,
      onUndo: () => writeLineSnapshot(form, name, before),
    });
  };

  const [handleHovered, setHandleHovered] = React.useState(false);
  const [handleFocused, setHandleFocused] = React.useState(false);
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  return (
    <Card
      size="small"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{
        marginBottom: 12,
        background: isDragOver ? "#f5f9ff" : Q.bg,
        borderRadius: Q.radiusSm,
        border: `1px solid ${isDragOver ? "#1677ff" : Q.border}`,
        boxShadow: isDragOver ? "0 0 0 2px rgba(22, 119, 255, 0.22)" : "none",
        opacity: isDragging ? 0.55 : 1,
        transition: prefersReducedMotion
          ? "none"
          : "border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease",
      }}
      styles={{ body: { padding: "14px 14px 10px" } }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 10,
        }}
      >
        {canDrag && (
          <button
            type="button"
            draggable
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onMouseEnter={() => setHandleHovered(true)}
            onMouseLeave={() => setHandleHovered(false)}
            onFocus={() => setHandleFocused(true)}
            onBlur={() => setHandleFocused(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowUp" && canMoveUp) {
                e.preventDefault();
                onMoveUp?.();
              } else if (e.key === "ArrowDown" && canMoveDown) {
                e.preventDefault();
                onMoveDown?.();
              }
            }}
            title="Drag to reorder on desktop, or use ↑ / ↓"
            aria-label={`Reorder line ${serialNo}: drag or press Up and Down arrows`}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 28,
              height: 28,
              padding: 0,
              borderRadius: 6,
              border: `1px solid ${
                handleFocused || isDragging
                  ? "#1677ff"
                  : handleHovered
                    ? Q.border
                    : "transparent"
              }`,
              background:
                handleHovered || handleFocused || isDragging
                  ? "#f0f5ff"
                  : "transparent",
              color: isDragging || handleFocused ? "#1677ff" : "#595959",
              boxShadow: handleFocused
                ? "0 0 0 2px rgba(22, 119, 255, 0.2)"
                : "none",
              cursor: isDragging ? "grabbing" : "grab",
              flexShrink: 0,
              userSelect: "none",
              outline: "none",
              transition: prefersReducedMotion
                ? "none"
                : "background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease",
            }}
          >
            <HolderOutlined />
          </button>
        )}
        <Text
          strong
          aria-label={`Line number ${serialNo}`}
          style={{
            flexShrink: 0,
            minWidth: 36,
            height: 28,
            padding: "0 8px",
            borderRadius: 8,
            background: Q.brandLight,
            color: Q.brand,
            fontSize: 13,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            letterSpacing: 0.2,
          }}
        >
          {serialNo}
        </Text>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Sr. No.
        </Text>
      </div>

      <Form.Item {...restField} name={[name, "productId"]} hidden>
        <Input />
      </Form.Item>
      <Form.Item {...restField} name={[name, "productLabel"]} hidden>
        <Input />
      </Form.Item>

      <Form.Item
        label="Product"
        style={{ marginBottom: 10 }}
        extra={
          serialNo === 1 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {isTechnician
                ? "Search to link an existing catalog product. If not listed, type the name in Description below (matches by name on save)."
                : "Search to link a catalog product. If not listed, type the name in Description below — UOM, price, and HSN on this line are saved to Products when you save the quote."}
            </Text>
          ) : undefined
        }
      >
        <Space.Compact style={{ width: "100%" }}>
          <ProductSearchSelect
            key={`${productId || "none"}::${productLabel || ""}`}
            value={productId || undefined}
            displayLabel={productLabel || null}
            deferCatalogCreateOnSave
            onChange={(id) => {
              if (!id) clearProduct();
            }}
            onSelect={handleProductSelect}
            placeholder="Search catalog (name, SKU, or HSN)"
            style={{ flex: 1 }}
          />
          {productId ? (
            <Button icon={<CloseCircleOutlined />} onClick={clearProduct}>
              Clear
            </Button>
          ) : null}
        </Space.Compact>
      </Form.Item>

      <Form.Item
        {...restField}
        name={[name, "description"]}
        label="Description"
        rules={[
          { required: true, whitespace: true, message: "Enter a description" },
          { max: LINE_ITEM_LIMITS.description },
        ]}
      >
        <Input.TextArea
          rows={3}
          placeholder="Item / service description"
          maxLength={LINE_ITEM_LIMITS.description}
          showCount
        />
      </Form.Item>

      <Row gutter={[12, 8]} align="top">
        {showSkuHsn ? (
          <Col xs={24} sm={12} md={gstEnabled ? 6 : 8} lg={gstEnabled ? 6 : 8}>
            <Form.Item
              {...restField}
              name={[name, "hsnSac"]}
              label="SKU / HSN (optional)"
              rules={[{ max: SKU_HSN_LINE_MAX }]}
            >
              <Input
                size="large"
                placeholder="SKU / HSN (optional)"
                maxLength={SKU_HSN_LINE_MAX}
              />
            </Form.Item>
          </Col>
        ) : (
          <Form.Item {...restField} name={[name, "hsnSac"]} hidden>
            <Input />
          </Form.Item>
        )}
        <Col xs={12} sm={6} md={gstEnabled ? 3 : 4} lg={gstEnabled ? 3 : 4}>
          <Form.Item
            {...restField}
            name={[name, "quantity"]}
            label={<span style={{ whiteSpace: "nowrap" }}>Qty</span>}
            rules={[{ required: true, message: "Enter quantity" }]}
          >
            <InputNumber min={0.01} step={1} size="large" style={{ width: "100%" }} />
          </Form.Item>
        </Col>
        {showUom ? (
          <Col xs={12} sm={4} md={4} lg={4}>
            <Form.Item
              {...restField}
              name={[name, "uom"]}
              label={<span style={{ whiteSpace: "nowrap" }}>UOM</span>}
              rules={uomFieldRules({ required: true, max: LINE_ITEM_LIMITS.uom })}
            >
              <UomSelect size="large" placeholder={defaultUom || DEFAULT_UOM} />
            </Form.Item>
          </Col>
        ) : (
          <Form.Item {...restField} name={[name, "uom"]} hidden>
            <Input />
          </Form.Item>
        )}
        {singleTotalPricing ? (
          <Form.Item
            {...restField}
            name={[name, "unitPrice"]}
            hidden
            rules={[{ required: true, message: "Apply the products total" }]}
          >
            <InputNumber />
          </Form.Item>
        ) : (
          <Col xs={12} sm={8} md={gstEnabled ? 4 : 5} lg={gstEnabled ? 4 : 5}>
            <Form.Item
              {...restField}
              name={[name, "unitPrice"]}
              label="Unit price"
              rules={[{ required: true, message: "Enter unit price" }]}
            >
              <InputNumber
                min={0}
                step={100}
                size="large"
                style={{ width: "100%" }}
                formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}
                parser={(v) => v?.replace(/,/g, "") ?? ""}
              />
            </Form.Item>
          </Col>
        )}
        {showDiscount ? (
          <Col xs={12} sm={8} md={3} lg={3}>
            <Form.Item
              {...restField}
              name={[name, "discountPercent"]}
              label={<span style={{ whiteSpace: "nowrap" }}>Disc %</span>}
            >
              <InputNumber min={0} max={100} size="large" style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        ) : (
          <Form.Item {...restField} name={[name, "discountPercent"]} hidden>
            <InputNumber />
          </Form.Item>
        )}
        {gstEnabled ? (
          <Col xs={12} sm={8} md={4} lg={4}>
            <Form.Item
              {...restField}
              name={[name, "gstRate"]}
              label={<span style={{ whiteSpace: "nowrap" }}>GST %</span>}
              rules={[{ required: true, message: "Enter GST %" }]}
            >
              <InputNumber min={0} max={100} size="large" style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        ) : null}
        {!singleTotalPricing ? (
          <Col xs={12} sm={8} md={4} lg={4}>
            <Form.Item label={<span style={{ whiteSpace: "nowrap" }}>Total</span>}>
              <div
                style={{
                  minHeight: 40,
                  display: "flex",
                  alignItems: "center",
                  padding: "4px 11px",
                  borderRadius: 6,
                  background: "#fafafa",
                  border: "1px solid #d9d9d9",
                  fontWeight: 600,
                  fontSize: 14,
                  color: Q.text,
                  whiteSpace: "nowrap",
                }}
              >
                {formatQuotationCurrency(
                  gstEnabled ? preview.taxable : preview.lineTotal,
                )}
              </div>
            </Form.Item>
          </Col>
        ) : null}
      </Row>

      <Row gutter={[12, 8]} align="middle">
        <Col xs={12} md={6} lg={4}>
          <Form.Item
            {...restField}
            name={[name, "warrantyMonths"]}
            label="Warranty (mo)"
            tooltip="Shown on the quote PDF for this line"
          >
            <InputNumber
              min={1}
              max={120}
              size="large"
              style={{ width: "100%" }}
              placeholder={defaultWarrantyMonths ? String(defaultWarrantyMonths) : "12"}
            />
          </Form.Item>
        </Col>
        <Col xs={12} md={6} lg={5}>
          <Form.Item
            {...restField}
            name={[name, "purchasePrice"]}
            label="Purchase price"
            tooltip={
              canSyncCatalogPurchasePrice
                ? "Internal cost — not shown on the customer PDF. Saving a new or changed value updates the product catalog purchase price."
                : "Internal cost — not shown on the customer PDF"
            }
          >
            <InputNumber
              min={0}
              step={100}
              size="large"
              style={{ width: "100%" }}
              placeholder="Cost"
              formatter={(v) =>
                v != null && v !== ""
                  ? `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
                  : ""
              }
              parser={(v) => v?.replace(/,/g, "") ?? ""}
            />
          </Form.Item>
        </Col>
        <Col xs={24} md={12} lg={15}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: 10,
              minHeight: 56,
            }}
          >
            {!singleTotalPricing ? (
              <div style={{ textAlign: "right" }}>
                <Text type="secondary" style={{ fontSize: 12, display: "block" }}>
                  Line total
                </Text>
                <div style={{ fontWeight: 600, fontSize: 15, color: Q.text }}>
                  {formatQuotationCurrency(
                    gstEnabled ? preview.taxable : preview.lineTotal,
                  )}
                </div>
                {gstEnabled ? (
                  <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                    ex-GST · incl. GST est. {formatQuotationCurrency(preview.lineTotal)}
                  </Text>
                ) : (
                  <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
                    Line amount
                  </Text>
                )}
              </div>
            ) : null}
            <Space size={0}>
              <LineReorderButtons
                canMoveUp={canMoveUp}
                canMoveDown={canMoveDown}
                onMoveUp={onMoveUp}
                onMoveDown={onMoveDown}
              />
              {canRemove && (
                <Button
                  type="text"
                  htmlType="button"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={onRemove}
                  aria-label="Remove line item"
                />
              )}
            </Space>
          </div>
        </Col>
      </Row>

      <Row gutter={[12, 8]}>
        <Col span={24}>
          <Form.Item
            {...restField}
            name={[name, "internalNote"]}
            label="Internal note"
            tooltip="Staff only — never printed on the customer PDF"
          >
            <Input.TextArea
              rows={2}
              maxLength={2000}
              placeholder="Internal note (not on PDF)"
              showCount
            />
          </Form.Item>
        </Col>
      </Row>
      {canViewSourcingNotes && productId ? (
        <Collapse
          size="small"
          defaultActiveKey={["product-note-history"]}
          style={{ marginBottom: 10 }}
          items={[
            {
              key: "product-note-history",
              label: `Previous quote prices & notes${sourcingNotes.length ? ` (${sourcingNotes.length})` : ""}`,
              children: isLoadingSourcingNotes ? (
                <Spin size="small" tip="Loading previous quote prices & notes…" />
              ) : sourcingNotesFailed ? (
                <Alert
                  type="warning"
                  showIcon
                  message="Could not load previous quote prices & notes"
                  action={
                    <Button size="small" type="link" onClick={refetchSourcingNotes}>
                      Retry
                    </Button>
                  }
                />
              ) : sourcingNotes.length ? (
                <Space direction="vertical" size={10} style={{ width: "100%" }}>
                  {sourcingNotes.map((reference, index) => {
                    const hasNote = Boolean(reference.note?.trim());
                    return (
                      <Card
                        key={`${reference.quoteNo}-${reference.updatedAt}-${index}`}
                        size="small"
                        styles={{ body: { padding: 10 } }}
                      >
                        <Space
                          align="start"
                          direction="vertical"
                          size={6}
                          style={{ width: "100%" }}
                        >
                          <Space wrap size={8}>
                            <Text strong>{reference.quoteNo}</Text>
                            <Text type="secondary">
                              {new Date(reference.issueDate).toLocaleDateString()}
                            </Text>
                            {reference.purchasePrice != null ? (
                              <Text type="secondary">
                                Purchase price: {formatQuotationCurrency(reference.purchasePrice)}
                              </Text>
                            ) : null}
                          </Space>
                          {hasNote ? (
                            <Text style={{ whiteSpace: "pre-wrap" }}>{reference.note}</Text>
                          ) : null}
                          <Space wrap size={8}>
                            {reference.purchasePrice != null ? (
                              <Button
                                size="small"
                                onClick={() => applyHistoricalPurchasePrice(reference)}
                              >
                                Use purchase price
                              </Button>
                            ) : null}
                            {hasNote ? (
                              <Button
                                size="small"
                                onClick={() => appendSourcingNote(reference)}
                              >
                                Append reference to current note
                              </Button>
                            ) : null}
                          </Space>
                        </Space>
                      </Card>
                    );
                  })}
                </Space>
              ) : (
                <Text type="secondary">
                  No previous quote prices or internal notes are available for this product in your accessible quotation history.
                </Text>
              ),
            },
          ]}
        />
      ) : null}
    </Card>
  );
}

export const EMPTY_LINE_ITEM = {
  lineType: "PRODUCT",
  productId: null,
  productLabel: null,
  description: "",
  sku: "",
  uom: DEFAULT_UOM,
  hsnSac: "",
  quantity: 1,
  unitPrice: 0,
  purchasePrice: null,
  discountPercent: 0,
  gstRate: 18,
  warrantyMonths: null,
  warrantyNotes: "",
  internalNote: "",
};

export function createEmptyLineItem(overrides = {}) {
  return {
    ...EMPTY_LINE_ITEM,
    ...overrides,
  };
}
