import React, { useEffect } from "react";
import {
  Form,
  Input,
  InputNumber,
  Select,
  Row,
  Col,
  Button,
  Space,
  Switch,
  Card,
  Typography,
} from "antd";
import {
  AppstoreOutlined,
  DollarOutlined,
  InboxOutlined,
} from "@ant-design/icons";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useGetProductCategoryOptionsQuery } from "@redux/api/serviceApi";
import {
  useGetInventoryItemQuery,
  useCreateInventoryItemMutation,
  useUpdateInventoryItemMutation,
} from "@redux/api/inventoryApi";
import {
  inventoryBasePath,
  isProductsCatalogPath,
  productsCatalogPath,
} from "../inventoryPaths";
import useModulePermission from "@hooks/useModulePermission";
import UomSelect from "@components/UomSelect";
import { isStoredUom, uomFieldRules, DEFAULT_UOM } from "@constants/uom";

const { TextArea } = Input;
const { Text, Paragraph } = Typography;
const BRAND = "var(--brand, #701a40)";

const cardStyle = { borderRadius: 12, marginBottom: 0 };

/** Red * for required fields; grey (optional) for non-required inputs */
function FieldLabel({ required, optional, children }) {
  return (
    <span>
      {required ? (
        <span
          aria-hidden
          style={{
            color: "#ff4d4f",
            marginRight: 4,
            fontFamily: "SimSun, sans-serif",
          }}
        >
          *
        </span>
      ) : null}
      {children}
      {optional ? (
        <Text
          type="secondary"
          style={{ fontWeight: 400, fontSize: 12, marginLeft: 6 }}
        >
          (optional)
        </Text>
      ) : null}
    </span>
  );
}

function SectionCard({ icon, title, children, style }) {
  return (
    <Card
      bordered={false}
      style={{ ...cardStyle, ...style }}
      styles={{
        header: {
          borderBottom: "1px solid #f0f0f0",
          minHeight: 52,
          padding: "0 20px",
        },
        body: { padding: "20px 20px 8px" },
      }}
      title={
        <Space size={8}>
          {icon}
          <span style={{ fontWeight: 600 }}>{title}</span>
        </Space>
      }
    >
      {children}
    </Card>
  );
}

export default function InventoryCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = inventoryBasePath(pathname);
  const catalogMode = isProductsCatalogPath(pathname);
  const catalogBase = productsCatalogPath(pathname);
  const notify = useNotifier();
  const { isTechnician } = useModulePermission();
  const [form] = Form.useForm();
  const requireSerialNumbers = Form.useWatch("requireSerialNumbers", form);
  const stockSettingsMode = isEdit && !catalogMode;

  const { data: response, isLoading: loadingItem } = useGetInventoryItemQuery(
    { id },
    { skip: !isEdit },
  );
  const { data: categoryRes } = useGetProductCategoryOptionsQuery();
  const categoryOptions = (categoryRes?.data ?? []).map((c) => ({
    label: c.name,
    value: c.id,
  }));

  const [createInventoryItem, { isLoading: creating }] =
    useCreateInventoryItemMutation();
  const [updateInventoryItem, { isLoading: updating }] =
    useUpdateInventoryItemMutation();

  const item = response?.data;
  const saving = creating || updating;

  useEffect(() => {
    if (item) {
      form.setFieldsValue({
        name: item.name,
        sku: item.sku,
        hsnSac: item.hsnSac ?? undefined,
        unit: item.unit,
        unitPrice: item.unitPrice ?? 0,
        purchasePrice: item.purchasePrice ?? undefined,
        defaultGstRate: item.defaultGstRate ?? undefined,
        defaultWarrantyMonths: item.defaultWarrantyMonths ?? undefined,
        requireSerialNumbers: item.requireSerialNumbers !== false,
        reorderLevel: item.reorderLevel ?? undefined,
        productCategoryId: item.productCategoryId ?? undefined,
        description: item.description,
        isActive: item.isActive !== false,
      });
    }
  }, [item, form]);

  const onFinish = async (values) => {
    try {
      const unitRaw = values.unit;
      const payload = stockSettingsMode
        ? {
            requireSerialNumbers: values.requireSerialNumbers !== false,
            reorderLevel: values.reorderLevel ?? null,
            isActive: values.isActive !== false,
          }
        : {
            name: values.name?.trim(),
            sku: values.sku?.trim() || null,
            hsnSac: values.hsnSac?.trim() || null,
            unit: isStoredUom(unitRaw) ? String(unitRaw).trim() : null,
            unitPrice: values.unitPrice ?? 0,
            purchasePrice: values.purchasePrice ?? null,
            defaultGstRate: values.defaultGstRate ?? null,
            defaultWarrantyMonths: values.defaultWarrantyMonths ?? null,
            productCategoryId: values.productCategoryId || null,
            description: values.description?.trim() || null,
            ...(!isEdit
              ? {
                  trackInventory: false,
                  requireSerialNumbers: false,
                  reorderLevel: null,
                }
              : {}),
          };

      if (isEdit) {
        await updateInventoryItem({ id, ...payload }).unwrap();
        notify("success", {
          message: stockSettingsMode
            ? "Inventory settings saved"
            : "Product updated",
        });
        navigate(`${base}/${id}`);
      } else {
        const created = await createInventoryItem(payload).unwrap();
        notify("success", {
          message: "Product created",
          description: "Add to Inventory when you need stock.",
        });
        navigate(`${catalogBase}/${created.data.id}`);
      }
    } catch (err) {
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isTechnician) {
    return <Navigate to={catalogBase} replace />;
  }

  if (!isEdit && !catalogMode) {
    return <Navigate to={`${catalogBase}/new`} replace />;
  }

  if (isEdit && loadingItem) {
    return (
      <AppLayout>
        <PageShell
          title={stockSettingsMode ? "Inventory settings" : "Edit Product"}
          subtitle="Loading..."
          roleTag={stockSettingsMode ? "Inventory" : "Products"}
          backPath={base}
        >
          <PageLoading tip="Loading product…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (stockSettingsMode && item?.trackInventory === false) {
    return <Navigate to={`${catalogBase}/${id}`} replace />;
  }

  if (stockSettingsMode) {
    return (
      <AppLayout>
        <PageShell
          title="Inventory settings"
          subtitle={item?.name}
          roleTag="Inventory"
          backPath={`${base}/${id}`}
          extra={
            <Space size={8} wrap>
              <Button onClick={() => navigate(`${base}/${id}`)}>Cancel</Button>
              <Button
                type="primary"
                loading={saving}
                onClick={() => form.submit()}
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Save settings
              </Button>
            </Space>
          }
        >
          <Form
            form={form}
            layout="vertical"
            size="large"
            onFinish={onFinish}
            requiredMark={false}
            style={{ maxWidth: 520 }}
            initialValues={{
              requireSerialNumbers: true,
              isActive: true,
            }}
          >
            <SectionCard
              icon={<InboxOutlined style={{ color: BRAND }} />}
              title="Stock settings"
            >
              <Form.Item
                name="requireSerialNumbers"
                label="Serial numbers"
                valuePropName="checked"
                style={{ marginBottom: 8 }}
              >
                <Switch
                  checkedChildren="Required"
                  unCheckedChildren="Not required"
                />
              </Form.Item>
              <Text
                type="secondary"
                style={{ display: "block", fontSize: 12, marginBottom: 20 }}
              >
                {requireSerialNumbers !== false
                  ? "Each unit needs a serial when adding or removing stock."
                  : "Stock is tracked by quantity only — no serial rows."}
              </Text>
              <Form.Item
                name="reorderLevel"
                label={<FieldLabel optional>Reorder level</FieldLabel>}
                extra="Low-stock warning threshold"
                style={{ marginBottom: 20 }}
              >
                <InputNumber
                  min={0}
                  step={1}
                  style={{ width: "100%" }}
                  placeholder="Enter threshold"
                />
              </Form.Item>
              <Form.Item
                name="isActive"
                label="Active"
                valuePropName="checked"
                extra="Inactive items are hidden from pickers"
                style={{ marginBottom: 12 }}
              >
                <Switch checkedChildren="Yes" unCheckedChildren="No" />
              </Form.Item>
            </SectionCard>
            <Space style={{ marginTop: 16 }}>
              <Button
                type="primary"
                htmlType="submit"
                loading={saving}
                size="large"
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Save settings
              </Button>
              <Button size="large" onClick={() => navigate(`${base}/${id}`)}>
                Cancel
              </Button>
            </Space>
          </Form>
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={isEdit ? "Edit Product" : "New Product"}
        subtitle={
          isEdit
            ? item?.name || "Update catalog details"
            : "Catalog product for quotes and purchase orders"
        }
        roleTag="Products"
        backPath={isEdit ? `${catalogBase}/${id}` : catalogBase}
        extra={
          <Space size={8} wrap>
            <Button
              onClick={() =>
                navigate(isEdit ? `${catalogBase}/${id}` : catalogBase)
              }
            >
              Cancel
            </Button>
            <Button
              type="primary"
              loading={saving}
              onClick={() => form.submit()}
              style={{ background: BRAND, borderColor: BRAND }}
            >
              {isEdit ? "Save product" : "Create product"}
            </Button>
          </Space>
        }
      >
        <Form
          form={form}
          layout="vertical"
          size="large"
          onFinish={onFinish}
          requiredMark={false}
          style={{ maxWidth: 920 }}
          initialValues={{
            unitPrice: 0,
            unit: DEFAULT_UOM,
          }}
        >
          <Space direction="vertical" size={20} style={{ width: "100%" }}>
            <SectionCard
              icon={<AppstoreOutlined style={{ color: BRAND }} />}
              title="Product details"
            >
              <Row gutter={[20, 0]}>
                <Col xs={24} md={16}>
                  <Form.Item
                    name="name"
                    label={<FieldLabel required>Product name</FieldLabel>}
                    rules={[
                      { required: true, message: "Enter product name" },
                    ]}
                    style={{ marginBottom: 20 }}
                  >
                    <Input placeholder="e.g. Copper cable 1.5mm" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item
                    name="sku"
                    label={<FieldLabel optional>SKU</FieldLabel>}
                    style={{ marginBottom: 20 }}
                  >
                    <Input placeholder="INV-001" />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="hsnSac"
                    label={<FieldLabel optional>HSN</FieldLabel>}
                    style={{ marginBottom: 20 }}
                  >
                    <Input placeholder="GST HSN code" maxLength={80} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="unit"
                    label={<FieldLabel optional>UOM</FieldLabel>}
                    rules={uomFieldRules({ max: 20 })}
                    style={{ marginBottom: 20 }}
                  >
                    <UomSelect placeholder={DEFAULT_UOM} />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={8}>
                  <Form.Item
                    name="productCategoryId"
                    label={<FieldLabel optional>Category</FieldLabel>}
                    style={{ marginBottom: 20 }}
                  >
                    <Select
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      placeholder="Select category"
                      options={categoryOptions}
                    />
                  </Form.Item>
                </Col>
                <Col span={24}>
                  <Form.Item
                    name="description"
                    label={<FieldLabel optional>Description</FieldLabel>}
                    extra="Shown on quote / PO lines when linked"
                    style={{ marginBottom: 0 }}
                  >
                    <TextArea
                      rows={3}
                      placeholder="Specs, notes, or long description…"
                      showCount
                      maxLength={1000}
                    />
                  </Form.Item>
                </Col>
              </Row>
            </SectionCard>

            <SectionCard
              icon={<DollarOutlined style={{ color: BRAND }} />}
              title="Pricing & defaults"
            >
              <Paragraph
                type="secondary"
                style={{ marginTop: 0, marginBottom: 20, fontSize: 13 }}
              >
                Defaults when this product is picked on quotations, purchase
                orders, and warranties.
              </Paragraph>
              <Row gutter={[20, 0]}>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="unitPrice"
                    label={<FieldLabel optional>Selling price</FieldLabel>}
                    extra="Quote / list price per unit"
                    style={{ marginBottom: 20 }}
                  >
                    <InputNumber
                      min={0}
                      step={0.01}
                      prefix="₹"
                      style={{ width: "100%" }}
                      placeholder="0.00"
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="purchasePrice"
                    label={<FieldLabel optional>Purchase price</FieldLabel>}
                    extra="Default PO cost per unit"
                    style={{ marginBottom: 20 }}
                  >
                    <InputNumber
                      min={0}
                      step={0.01}
                      prefix="₹"
                      style={{ width: "100%" }}
                      placeholder="0.00"
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="defaultGstRate"
                    label={<FieldLabel optional>Default GST</FieldLabel>}
                    style={{ marginBottom: 0 }}
                  >
                    <InputNumber
                      min={0}
                      max={100}
                      step={0.01}
                      addonAfter="%"
                      style={{ width: "100%" }}
                      placeholder="e.g. 18"
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="defaultWarrantyMonths"
                    label={<FieldLabel optional>Default warranty</FieldLabel>}
                    extra="Months — pre-fills quote lines"
                    style={{ marginBottom: 0 }}
                  >
                    <InputNumber
                      min={1}
                      max={120}
                      step={1}
                      addonAfter="mo"
                      style={{ width: "100%" }}
                      placeholder="e.g. 12"
                    />
                  </Form.Item>
                </Col>
              </Row>
            </SectionCard>

            <Card
              bordered={false}
              style={{
                ...cardStyle,
                background: "#fafafa",
                border: "1px solid #f0f0f0",
              }}
              styles={{ body: { padding: "16px 20px" } }}
            >
              <Space
                style={{
                  width: "100%",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                }}
                align="center"
              >
                <Text type="secondary" style={{ fontSize: 13 }}>
                  {isEdit
                    ? "Catalog only — stock settings live under Inventory."
                    : "After create, use Add to Inventory when you need stock."}
                </Text>
                <Space size={8} wrap>
                  <Button
                    size="large"
                    onClick={() =>
                      navigate(
                        isEdit ? `${catalogBase}/${id}` : catalogBase,
                      )
                    }
                  >
                    Cancel
                  </Button>
                  <Button
                    type="primary"
                    htmlType="submit"
                    loading={saving}
                    size="large"
                    style={{ background: BRAND, borderColor: BRAND }}
                  >
                    {isEdit ? "Save product" : "Create product"}
                  </Button>
                </Space>
              </Space>
            </Card>
          </Space>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
