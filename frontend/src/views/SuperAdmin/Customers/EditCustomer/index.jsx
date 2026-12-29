import React, { useEffect, useState } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Row,
  Col,
  Typography,
  Select,
  Upload,
  Divider,
  Space,
  Switch,
  Spin,
  Flex,
  Alert,
} from "antd";
import {
  InboxOutlined,
  SaveOutlined,
  InfoCircleOutlined,
  UserOutlined,
  SettingOutlined,
  FileProtectOutlined,
  DownloadOutlined,
  EyeOutlined,
  GlobalOutlined,
  AppstoreOutlined,
  TagsOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetCustomerQuery,
  useUpdateCustomerMutation,
  useGetCustomerCategoryOptionsQuery,
  useGetCustomerTypeOptionsQuery,
  useGetProductCategoryOptionsQuery,
} from "@redux/api/customerApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import Services from "@services/index";
import { customerBasePath } from "@helpers/portalPaths";

const { Text } = Typography;
const PRIMARY_COLOR = "#701a40";
const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB
const INDIAN_MOBILE = /^[6-9]\d{9}$/;

const normalizeMobile = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length <= 10) return digits;
  return digits.slice(-10);
};

const optionalMobileRules = [
  ({ getFieldValue: _getFieldValue }) => ({
    validator(_, value) {
      const text = String(value ?? "").trim();
      if (!text) return Promise.resolve();
      if (!INDIAN_MOBILE.test(text)) {
        return Promise.reject(
          new Error("Enter a valid 10-digit Indian mobile number"),
        );
      }
      return Promise.resolve();
    },
  }),
];

const secondaryContactNameRule = ({ getFieldValue }) => ({
  validator(_, value) {
    const name = String(value ?? "").trim();
    const hasSecondaryDetails = Boolean(
      getFieldValue("secondaryPocPhone") ||
        getFieldValue("secondaryPocEmail"),
    );
    if (hasSecondaryDetails && !name) {
      return Promise.reject(new Error("Enter the secondary contact name"));
    }
    if (name && name.length < 2) {
      return Promise.reject(new Error("Name must be at least 2 characters"));
    }
    return Promise.resolve();
  },
});

export default function EditCustomer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = customerBasePath(pathname);
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [isDownloading, setIsDownloading] = useState(false);

  // Track CustomerType selection for conditional product categories
  const [selectedTypeId, setSelectedTypeId] = useState(null);
  const [allowsProductCategory, setAllowsProductCategory] = useState(false);
  const [initializedType, setInitializedType] = useState(false);

  // ─── API hooks ─────────────────────────────────────────────────────────────
  const { data: customerRes, isLoading: isFetching } = useGetCustomerQuery(id);
  const { data: categoryOptions } = useGetCustomerCategoryOptionsQuery();
  const { data: typeOptions } = useGetCustomerTypeOptionsQuery();
  const { data: productCatOptions, isLoading: isProdCatLoading } =
    useGetProductCategoryOptionsQuery(undefined, {
      skip: !allowsProductCategory,
    });
  const [updateCustomer, { isLoading: isUpdating }] =
    useUpdateCustomerMutation();

  const customerData = customerRes?.data;
  const currentFilePath = customerData?.gstImageUrl;
  const fileName =
    currentFilePath?.replace(/\\/g, "/").split("/").pop() || null;
  const isPdf = fileName?.toLowerCase().endsWith(".pdf");

  // ─── Seed form when data arrives ──────────────────────────────────────────
  useEffect(() => {
    if (!customerData) return;

    // Set allowsProductCategory from the existing customerType
    const existingAllows = !!customerData.customerType?.allowsProductCategory;
    setAllowsProductCategory(existingAllows);
    setSelectedTypeId(customerData.customerTypeId);
    setInitializedType(true);

    form.setFieldsValue({
      companyName: customerData.companyName,
      pocName: customerData.pocName,
      pocPhone: customerData.pocPhone || undefined,
      pocEmail: customerData.pocEmail,
      secondaryPocName: customerData.secondaryPocName || undefined,
      secondaryPocPhone: customerData.secondaryPocPhone || undefined,
      secondaryPocEmail: customerData.secondaryPocEmail || undefined,
      city: customerData.city,
      address: customerData.address,
      gmapLink: customerData.gmapLink,
      gstNumber: customerData.gstNumber,
      categoryId: customerData.categoryId,
      customerTypeId: customerData.customerTypeId,
      isActive: !!customerData.isActive,
      portalEnabled: !!customerData.portalEnabled,
      productCategoryIds:
        customerData.productCategories?.map((p) => p.id) ?? [],
    });
  }, [customerData, form]);

  // ─── React to CustomerType change ─────────────────────────────────────────
  useEffect(() => {
    if (!initializedType || !selectedTypeId || !typeOptions?.data) return;
    const type = typeOptions.data.find((t) => t.id === selectedTypeId);
    const allows = !!type?.allowsProductCategory;
    setAllowsProductCategory(allows);
    // If switching away from a type that allowed, clear product categories
    if (!allows) form.setFieldValue("productCategoryIds", []);
  }, [selectedTypeId, typeOptions, initializedType, form]);

  // ─── Download existing GST file ────────────────────────────────────────────
  const handleDownload = async () => {
    if (!fileName) return;
    setIsDownloading(true);
    try {
      const blob = await Services.downloadFile({
        type: "gst",
        filename: fileName,
      });
      const url = URL.createObjectURL(blob);
      if (isPdf) {
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      notify("error", {
        message: "Download Failed",
        description: "Could not fetch document.",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  // ─── Submit ───────────────────────────────────────────────────────────────
  const onFinish = async (values) => {
    const formData = new FormData();

    // Scalar text fields (only append if present — PATCH semantics)
    const textFields = [
      "companyName",
      "pocName",
      "pocPhone",
      "secondaryPocName",
      "secondaryPocPhone",
      "secondaryPocEmail",
      "pocEmail",
      "city",
      "address",
      "gstNumber",
      "categoryId",
      "customerTypeId",
      "gmapLink",
    ];
    const clearableContactFields = new Set([
      "pocPhone",
      "secondaryPocName",
      "secondaryPocPhone",
      "secondaryPocEmail",
      "gstNumber",
    ]);
    textFields.forEach((field) => {
      if (values[field] !== undefined && values[field] !== null) {
        const value = String(values[field]).trim();
        if (value || clearableContactFields.has(field)) {
          formData.append(field, value);
        }
      }
    });

    // Booleans — must send as strings for multipart
    formData.append("isActive", values.isActive !== false ? "true" : "false");
    if (values.portalEnabled !== undefined) {
      formData.append(
        "portalEnabled",
        values.portalEnabled ? "true" : "false",
      );
    }

    // Product categories — only append if there are items to send
    // This handles set semantics: existing items are replaced, or cleared if array is empty
    if (allowsProductCategory && values.productCategoryIds?.length) {
      values.productCategoryIds.forEach((pcId) =>
        formData.append("productCategoryIds[]", pcId),
      );
    }
    // If allowsProductCategory is false or array is empty, don't append anything
    // The server will interpret missing field as "no changes to product categories"

    // New GST file (if user uploaded one)
    const file = values.gstImageUrl?.fileList?.[0]?.originFileObj;
    if (file) formData.append("gstDocument", file);

    try {
      await updateCustomer({ id, formData }).unwrap();
      notify("success", {
        message: "Success",
        description: "Customer updated successfully",
      });
      navigate(base);
    } catch (err) {
      notify("error", {
        message: "Update Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isFetching) {
    return (
      <AppLayout>
        <Flex align="center" justify="center" style={{ minHeight: "60vh" }}>
          <Spin size="large" />
        </Flex>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title="Edit Customer"
        subtitle={`Updating: ${customerData?.companyName || "…"}`}
        backPath={base}
      >
        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <Row gutter={[24, 24]}>
            {/* ── Left: Core Info ─────────────────────────────────────── */}
            <Col xs={24} lg={16}>
              <Flex vertical gap={24}>
                {/* Company Details */}
                <Card
                  title={
                    <Space>
                      <InfoCircleOutlined /> Company Details
                    </Space>
                  }
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="companyName"
                        label="Company Name"
                        rules={[{ required: true }]}
                      >
                        <Input />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="city"
                        label="City"
                        rules={[{ required: true }]}
                      >
                        <Input />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="address" label="Office Address">
                        <Input.TextArea rows={2} />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="gmapLink" label="Google Maps Link">
                        <Input
                          prefix={<GlobalOutlined />}
                          placeholder="https://maps.google.com/…"
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                {/* Contact Person */}
                <Card
                  title={<Space><UserOutlined /> Primary Contact</Space>}
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Row gutter={16}>
                    <Col span={24}>
                      <Form.Item
                        name="pocName"
                        label="POC Name"
                        rules={[{ required: true }]}
                      >
                        <Input />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        name="pocPhone"
                        label="Phone number (optional)"
                        rules={optionalMobileRules}
                        getValueFromEvent={(e) => normalizeMobile(e?.target?.value)}
                      >
                        <Input addonBefore="+91" placeholder="Optional" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        name="pocEmail"
                        label="Email address"
                        rules={[{ required: true, type: "email" }]}
                      >
                        <Input />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                <Card
                  title={<Space><UserOutlined /> Secondary Contact (optional)</Space>}
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Row gutter={16}>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        name="secondaryPocName"
                        label="Contact person name"
                        dependencies={["secondaryPocPhone", "secondaryPocEmail"]}
                        rules={[secondaryContactNameRule]}
                      >
                        <Input placeholder="e.g. Priya Shah" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        name="secondaryPocPhone"
                        label="Phone number"
                        rules={optionalMobileRules}
                        getValueFromEvent={(e) => normalizeMobile(e?.target?.value)}
                      >
                        <Input addonBefore="+91" placeholder="Optional" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        name="secondaryPocEmail"
                        label="Email address"
                        rules={[{ type: "email" }]}
                      >
                        <Input placeholder="Optional" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
              </Flex>
            </Col>

            {/* ── Right: Status & Compliance ────────────────────────── */}
            <Col xs={24} lg={8}>
              <Flex vertical gap={24}>
                {/* Settings */}
                <Card
                  title={
                    <Space>
                      <SettingOutlined /> Settings
                    </Space>
                  }
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Form.Item
                    name="categoryId"
                    label="Customer Category"
                    rules={[{ required: true }]}
                  >
                    <Select
                      options={categoryOptions?.data?.map((c) => ({
                        label: c.name,
                        value: c.id,
                      }))}
                    />
                  </Form.Item>

                  <Form.Item
                    name="customerTypeId"
                    label="Customer Type"
                    rules={[{ required: true }]}
                    extra="Changing this may clear product categories"
                  >
                    <Select
                      options={typeOptions?.data?.map((t) => ({
                        label: t.name,
                        value: t.id,
                      }))}
                      onChange={(v) => setSelectedTypeId(v)}
                    />
                  </Form.Item>

                  {/* Conditional: Product Categories */}
                  {allowsProductCategory && (
                    <Form.Item
                      name="productCategoryIds"
                      label={
                        <Space>
                          <TagsOutlined /> Product Categories
                        </Space>
                      }
                    >
                      <Select
                        mode="multiple"
                        placeholder="Select product categories"
                        loading={isProdCatLoading}
                        options={productCatOptions?.data?.map((p) => ({
                          label: p.name,
                          value: p.id,
                        }))}
                        allowClear
                      />
                    </Form.Item>
                  )}

                  {!allowsProductCategory && selectedTypeId && (
                    <Alert
                      type="warning"
                      showIcon
                      message="This type does not support product categories. Existing links will be cleared on save."
                      style={{ fontSize: 12, marginBottom: 16 }}
                    />
                  )}

                  <Divider />

                  <Form.Item
                    name="isActive"
                    label="Status"
                    valuePropName="checked"
                    extra="Inactive customers are hidden from search and cannot be linked to new tickets or quotations."
                  >
                    <Switch
                      checkedChildren="Active"
                      unCheckedChildren="Disabled"
                    />
                  </Form.Item>
                  <Form.Item
                    name="portalEnabled"
                    label="Customer portal"
                    valuePropName="checked"
                    extra="Enable to let the customer use their share link to view open support tickets and create requests."
                  >
                    <Switch
                      checkedChildren={<GlobalOutlined />}
                      unCheckedChildren="Off"
                    />
                  </Form.Item>
                </Card>

                {/* Compliance */}
                <Card
                  title={
                    <Space>
                      <FileProtectOutlined /> Compliance
                    </Space>
                  }
                  style={{ borderRadius: 12 }}
                >
                  <Form.Item name="gstNumber" label="GST Number">
                    <Input placeholder="Enter GSTIN" />
                  </Form.Item>

                  <Form.Item name="gstImageUrl" label="Update GST Certificate">
                    <Upload.Dragger
                      maxCount={1}
                      accept=".pdf,.jpg,.jpeg,.png"
                      beforeUpload={(file) => {
                        if (file.size > MAX_FILE_SIZE) {
                          notify("error", {
                            message: "File too large (max 2 MB)",
                          });
                          return Upload.LIST_IGNORE;
                        }
                        return false;
                      }}
                    >
                      <p className="ant-upload-drag-icon">
                        <InboxOutlined style={{ color: PRIMARY_COLOR }} />
                      </p>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Replace current file (Optional)
                      </Text>
                    </Upload.Dragger>
                  </Form.Item>

                  {/* Current file preview */}
                  {fileName && (
                    <Flex
                      vertical
                      gap={8}
                      style={{
                        marginTop: 12,
                        padding: 12,
                        background: "#fafafa",
                        borderRadius: 8,
                        border: "1px solid #f0f0f0",
                      }}
                    >
                      <Text strong style={{ fontSize: 12 }}>
                        Current File:
                      </Text>
                      <Flex align="center" gap={8}>
                        <FileProtectOutlined
                          style={{
                            color: isPdf ? "#ff4d4f" : "#1677ff",
                            fontSize: 16,
                          }}
                        />
                        <Text ellipsis style={{ flex: 1, fontSize: 12 }}>
                          {fileName}
                        </Text>
                        <Button
                          type="link"
                          size="small"
                          loading={isDownloading}
                          icon={isPdf ? <DownloadOutlined /> : <EyeOutlined />}
                          onClick={handleDownload}
                        />
                      </Flex>
                    </Flex>
                  )}
                </Card>
              </Flex>
            </Col>
          </Row>

          <Divider />
          <Flex justify="flex-end" gap="middle" style={{ paddingBottom: 40 }}>
            <Button
              size="large"
              onClick={() => navigate(base)}
            >
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              loading={isUpdating}
              icon={<SaveOutlined />}
              style={{ background: PRIMARY_COLOR, borderColor: PRIMARY_COLOR }}
            >
              Save Changes
            </Button>
          </Flex>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
