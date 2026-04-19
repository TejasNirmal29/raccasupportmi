import React, { useEffect } from "react";
import {
  Form,
  Input,
  Button,
  Select,
  Card,
  Switch,
  Spin,
  Row,
  Col,
  Typography,
  Space,
} from "antd";
import { useParams, useNavigate } from "react-router-dom";
import PageShell from "@layouts/PageShell";
import { useGetAdminQuery, useUpdateAdminMutation } from "@redux/api/adminApi";
import AppLayout from "@layouts/index";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Title, Text } = Typography;

export default function EditAdmin() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const notify = useNotifier();

  // API Hooks
  const { data: adminResponse, isLoading: isFetching } = useGetAdminQuery(id);
  const [updateAdmin, { isLoading: isUpdating }] = useUpdateAdminMutation();

  // Sync Form with Backend Data
  useEffect(() => {
    const adminData = adminResponse?.data || adminResponse;
    if (adminData) {
      form.setFieldsValue({
        name: adminData.name,
        email: adminData.email,
        phone: adminData.phone,
        superAdminLevel: adminData.superAdminLevel,
        isSystemAdmin: adminData.isSystemAdmin,
        isActive: adminData.isActive,
      });
    }
  }, [adminResponse, form]);

  const onFinish = async (values) => {
    try {
      // updateAdmin uses PATCH as per the DTO/Router requirement
      await updateAdmin({ id, ...values }).unwrap();
      
      notify("success", {
        message: "Changes Saved",
        description: "Administrator profile has been updated successfully.",
      });
      navigate("/super-admin/admins");
    } catch (err) {
      // Handling Zod/Backend validation errors specifically
      if (err.data?.errors) {
        const { field, message: errorMsg } = err.data.errors;
        form.setFields([{ name: field, errors: [errorMsg] }]);
      } else {
        notify("error", {
          message: "Update Failed",
          description: Helpers.errorHandler(err),
        });
      }
    }
  };

  if (isFetching) {
    return (
      <div style={{ padding: '100px 0', textAlign: 'center' }}>
        <Spin size="large" tip="Loading administrator data..." />
      </div>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title="Edit Administrator"
        subtitle="Modify access levels and profile information"
        backPath="/super-admin/admins"
      >
        <Card bordered={false} style={{ borderRadius: 12, boxShadow: '0 2px 8px rgba(0,0,0,0.05)' }}>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            size="large"
            requiredMark={false}
          >
            <Title level={5} style={{ marginBottom: 20 }}>Account Identity</Title>
            <Row gutter={24}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="name"
                  label="Full Name"
                  rules={[{ required: true, min: 2, message: "Enter at least 2 characters" }]}
                >
                  <Input placeholder="e.g. Rahul Sharma" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="email"
                  label="Email Address"
                  rules={[{ required: true, type: "email", message: "Enter a valid email" }]}
                >
                  <Input placeholder="admin@company.com" />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={24}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="phone"
                  label="Phone Number"
                  rules={[
                    { 
                      required: true, 
                      pattern: /^[6-9]\d{9}$/, 
                      message: "Enter a valid 10-digit Indian mobile number" 
                    }
                  ]}
                >
                  <Input placeholder="98XXXXXXXX" maxLength={10} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="superAdminLevel"
                  label="Administrative Level"
                  rules={[{ required: true, message: "Select an access level" }]}
                >
                  <Select placeholder="Select Level">
                    <Select.Option value="LEVEL_1">Level 1 (Basic)</Select.Option>
                    <Select.Option value="LEVEL_2">Level 2 (Intermediate)</Select.Option>
                    <Select.Option value="LEVEL_3">Level 3 (Full Access)</Select.Option>
                  </Select>
                </Form.Item>
              </Col>
            </Row>

            <Title level={5} style={{ marginTop: 12, marginBottom: 20 }}>Permissions & Status</Title>
            <Row gutter={24}>
              <Col xs={12} md={6}>
                <Form.Item
                  name="isSystemAdmin"
                  label="System Admin"
                  valuePropName="checked"
                >
                  <Switch checkedChildren="YES" unCheckedChildren="NO" />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}>
                <Form.Item
                  name="isActive"
                  label="Account Active"
                  valuePropName="checked"
                >
                  <Switch checkedChildren="ACTIVE" unCheckedChildren="INACTIVE" />
                </Form.Item>
              </Col>
            </Row>

            <div style={{ marginTop: 32, borderTop: '1px solid #f0f0f0', paddingTop: 24 }}>
              <Space size="middle">
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={isUpdating}
                  style={{ minWidth: 160, height: 45, borderRadius: 8 }}
                >
                  Save Changes
                </Button>
                <Button
                  size="large"
                  onClick={() => navigate("/super-admin/admins")}
                  style={{ height: 45, borderRadius: 8 }}
                >
                  Cancel
                </Button>
              </Space>
            </div>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}