import React, { useEffect } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Row,
  Col,
  DatePicker,
  Select,
  Upload,
  Space,
  Divider,
  InputNumber,
  Typography,
  Descriptions,
} from "antd";
import { UploadOutlined, SaveOutlined } from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import StatusTag from "@components/StatusTag";
import { PageLoading, PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import {
  useGetWarrantyByIdQuery,
  useUpdateWarrantyMutation,
} from "@redux/api/warrantyApi";
import GstDownloadButton from "@components/GstDownloadButton";
import ProductSearchSelect from "@components/ProductSearchSelect";
import {
  WARRANTY_STATUS_COLORS,
  WARRANTY_STATUS_OPTIONS,
  computeWarrantyExpiry,
} from "../warrantyUtils";
import { warrantyBasePath } from "@helpers/portalPaths";

const { Title, Text } = Typography;
const BRAND = "var(--brand, #701a40)";

export default function WarrantyEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = warrantyBasePath(pathname);
  const [form] = Form.useForm();
  const notify = useNotifier();

  const { data: response, isFetching, isError } = useGetWarrantyByIdQuery(
    { id, ticketPage: 1, ticketLimit: 1 },
    { skip: !id },
  );

  const [updateWarranty, { isLoading: isUpdating }] =
    useUpdateWarrantyMutation();

  const warranty = response?.data?.warranty;

  useEffect(() => {
    if (warranty) {
      form.setFieldsValue({
        startDate: warranty.startDate ? dayjs(warranty.startDate) : null,
        periodYears: warranty.periodYears,
        periodMonths: warranty.periodMonths,
        status: warranty.status,
        description: warranty.description || "",
        productId: warranty.productId || undefined,
      });
    }
  }, [warranty, form]);

  const onFinish = async (values) => {
    const formData = new FormData();
    formData.append("startDate", values.startDate.toISOString());
    formData.append("periodYears", values.periodYears ?? 0);
    formData.append("periodMonths", values.periodMonths ?? 0);
    if (values.status) formData.append("status", values.status);
    if (values.description)
      formData.append("description", values.description.trim());
    if (values.productId) {
      formData.append("productId", values.productId);
    } else if (warranty.productId && !values.productId) {
      formData.append("productId", "");
    }

    if (values.invoiceFile?.fileList?.length) {
      const fileObj = values.invoiceFile.fileList[0];
      const file = fileObj.originFileObj || fileObj;
      if (file instanceof File) formData.append("invoiceDocument", file);
    }

    try {
      await updateWarranty({ id, formData }).unwrap();
      notify("success", { message: "Warranty Updated Successfully" });
      navigate(`${base}/${id}`);
    } catch (err) {
      notify("error", {
        message: "Update Failed",
        description: err?.data?.message || "Check your inputs and try again",
      });
    }
  };

  if (isFetching && !warranty) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Warranty"
          roleTag="Warranty"
          backPath={id ? `${base}/${id}` : base}
        >
          <PageLoading tip="Loading warranty…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isError || !warranty) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Warranty"
          roleTag="Warranty"
          backPath={base}
        >
          <PageEmpty
            title="Warranty not found"
            actionLabel="Back to list"
            onAction={() => navigate(base)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title="Edit Warranty"
        subtitle={warranty.warrantyNo}
        roleTag="Warranty"
        backPath={`${base}/${id}`}
      >
        <Card style={{ borderRadius: 12, marginBottom: 16 }}>
          <Title level={5} style={{ marginBottom: 12 }}>
            Warranty identity
          </Title>
          <Descriptions
            bordered
            size="small"
            column={{ xs: 1, sm: 2, md: 3 }}
            style={{ marginBottom: 4 }}
          >
            <Descriptions.Item label="Warranty No">
              <Text strong style={{ color: BRAND }}>
                {warranty.warrantyNo}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Serial Number">
              <Text copyable={Boolean(warranty.serialNumber)}>
                {warranty.serialNumber || "—"}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Current Status">
              <StatusTag
                status={warranty.status}
                colors={WARRANTY_STATUS_COLORS}
              />
            </Descriptions.Item>
            <Descriptions.Item label="Customer">
              {warranty.customer?.companyName || "—"}{" "}
              <Text type="secondary" style={{ fontSize: 12 }}>
                ({warranty.customer?.customerId || "—"})
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Product Category">
              {warranty.productCategory?.name || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Expires At">
              {warranty.expiresAt
                ? dayjs(warranty.expiresAt).format("DD-MMM-YYYY")
                : "—"}
            </Descriptions.Item>
          </Descriptions>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Customer and serial number cannot be changed after creation.
            Catalog product can be updated below.
          </Text>
        </Card>

        <Card style={{ borderRadius: 12 }}>
          <Form form={form} layout="vertical" onFinish={onFinish} size="large">
            <Title level={5}>Edit details</Title>
            <Form.Item name="productId" label="Catalog product (optional)">
              <ProductSearchSelect
                initialProduct={
                  warranty.productId
                    ? {
                        id: warranty.productId,
                        name: warranty.product?.name,
                        sku: warranty.product?.sku,
                      }
                    : null
                }
                placeholder="Link a catalog product…"
                onSelect={(_id, product) => {
                  if (!product) {
                    form.setFieldsValue({ productId: undefined });
                    return;
                  }
                  const patch = { productId: product.id };
                  if (product.defaultWarrantyMonths != null) {
                    const total = Number(product.defaultWarrantyMonths);
                    patch.periodYears = Math.floor(total / 12);
                    patch.periodMonths = total % 12;
                  }
                  form.setFieldsValue(patch);
                }}
              />
            </Form.Item>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="startDate"
                  label="Warranty Start Date"
                  rules={[
                    { required: true, message: "Start date is required" },
                  ]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="status"
                  label="Warranty Status"
                  extra="Use Void only to cancel a warranty; Expired is usually derived from the end date."
                >
                  <Select options={WARRANTY_STATUS_OPTIONS} />
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Title level={5}>Duration</Title>
            <Row gutter={16}>
              <Col xs={24} md={8}>
                <Form.Item name="periodYears" label="Period (Years)">
                  <InputNumber min={0} max={20} style={{ width: "100%" }} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="periodMonths" label="Period (Months)">
                  <InputNumber min={0} max={11} style={{ width: "100%" }} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item label="Computed expiry">
                  <Form.Item noStyle shouldUpdate>
                    {() => {
                      const expiry = computeWarrantyExpiry(
                        form.getFieldValue("startDate"),
                        form.getFieldValue("periodYears"),
                        form.getFieldValue("periodMonths"),
                      );
                      return (
                        <Input
                          readOnly
                          value={expiry ? expiry.format("DD-MMM-YYYY") : "—"}
                        />
                      );
                    }}
                  </Form.Item>
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item name="description" label="Notes / Description">
                  <Input.TextArea
                    rows={3}
                    placeholder="Add any additional details..."
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="invoiceFile"
                  label={
                    warranty.invoiceUrl
                      ? "Replace Invoice Document"
                      : "Upload Invoice Document"
                  }
                  valuePropName="fileList"
                  getValueFromEvent={(e) => e?.fileList}
                  extra={
                    warranty.invoiceUrl && (
                      <GstDownloadButton
                        key={warranty.invoiceUrl}
                        storedPath={warranty.invoiceUrl}
                        type="invoice"
                        notify={notify}
                      />
                    )
                  }
                >
                  <Upload
                    beforeUpload={() => false}
                    maxCount={1}
                    accept=".pdf,image/*"
                  >
                    <Button icon={<UploadOutlined />}>
                      {warranty.invoiceUrl
                        ? "Replace Invoice"
                        : "Upload Invoice (PDF/Image)"}
                    </Button>
                  </Upload>
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Space style={{ width: "100%", justifyContent: "flex-end" }}>
              <Button onClick={() => navigate(`${base}/${id}`)}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isUpdating}
                icon={<SaveOutlined />}
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Update Warranty
              </Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
