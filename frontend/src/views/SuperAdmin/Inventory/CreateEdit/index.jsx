import React, { useEffect } from "react";
import {
  Form,
  Input,
  InputNumber,
  Select,
  AutoComplete,
  Row,
  Col,
  Button,
  Space,
  Switch,
} from "antd";
import { useLocation, useNavigate, useParams } from "react-router-dom";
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
import { inventoryBasePath } from "../inventoryPaths";

const { TextArea } = Input;
const BRAND = "var(--brand, #701a40)";

const UNIT_OPTIONS = [
  { value: "pcs" },
  { value: "box" },
  { value: "set" },
  { value: "pair" },
  { value: "kg" },
  { value: "g" },
  { value: "m" },
  { value: "litre" },
  { value: "roll" },
  { value: "pack" },
];

export default function InventoryCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = inventoryBasePath(pathname);
  const notify = useNotifier();
  const [form] = Form.useForm();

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

  useEffect(() => {
    if (item) {
      form.setFieldsValue({
        name: item.name,
        sku: item.sku,
        unit: item.unit,
        unitPrice: item.unitPrice ?? 0,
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
      const payload = {
        name: values.name?.trim(),
        sku: values.sku?.trim(),
        unit:
          typeof unitRaw === "string" ? unitRaw.trim() || null : unitRaw || null,
        unitPrice: values.unitPrice ?? 0,
        reorderLevel: values.reorderLevel ?? null,
        productCategoryId: values.productCategoryId || null,
        description: values.description?.trim() || null,
        isActive: values.isActive !== false,
      };

      if (isEdit) {
        await updateInventoryItem({ id, ...payload }).unwrap();
        notify("success", { message: "Inventory item updated" });
        navigate(`${base}/${id}`);
      } else {
        const created = await createInventoryItem(payload).unwrap();
        notify("success", {
          message: "Inventory item created",
          description:
            "You can add serial numbers and stock on the next screen.",
        });
        navigate(`${base}/${created.data.id}`);
      }
    } catch (err) {
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isEdit && loadingItem) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Inventory Item"
          subtitle="Loading..."
          roleTag="Inventory"
          backPath={base}
        >
          <PageLoading tip="Loading item…" />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={isEdit ? "Edit Inventory Item" : "New Inventory Item"}
        subtitle={isEdit ? item?.name : "Add a new catalog item"}
        roleTag="Inventory"
        backPath={
          isEdit ? `${base}/${id}` : base
        }
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{ unitPrice: 0, isActive: true, unit: "pcs" }}
        >
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="name"
                label="Item Name"
                rules={[{ required: true, message: "Enter item name" }]}
              >
                <Input placeholder="e.g. Copper cable 1.5mm" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="sku"
                label="SKU"
                rules={[{ required: true, message: "SKU is required" }]}
              >
                <Input placeholder="INV-001" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="unit"
                label="Unit"
                extra="Unit of measure for stock counts (e.g. pcs, box, kg)"
              >
                <AutoComplete
                  options={UNIT_OPTIONS}
                  placeholder="pcs / box / kg"
                  filterOption={(input, option) =>
                    (option?.value ?? "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="unitPrice"
                label="Price per unit"
                extra="Catalog price for one unit"
              >
                <InputNumber min={0} step={0.01} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="reorderLevel"
                label="Reorder Level"
                extra="Low-stock warning when quantity falls below this"
              >
                <InputNumber min={0} step={1} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="productCategoryId" label="Category">
                <Select
                  allowClear
                  placeholder="Select category"
                  options={categoryOptions}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="isActive" label="Active" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="description" label="Description">
                <TextArea rows={4} placeholder="Optional item details" />
              </Form.Item>
            </Col>
          </Row>

          <Space>
            <Button
              type="primary"
              htmlType="submit"
              loading={creating || updating}
              style={{ background: BRAND, borderColor: BRAND }}
            >
              {isEdit ? "Save Changes" : "Create Item"}
            </Button>
            <Button onClick={() => navigate(-1)}>Cancel</Button>
          </Space>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
