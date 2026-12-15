import React, { useState, useEffect } from "react";
import {
  InboxOutlined,
  PlusOutlined,
  InfoCircleOutlined,
  UserOutlined,
  FileProtectOutlined,
    AppstoreOutlined,
    EnvironmentOutlined,
    TagsOutlined,
    GlobalOutlined,
} from "@ant-design/icons";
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
  Flex,
  Alert,
  Switch,
} from "antd";
import { useNavigate, useLocation } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useCreateCustomerMutation,
  useGetCustomerCategoryOptionsQuery,
  useGetCustomerTypeOptionsQuery,
  useGetProductCategoryOptionsQuery,
} from "@redux/api/customerApi";
import { useNotifier } from "@components/NotificationProvider";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { customerBasePath, portalHomePath } from "@helpers/portalPaths";
import Helpers from "@helpers/common";

const { Text } = Typography;
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB
const PRIMARY_COLOR = "#701a40";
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

export default function CreateCustomer() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { can } = useModulePermission();
  const returnPath = can(MODULE.CUSTOMERS, "view")
    ? customerBasePath(pathname)
    : portalHomePath(pathname);
  const notify = useNotifier();
  const [form] = Form.useForm();

  // Track selected CustomerType to conditionally show product categories
  const [selectedTypeId, setSelectedTypeId] = useState(null);
  const [allowsProductCategory, setAllowsProductCategory] = useState(false);

  // ─── API hooks ────────────────────────────────────────────────────────────
  const { data: categoryOptions, isLoading: isCatLoading } =
    useGetCustomerCategoryOptionsQuery();
  const { data: typeOptions, isLoading: isTypeLoading } =
    useGetCustomerTypeOptionsQuery();
  const { data: productCatOptions, isLoading: isProdCatLoading } =
    useGetProductCategoryOptionsQuery(undefined, {
      skip: !allowsProductCategory,
    });
  const [createCustomer, { isLoading: isCreating }] =
    useCreateCustomerMutation();

  // Derive allowsProductCategory from selected type option
  useEffect(() => {
    if (!selectedTypeId || !typeOptions?.data) {
      setAllowsProductCategory(false);
      return;
    }
    const type = typeOptions.data.find((t) => t.id === selectedTypeId);
    setAllowsProductCategory(!!type?.allowsProductCategory);
    // Clear product categories if type no longer allows them
    if (!type?.allowsProductCategory) {
      form.setFieldValue("productCategoryIds", undefined);
    }
  }, [selectedTypeId, typeOptions, form]);

  // ─── Submit ───────────────────────────────────────────────────────────────
  const onFinish = async (values) => {
    const formData = new FormData();

    // Required text fields
    formData.append("companyName", values.companyName);
    formData.append("pocName", values.pocName);
    if (values.pocPhone?.trim()) {
      formData.append("pocPhone", values.pocPhone.trim());
    }
    if (values.secondaryPocName?.trim()) {
      formData.append("secondaryPocName", values.secondaryPocName.trim());
    }
    if (values.secondaryPocPhone?.trim()) {
      formData.append("secondaryPocPhone", values.secondaryPocPhone.trim());
    }
    if (values.secondaryPocEmail?.trim()) {
      formData.append("secondaryPocEmail", values.secondaryPocEmail.toLowerCase().trim());
    }
    formData.append("pocEmail", values.pocEmail.toLowerCase().trim());
    formData.append("city", values.city);
    formData.append("categoryId", values.categoryId);
    formData.append("customerTypeId", values.customerTypeId);
    formData.append("isActive", values.isActive !== false ? "true" : "false");
    formData.append(
      "portalEnabled",
      values.portalEnabled ? "true" : "false",
    );

    // Optional text fields
    if (values.address) formData.append("address", values.address);
    if (values.gstNumber) formData.append("gstNumber", values.gstNumber);
    if (values.gmapLink) formData.append("gmapLink", values.gmapLink);

    // Product categories (multi-value)
    if (allowsProductCategory && values.productCategoryIds?.length) {
      values.productCategoryIds.forEach((id) =>
        formData.append("productCategoryIds[]", id),
      );
    }

    // GST file
    const file =
      values.gstDocument?.file?.originFileObj || values.gstDocument?.file;
    if (file) formData.append("gstDocument", file);

    try {
      await createCustomer(formData).unwrap();
      notify("success", {
        message: "Onboarding Successful",
        description: `${values.companyName} has been added to the system.`,
      });
      navigate(returnPath);
    } catch (err) {
      notify("error", {
        message: "Onboarding Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Onboard Customer"
        subtitle="Register a new organization and primary contact"
        backPath={returnPath}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          size="large"
          initialValues={{
            isActive: true,
            portalEnabled: false,
          }}
        >
          <Row gutter={[24, 24]}>
            {/* ── Left: Main Content ──────────────────────────────────── */}
            <Col xs={24} lg={16}>
              <Flex vertical gap={24}>
                {/* Organization Details */}
                <Card
                  title={
                    <Space>
                      <InfoCircleOutlined /> Organization Details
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
                        rules={[
                          { required: true, message: "Enter company name" },
                        ]}
                      >
                        <Input placeholder="e.g. Acme Corp" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="city"
                        label="City"
                        rules={[{ required: true, message: "Enter city" }]}
                      >
                        <Input placeholder="e.g. Pune" />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="address" label="Office Address">
                        <Input.TextArea
                          placeholder="Full physical address"
                          rows={2}
                        />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item
                        name="gmapLink"
                        label="Google Maps Link"
                        rules={[{ type: "url", message: "Enter a valid URL" }]}
                      >
                        <Input
                          prefix={<EnvironmentOutlined />}
                          placeholder="https://goo.gl/maps/..."
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                {/* Point of Contact */}
                <Card
                  title={
                    <Space>
                      <UserOutlined /> Primary Point of Contact
                    </Space>
                  }
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Row gutter={16}>
                    <Col span={24}>
                      <Form.Item
                        name="pocName"
                        label="Contact Person Name"
                        rules={[{ required: true, message: "Enter POC name" }]}
                      >
                        <Input placeholder="e.g. John Doe" />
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
                        rules={[
                          { required: true, message: "Required" },
                          { type: "email", message: "Invalid email" },
                        ]}
                      >
                        <Input placeholder="poc@company.com" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                <Card
                  title={
                    <Space>
                      <UserOutlined /> Secondary Contact (optional)
                    </Space>
                  }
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
                        rules={[{ type: "email", message: "Invalid email" }]}
                      >
                        <Input placeholder="Optional" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
              </Flex>
            </Col>

            {/* ── Right: Sidebar ──────────────────────────────────────── */}
            <Col xs={24} lg={8}>
              <Flex vertical gap={24}>
                {/* Classification */}
                <Card
                  title={
                    <Space>
                      <AppstoreOutlined /> Classification
                    </Space>
                  }
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Form.Item
                    name="categoryId"
                    label="Customer Category"
                    rules={[
                      { required: true, message: "Please select a category" },
                    ]}
                  >
                    <Select
                      placeholder="Choose Category"
                      loading={isCatLoading}
                      options={categoryOptions?.data?.map((c) => ({
                        label: c.name,
                        value: c.id,
                      }))}
                    />
                  </Form.Item>

                  <Form.Item
                    name="customerTypeId"
                    label="Customer Type"
                    rules={[
                      {
                        required: true,
                        message: "Please select a customer type",
                      },
                    ]}
                    extra="Determines whether product categories apply"
                  >
                    <Select
                      placeholder="Choose Customer Type"
                      loading={isTypeLoading}
                      onChange={(v) => setSelectedTypeId(v)}
                      options={typeOptions?.data?.map((t) => ({
                        label: t.name,
                        value: t.id,
                      }))}
                    />
                  </Form.Item>

                  {/* Conditional: Product Categories */}
                  {allowsProductCategory && (
                    <>
                      <Form.Item
                        name="productCategoryIds"
                        label={
                          <Space>
                            <TagsOutlined /> Product Categories
                          </Space>
                        }
                        extra="Select one or more product categories"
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
                      <Alert
                        type="info"
                        showIcon
                        message="This customer type supports product categories."
                        style={{ fontSize: 12, marginTop: -8, marginBottom: 8 }}
                      />
                    </>
                  )}
                </Card>

                <Card
                  title={
                    <Space>
                      <AppstoreOutlined /> Status
                    </Space>
                  }
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Form.Item
                    name="isActive"
                    label="Customer status"
                    valuePropName="checked"
                    extra="Keep Active so this customer appears in search and can be used on tickets, quotations, and POs."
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
                      <FileProtectOutlined /> Compliance (Optional)
                    </Space>
                  }
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Form.Item
                    name="gstNumber"
                    label="GSTIN"
                    rules={[
                      {
                        pattern:
                          /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
                        message: "Invalid GST format",
                      },
                    ]}
                  >
                    <Input placeholder="27AAPFU0000A1Z5" />
                  </Form.Item>

                  <Form.Item name="gstDocument" label="GST Certificate">
                    <Upload.Dragger
                      maxCount={1}
                      accept=".pdf,.jpg,.jpeg,.png"
                      beforeUpload={(file) => {
                        if (file.size >= MAX_FILE_SIZE) {
                          notify("error", {
                            message: "File must be smaller than 5MB",
                          });
                          return Upload.LIST_IGNORE;
                        }
                        return false; // Prevent auto-upload
                      }}
                    >
                      <p className="ant-upload-drag-icon">
                        <InboxOutlined style={{ color: PRIMARY_COLOR }} />
                      </p>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        Click or drag to upload (PDF/Image, max 5 MB)
                      </Text>
                    </Upload.Dragger>
                  </Form.Item>
                </Card>
              </Flex>
            </Col>
          </Row>

          <Divider />

          <Flex justify="flex-end" gap="middle">
            <Button
              size="large"
              onClick={() => navigate(returnPath)}
            >
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              loading={isCreating}
              icon={<PlusOutlined />}
              style={{
                backgroundColor: PRIMARY_COLOR,
                borderColor: PRIMARY_COLOR,
              }}
            >
              Confirm & Create
            </Button>
          </Flex>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
