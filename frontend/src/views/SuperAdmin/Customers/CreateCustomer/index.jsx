import React from "react";
import {
  Form, Input, Button, Card, Row, Col, Typography, 
  Select, Upload, Divider, Space, Flex 
} from "antd";
import {
  InboxOutlined, PlusOutlined, InfoCircleOutlined,
  UserOutlined, FileProtectOutlined, AppstoreOutlined
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { 
  useCreateCustomerMutation, 
  useGetCustomerCategoryOptionsQuery 
} from "@redux/api/customerApi"; 
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text } = Typography;
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const PRIMARY_COLOR = "#701a40";

export default function CreateCustomer() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  const { data: categoryOptions, isLoading: isOptionsLoading } = useGetCustomerCategoryOptionsQuery();
  const [createCustomer, { isLoading: isCreating }] = useCreateCustomerMutation();

  const onFinish = async (values) => {
    const formData = new FormData();

    // Mapping required DTO fields
    formData.append("companyName", values.companyName);
    formData.append("pocName", values.pocName);
    formData.append("pocPhone", values.pocPhone);
    formData.append("pocEmail", values.pocEmail);
    formData.append("city", values.city);
    formData.append("categoryId", values.categoryId);
    
    // Optional Text Fields
    if (values.address) formData.append("address", values.address);
    if (values.gstNumber) formData.append("gstNumber", values.gstNumber);

    // Optional File Upload Handling
    const file = values.gstDocument?.file?.originFileObj || values.gstDocument?.file;
    if (file) {
      formData.append("gstDocument", file);
    }

    try {
      const res = await createCustomer(formData).unwrap();
      notify("success", {
        message: "Customer Created",
        description: res.message || "Customer onboarded successfully.",
      });
      navigate("/super-admin/customers");
    } catch (err) {
      notify("error", {
        message: "Creation Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Add New Customer"
        subtitle="Onboard a new client organization"
        backPath="/super-admin/customers"
      >
        <Form form={form} layout="vertical" onFinish={onFinish} size="large">
          <Row gutter={[24, 24]}>
            <Col xs={24} lg={16}>
              <Flex vertical gap={24}>
                {/* General Info */}
                <Card title={<Space><InfoCircleOutlined />General Details</Space>} bordered={false} style={{ borderRadius: 12 }}>
                  <Row gutter={16}>
                    <Col span={12}>
                      <Form.Item
                        name="companyName"
                        label="Company Name"
                        rules={[{ required: true, message: "Required" }]}
                      >
                        <Input placeholder="Client Name" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="city"
                        label="City"
                        rules={[{ required: true, message: "Required" }]}
                      >
                        <Input placeholder="e.g. Pune" />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="address" label="Address">
                        <Input.TextArea placeholder="Full office address" rows={2} />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>

                {/* Point of Contact */}
                <Card title={<Space><UserOutlined />Contact Person</Space>} bordered={false} style={{ borderRadius: 12 }}>
                  <Row gutter={16}>
                    <Col span={24}>
                      <Form.Item
                        name="pocName"
                        label="POC Name"
                        rules={[{ required: true, message: "Required" }]}
                      >
                        <Input placeholder="Full Name" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="pocPhone"
                        label="Phone Number"
                        rules={[{ required: true, pattern: /^[6-9]\d{9}$/, message: "Valid 10-digit mobile required" }]}
                      >
                        <Input addonBefore="+91" placeholder="9876543210" />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item
                        name="pocEmail"
                        label="Email Address"
                        rules={[{ required: true, type: "email", message: "Valid email required" }]}
                      >
                        <Input placeholder="email@company.com" />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
              </Flex>
            </Col>

            {/* Sidebar */}
            <Col xs={24} lg={8}>
              <Flex vertical gap={24}>
                <Card title={<Space><AppstoreOutlined />Classification</Space>} bordered={false} style={{ borderRadius: 12 }}>
                  <Form.Item
                    name="categoryId"
                    label="Category"
                    rules={[{ required: true, message: "Select a category" }]}
                  >
                    <Select 
                      placeholder="Select Category"
                      loading={isOptionsLoading}
                      options={categoryOptions?.data?.map(c => ({ label: c.name, value: c.id }))}
                    />
                  </Form.Item>
                </Card>

                <Card title={<Space><FileProtectOutlined />Compliance</Space>} bordered={false} style={{ borderRadius: 12 }}>
                  <Form.Item 
                    name="gstNumber" 
                    label="GST Number"
                    rules={[{ pattern: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, message: "Invalid GST format" }]}
                  >
                    <Input placeholder="27AAPFU..." />
                  </Form.Item>

                  {/* Optional GST Document Upload */}
                  <Form.Item
                    name="gstDocument"
                    label="GST Certificate (Optional)"
                  >
                    <Upload.Dragger
                      maxCount={1}
                      beforeUpload={(file) => {
                        if (file.size > MAX_FILE_SIZE) {
                          notify("error", { message: "File too large (Max 2MB)" });
                          return Upload.LIST_IGNORE;
                        }
                        return false;
                      }}
                    >
                      <p className="ant-upload-drag-icon"><InboxOutlined style={{ color: PRIMARY_COLOR }} /></p>
                      <Text type="secondary">Upload PDF/JPG</Text>
                    </Upload.Dragger>
                  </Form.Item>
                </Card>
              </Flex>
            </Col>
          </Row>

          <Divider />
          <Flex justify="flex-end" gap="middle">
            <Button size="large" onClick={() => navigate("/super-admin/customers")}>Cancel</Button>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              loading={isCreating}
              icon={<PlusOutlined />}
              style={{ background: PRIMARY_COLOR }}
            >
              Create Customer
            </Button>
          </Flex>
        </Form>
      </PageShell>
    </AppLayout>
  );
}