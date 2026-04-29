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
  Tag,
} from "antd";
import { UploadOutlined, SaveOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import {
  useGetWarrantyByIdQuery,
  useUpdateWarrantyMutation,
} from "@redux/api/warrantyApi";
import GstDownloadButton from "@components/GstDownloadButton";

const { Title, Text } = Typography;
const STATUS_COLOR = { ACTIVE: "green", EXPIRED: "orange", VOID: "red" };

export default function WarrantyEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const notify = useNotifier();

  // use ticketPage/ticketLimit=1/1 — we only need warranty data here, not tickets
  const { data: response, isFetching } = useGetWarrantyByIdQuery(
    { id, ticketPage: 1, ticketLimit: 1 },
    { skip: !id },
  );

  const [updateWarranty, { isLoading: isUpdating }] =
    useUpdateWarrantyMutation();

  // warranty is now nested under response.data.warranty
  const warranty = response?.data?.warranty;

  useEffect(() => {
    if (warranty) {
      form.setFieldsValue({
        startDate: warranty.startDate ? dayjs(warranty.startDate) : null,
        periodYears: warranty.periodYears,
        periodMonths: warranty.periodMonths,
        status: warranty.status,
        description: warranty.description || "",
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

    if (values.invoiceFile?.fileList?.length) {
      const fileObj = values.invoiceFile.fileList[0];
      const file = fileObj.originFileObj || fileObj;
      if (file instanceof File) formData.append("invoiceDocument", file);
    }

    try {
      await updateWarranty({ id, formData }).unwrap();
      notify("success", { message: "Warranty Updated Successfully" });
      navigate(`/super-admin/warranty/${id}`);
    } catch (err) {
      notify("error", {
        message: "Update Failed",
        description: err?.data?.message || "Check your inputs and try again",
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Edit Warranty"
        subtitle="Modify warranty details and upload invoice documents"
        backPath="/super-admin/warranty"
      >
        <Card
          loading={isFetching}
          style={{ borderRadius: 16, marginBottom: 16 }}
        >
          {/* ── Read-only identity block — clearly labelled as non-editable ── */}
          <Title level={5} style={{ marginBottom: 12 }}>
            Warranty Identity
          </Title>
          <Descriptions
            bordered
            size="small"
            column={{ xs: 1, sm: 2, md: 3 }}
            style={{ marginBottom: 4 }}
          >
            <Descriptions.Item label="Warranty No">
              <Text strong style={{ color: "#701a40" }}>
                {warranty?.warrantyNo}
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Serial Number">
              <Text copyable>{warranty?.serialNumber}</Text>
            </Descriptions.Item>
            <Descriptions.Item label="Current Status">
              <Tag color={STATUS_COLOR[warranty?.status]}>
                {warranty?.status}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Customer">
              {warranty?.customer?.companyName}{" "}
              <Text type="secondary" style={{ fontSize: 12 }}>
                ({warranty?.customer?.customerId})
              </Text>
            </Descriptions.Item>
            <Descriptions.Item label="Product Category">
              {warranty?.productCategory?.name}
            </Descriptions.Item>
            <Descriptions.Item label="Expires At">
              {warranty?.expiresAt
                ? dayjs(warranty.expiresAt).format("DD-MMM-YYYY")
                : "—"}
            </Descriptions.Item>
          </Descriptions>
          <Text type="secondary" style={{ fontSize: 12 }}>
            * Customer, serial number and category cannot be changed after
            creation.
          </Text>
        </Card>

        {/* ── Editable fields only ── */}
        <Card style={{ borderRadius: 16 }}>
          <Form form={form} layout="vertical" onFinish={onFinish} size="large">
            <Title level={5}>Edit Details</Title>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="startDate"
                  label="Warranty Start Date"
                  rules={[
                    { required: true, message: "Start date is required" },
                  ]}
                >
                  <DatePicker style={{ width: "100%" }} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="status" label="Warranty Status">
                  <Select
                    options={[
                      { label: "Active", value: "ACTIVE" },
                      { label: "Expired", value: "EXPIRED" },
                      { label: "Void", value: "VOID" },
                    ]}
                  />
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
                    warranty?.invoiceUrl
                      ? "Replace Invoice Document"
                      : "Upload Invoice Document"
                  }
                  valuePropName="fileList"
                  getValueFromEvent={(e) => e?.fileList}
                  extra={
                    warranty?.invoiceUrl && (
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
                      {warranty?.invoiceUrl
                        ? "Replace Invoice"
                        : "Upload Invoice (PDF/Image)"}
                    </Button>
                  </Upload>
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Space style={{ width: "100%", justifyContent: "flex-end" }}>
              <Button onClick={() => navigate(`/super-admin/warranty/${id}`)}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isUpdating}
                icon={<SaveOutlined />}
                style={{ background: "#701a40", border: "none" }}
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
