import React, { useEffect, useState } from "react";
import {
  Modal,
  Form,
  Input,
  Select,
  Row,
  Col,
  Typography,
  Space,
} from "antd";
import {
  useCreateCustomerMutation,
  useGetCustomerCategoryOptionsQuery,
  useGetCustomerTypeOptionsQuery,
  useGetProductCategoryOptionsQuery,
} from "@redux/api/customerApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text } = Typography;
const INDIAN_MOBILE = /^[6-9]\d{9}$/;

const normalizeMobile = (value) => {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length <= 10) return digits;
  return digits.slice(-10);
};

/**
 * Compact create-customer form for quote (and similar) pickers.
 * Creates via the same API as full onboarding, then returns the new customer.
 */
export default function QuickCreateCustomerModal({
  open,
  onCancel,
  onCreated,
  initialCompanyName = "",
}) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [selectedTypeId, setSelectedTypeId] = useState(null);
  const [allowsProductCategory, setAllowsProductCategory] = useState(false);

  const { data: categoryOptions, isLoading: isCatLoading } =
    useGetCustomerCategoryOptionsQuery(undefined, { skip: !open });
  const { data: typeOptions, isLoading: isTypeLoading } =
    useGetCustomerTypeOptionsQuery(undefined, { skip: !open });
  const { data: productCatOptions, isLoading: isProdCatLoading } =
    useGetProductCategoryOptionsQuery(undefined, {
      skip: !open || !allowsProductCategory,
    });
  const [createCustomer, { isLoading: creating }] =
    useCreateCustomerMutation();

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      companyName: initialCompanyName || undefined,
      isActive: true,
    });
  }, [open, initialCompanyName, form]);

  useEffect(() => {
    if (!selectedTypeId || !typeOptions?.data) {
      setAllowsProductCategory(false);
      return;
    }
    const type = typeOptions.data.find((t) => t.id === selectedTypeId);
    setAllowsProductCategory(Boolean(type?.allowsProductCategory));
    if (!type?.allowsProductCategory) {
      form.setFieldValue("productCategoryIds", undefined);
    }
  }, [selectedTypeId, typeOptions, form]);

  const handleCancel = () => {
    form.resetFields();
    setSelectedTypeId(null);
    setAllowsProductCategory(false);
    onCancel?.();
  };

  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      const formData = new FormData();
      formData.append("companyName", values.companyName.trim());
      formData.append("pocName", values.pocName.trim());
      formData.append("pocEmail", values.pocEmail.toLowerCase().trim());
      if (values.pocPhone?.trim()) {
        formData.append("pocPhone", values.pocPhone.trim());
      }
      formData.append("city", values.city.trim());
      formData.append("categoryId", values.categoryId);
      formData.append("customerTypeId", values.customerTypeId);
      formData.append("isActive", "true");
      if (values.address?.trim()) {
        formData.append("address", values.address.trim());
      }
      if (values.gstNumber?.trim()) {
        formData.append("gstNumber", values.gstNumber.trim().toUpperCase());
      }
      if (values.secondaryPocName?.trim()) {
        formData.append("secondaryPocName", values.secondaryPocName.trim());
      }
      if (values.secondaryPocPhone?.trim()) {
        formData.append("secondaryPocPhone", values.secondaryPocPhone.trim());
      }
      if (values.secondaryPocEmail?.trim()) {
        formData.append(
          "secondaryPocEmail",
          values.secondaryPocEmail.toLowerCase().trim(),
        );
      }
      if (allowsProductCategory && values.productCategoryIds?.length) {
        values.productCategoryIds.forEach((id) =>
          formData.append("productCategoryIds[]", id),
        );
      }

      const res = await createCustomer(formData).unwrap();
      const customer = res?.data ?? res;
      notify("success", {
        message: "Customer created",
        description: `${values.companyName} is ready to use on this quote.`,
      });
      form.resetFields();
      setSelectedTypeId(null);
      setAllowsProductCategory(false);
      onCreated?.(customer);
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Could not create customer",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Modal
      title="Add customer"
      open={open}
      onCancel={handleCancel}
      onOk={handleOk}
      okText="Create & select"
      confirmLoading={creating}
      destroyOnClose
      width={720}
      styles={{ body: { maxHeight: "70vh", overflowY: "auto" } }}
    >
      <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
        Quick add for quotes. You can complete GST docs and other details later
        from Customers.
      </Text>
      <Form form={form} layout="vertical" requiredMark="optional">
        <Row gutter={12}>
          <Col xs={24} md={14}>
            <Form.Item
              name="companyName"
              label="Company name"
              rules={[{ required: true, message: "Enter company name" }]}
            >
              <Input placeholder="e.g. Acme Corp" autoFocus />
            </Form.Item>
          </Col>
          <Col xs={24} md={10}>
            <Form.Item
              name="city"
              label="City"
              rules={[{ required: true, message: "Enter city" }]}
            >
              <Input placeholder="e.g. Pune" />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item name="address" label="Address">
              <Input.TextArea rows={2} placeholder="Billing address (optional)" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="pocName"
              label="Contact person"
              rules={[{ required: true, message: "Enter contact name" }]}
            >
              <Input placeholder="e.g. Priya Sharma" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="pocEmail"
              label="Email"
              rules={[
                { required: true, message: "Enter email" },
                { type: "email", message: "Invalid email" },
              ]}
            >
              <Input placeholder="poc@company.com" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="pocPhone"
              label="Primary phone (optional)"
              getValueFromEvent={(e) => normalizeMobile(e?.target?.value)}
              rules={[
                {
                  validator(_, value) {
                    const text = String(value ?? "").trim();
                    if (!text) return Promise.resolve();
                    if (!INDIAN_MOBILE.test(text)) {
                      return Promise.reject(
                        new Error("Enter a valid 10-digit Indian mobile"),
                      );
                    }
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <Input addonBefore="+91" placeholder="Optional" />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Text strong>Secondary contact (optional)</Text>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="secondaryPocName"
              label="Contact person name"
              dependencies={["secondaryPocPhone", "secondaryPocEmail"]}
              rules={[
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (
                      (getFieldValue("secondaryPocPhone") ||
                        getFieldValue("secondaryPocEmail")) &&
                      !String(value ?? "").trim()
                    ) {
                      return Promise.reject(
                        new Error("Enter the secondary contact name"),
                      );
                    }
                    return Promise.resolve();
                  },
                }),
              ]}
            >
              <Input placeholder="e.g. Rahul Sharma" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="secondaryPocPhone"
              label="Secondary phone"
              getValueFromEvent={(e) => normalizeMobile(e?.target?.value)}
              rules={[
                {
                  validator(_, value) {
                    const text = String(value ?? "").trim();
                    if (!text) return Promise.resolve();
                    if (!INDIAN_MOBILE.test(text)) {
                      return Promise.reject(
                        new Error("Enter a valid 10-digit Indian mobile"),
                      );
                    }
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <Input addonBefore="+91" placeholder="Optional" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="secondaryPocEmail"
              label="Secondary email"
              rules={[{ type: "email", message: "Invalid email" }]}
            >
              <Input placeholder="Optional" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="gstNumber" label="GSTIN">
              <Input placeholder="Optional" maxLength={15} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="categoryId"
              label="Customer category"
              rules={[{ required: true, message: "Select category" }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                loading={isCatLoading}
                placeholder="Select category"
                options={(categoryOptions?.data ?? []).map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="customerTypeId"
              label="Customer type"
              rules={[{ required: true, message: "Select type" }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                loading={isTypeLoading}
                placeholder="Select type"
                options={(typeOptions?.data ?? []).map((t) => ({
                  value: t.id,
                  label: t.name,
                }))}
                onChange={(id) => setSelectedTypeId(id)}
              />
            </Form.Item>
          </Col>
          {allowsProductCategory ? (
            <Col span={24}>
              <Form.Item name="productCategoryIds" label="Product categories">
                <Select
                  mode="multiple"
                  showSearch
                  optionFilterProp="label"
                  loading={isProdCatLoading}
                  placeholder="Optional"
                  options={(productCatOptions?.data ?? []).map((p) => ({
                    value: p.id,
                    label: p.name,
                  }))}
                />
              </Form.Item>
            </Col>
          ) : null}
        </Row>
        <Space />
      </Form>
    </Modal>
  );
}
