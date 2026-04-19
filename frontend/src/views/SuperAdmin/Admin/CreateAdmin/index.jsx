import React from "react";
import { Form, Input, Button, Select, Card, Row, Col, Switch } from "antd";
import { useNavigate } from "react-router-dom";
import PageShell from "@layouts/PageShell";
import { useCreateAdminMutation } from "@redux/api/adminApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import AppLayout from "@layouts/index";

// ... (imports)

export default function CreateAdmin() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [createAdmin, { isLoading }] = useCreateAdminMutation();
  const notify = useNotifier();

  const onFinish = async (values) => {
    try {
      await createAdmin(values).unwrap();
      notify("success", { message: "Admin Created Successfully" });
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
          <Form form={form} layout="vertical" onFinish={onFinish}>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="name"
                  label="Full Name"
                  rules={[{ required: true }]}
                >
                  <Input placeholder="Enter Name" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="email"
                  label="Email"
                  rules={[{ required: true, type: "email" }]}
                >
                  <Input placeholder="Email Address" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="phone"
                  label="Phone"
                  rules={[{ required: true, pattern: /^[6-9]\d{9}$/ }]}
                >
                  <Input placeholder="10 Digit Mobile" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="superAdminLevel"
                  label="Level"
                  rules={[{ required: true }]}
                >
                  <Select placeholder="Select Level">
                    <Select.Option value="LEVEL_1">Level 1</Select.Option>
                    <Select.Option value="LEVEL_2">Level 2</Select.Option>
                    <Select.Option value="LEVEL_3">Level 3</Select.Option>
                  </Select>
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="password"
                  label="Password"
                  rules={[{ required: true, min: 8 }]}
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
              </Col>
            </Row>
            <Button
              type="primary"
              htmlType="submit"
              loading={isLoading}
              size="large"
            >
              Create Admin Account
            </Button>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
