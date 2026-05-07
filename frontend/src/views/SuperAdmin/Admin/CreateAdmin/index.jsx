import React from "react";
import {
  Form,
  Input,
  Button,
  Select,
  Card,
  Row,
  Col,
  Switch,
  Space,
  Typography,
} from "antd";
import { useNavigate } from "react-router-dom";
import PageShell from "@layouts/PageShell";
import { useCreateAdminMutation } from "@redux/api/adminApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import AppLayout from "@layouts/index";

export default function CreateAdmin() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [createAdmin, { isLoading }] = useCreateAdminMutation();
  const notify = useNotifier();
  const { Text } = Typography;

  const onFinish = async (values) => {
    try {
      const payload = {
        ...values,
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
      };

      await createAdmin(payload).unwrap();

      notify("success", {
        message: "Admin Created Successfully",
        description: `${payload.name} has been added as a new admin.`,
      });

      form.resetFields();
      navigate("/super-admin/admins");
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
        title="Create Admin"
        subtitle="Create a new system administrator"
        backPath="/super-admin/admins"
      >
        <Card>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            initialValues={{
              isSystemAdmin: false,
            }}
          >
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="name"
                  label="Full Name"
                  rules={[{ required: true, message: "Name is required" }]}
                >
                  <Input placeholder="Enter Name" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="email"
                  label="Email"
                  rules={[
                    { required: true, message: "Email is required" },
                    { type: "email", message: "Invalid email" },
                  ]}
                >
                  <Input placeholder="Email Address" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="phone"
                  label="Phone"
                  rules={[
                    { required: true, message: "Phone is required" },
                    {
                      pattern: /^[6-9]\d{9}$/,
                      message: "Enter valid 10-digit Indian number",
                    },
                  ]}
                >
                  <Input placeholder="10 Digit Mobile" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="superAdminLevel"
                  label="Level"
                  rules={[{ required: true, message: "Select level" }]}
                >
                  <Select placeholder="Select Level">
                    <Select.Option value="LEVEL_1">Level 1</Select.Option>
                    <Select.Option value="LEVEL_2">Level 2</Select.Option>
                    <Select.Option value="LEVEL_3">Level 3</Select.Option>
                  </Select>
                </Form.Item>
                <div style={{ marginTop: -12, marginBottom: 16 }}>
                  <Text type="secondary" style={{ fontSize: "12px" }} italic>
                    <Text strong italic>
                      Level 1:
                    </Text >{" "}
                    Full access to all expense approvals and visibility across
                    all modules.
                  </Text>
                </div>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="password"
                  label="Password"
                  rules={[
                    { required: true, message: "Password is required" },
                    { min: 8, message: "Minimum 8 characters" },
                    {
                      pattern: /[A-Z]/,
                      message: "Must include uppercase letter",
                    },
                    {
                      pattern: /[a-z]/,
                      message: "Must include lowercase letter",
                    },
                    {
                      pattern: /[0-9]/,
                      message: "Must include a number",
                    },
                    {
                      pattern: /[^A-Za-z0-9]/,
                      message: "Must include special character",
                    },
                  ]}
                >
                  <Input.Password placeholder="Secure Password" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="isSystemAdmin"
                  label="System Admin Privileges"
                  valuePropName="checked"
                >
                  <Switch checkedChildren="Yes" unCheckedChildren="No" />
                </Form.Item>
                {/* System Admin Description */}
                <div style={{ marginTop: -12, marginBottom: 16 }}>
                  <Text type="secondary" style={{ fontSize: "12px" }} italic>
                    <Text strong italic>
                      System Admin:
                    </Text>{" "}
                    Can create/view other admins and has the authority to delete
                    customers.
                  </Text>
                </div>
              </Col>
            </Row>

            <Space style={{ marginTop: 20 }}>
              <Button type="primary" htmlType="submit" loading={isLoading}>
                Create Admin
              </Button>

              <Button onClick={() => navigate(-1)}>Cancel</Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
