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
  EnvironmentOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetCustomerQuery,
  useUpdateCustomerMutation,
  useGetCustomerCategoryOptionsQuery,
} from "@redux/api/customerApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import Services from "@services/index";

const { Text } = Typography;
const PRIMARY_COLOR = "#701a40";
const MAX_FILE_SIZE = 2 * 1024 * 1024;

export default function EditCustomer() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [isDownloading, setIsDownloading] = useState(false);

  // --- API Hooks ---
  const { data: customerRes, isLoading: isFetching } = useGetCustomerQuery(id);
  const { data: categoryOptions } = useGetCustomerCategoryOptionsQuery();
  const [updateCustomer, { isLoading: isUpdating }] =
    useUpdateCustomerMutation();

  const customerData = customerRes?.data;
  const currentFilePath = customerData?.gstImageUrl;
  const fileName = currentFilePath?.split(/[\\/]/).pop();
  const isPdf = fileName?.toLowerCase().endsWith(".pdf");

  // --- Sync Form with Backend Data ---
  useEffect(() => {
    if (customerData) {
      form.setFieldsValue({
        ...customerData,
        // Ensure isActive is treated as a boolean for the Switch component
        isActive: !!customerData.isActive,
      });
    }
  }, [customerData, form]);

  const handleDownload = async () => {
    if (!fileName) return;
    setIsDownloading(true);
    try {
      const blob = await Services.downloadFile({
        type: "gst",
        filename: fileName,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      notify("error", {
        message: "Download Failed",
        description: "Could not fetch document.",
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const onFinish = async (values) => {
    const formData = new FormData();

    // 1. Append Text Fields
    // We explicitly check for values to avoid appending "undefined" as a string
    const fields = [
      "companyName",
      "pocName",
      "pocPhone",
      "pocEmail",
      "city",
      "address",
      "gstNumber",
      "categoryId",
    ];

    fields.forEach((field) => {
      if (values[field]) {
        formData.append(field, values[field]);
      }
    });

    // 2. Handle Boolean (Backends often need "true"/"false" strings from FormData)
    formData.append("isActive", values.isActive ? "true" : "false");

    // 3. Handle File Upload
    const file = values.gstImageUrl?.fileList?.[0]?.originFileObj;

    if (file) {
      formData.append("gstDocument", file);
    }
    try {
      await updateCustomer({ id, formData }).unwrap();
      notify("success", {
        message: "Success",
        description: "Customer updated successfully",
      });
      navigate("/super-admin/customers");
    } catch (err) {
      notify("error", {
        message: "Update Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isFetching)
    return (
      <AppLayout>
        <Flex align="center" justify="center" style={{ minHeight: "60vh" }}>
          <Spin size="large" />
        </Flex>
      </AppLayout>
    );

  return (
    <AppLayout>
      <PageShell
        title="Edit Customer"
        subtitle={`Updating: ${customerData?.companyName || "..."}`}
        backPath="/super-admin/customers"
      >
        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <Row gutter={[24, 24]}>
            {/* Left Column: Core Info */}
            <Col xs={24} lg={16}>
              <Flex vertical gap={24}>
                <Card
                  title={
                    <Space>
                      <InfoCircleOutlined />
                      Company Details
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
                  </Row>
                </Card>

                <Card
                  title={
                    <Space>
                      <UserOutlined />
                      Contact Person
                    </Space>
                  }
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
                    <Col span={12}>
                      <Form.Item
                        name="pocPhone"
                        label="Phone Number"
                        rules={[{ required: true }]}
                      >
                        <Input addonBefore="+91" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="pocEmail"
                        label="Email Address"
                        rules={[{ required: true, type: "email" }]}
                      >
                        <Input />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
              </Flex>
            </Col>

            {/* Right Column: Status & Compliance */}
            <Col xs={24} lg={8}>
              <Flex vertical gap={24}>
                <Card
                  title={
                    <Space>
                      <SettingOutlined />
                      Settings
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

                  <Divider />

                  <Form.Item
                    label="Account Status"
                    name="isActive"
                    valuePropName="checked"
                  >
                    <Switch
                      checkedChildren="Active"
                      unCheckedChildren="Inactive"
                    />
                  </Form.Item>
                </Card>

                <Card
                  title={
                    <Space>
                      <FileProtectOutlined />
                      Compliance
                    </Space>
                  }
                  bordered={false}
                  style={{ borderRadius: 12 }}
                >
                  <Form.Item name="gstNumber" label="GST Number">
                    <Input placeholder="Enter GSTIN" />
                  </Form.Item>

                  <Form.Item name="gstImageUrl" label="Update GST Certificate">
                    <Upload.Dragger
                      maxCount={1}
                      beforeUpload={(file) => {
                        if (file.size > MAX_FILE_SIZE) {
                          notify("error", { message: "File too large" });
                          return Upload.LIST_IGNORE;
                        }
                        return false;
                      }}
                    >
                      <p className="ant-upload-drag-icon">
                        <InboxOutlined style={{ color: PRIMARY_COLOR }} />
                      </p>
                      <Text type="secondary">
                        Replace current file (Optional)
                      </Text>
                    </Upload.Dragger>
                  </Form.Item>

                  {fileName && (
                    <Flex
                      vertical
                      gap={8}
                      style={{
                        marginTop: 16,
                        padding: 12,
                        background: "#fafafa",
                        borderRadius: 8,
                      }}
                    >
                      <Text strong size="small">
                        Current File:
                      </Text>
                      <Flex align="center" gap={8}>
                        <FileProtectOutlined
                          style={{ color: isPdf ? "#ff4d4f" : "#1677ff" }}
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
            <Button onClick={() => navigate("/super-admin/customers")}>
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={isUpdating}
              icon={<SaveOutlined />}
              style={{ background: PRIMARY_COLOR }}
            >
              Save
            </Button>
          </Flex>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
