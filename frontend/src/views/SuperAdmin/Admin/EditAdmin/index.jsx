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

const { Title } = Typography;

export default function EditAdmin() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const notify = useNotifier();

  const { data, isLoading } = useGetAdminQuery(id);
  const [updateAdmin, { isLoading: isUpdating }] = useUpdateAdminMutation();

  useEffect(() => {
    const admin = data?.data || data;
    if (admin) {
      form.setFieldsValue({
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        superAdminLevel: admin.superAdminLevel,
        isSystemAdmin: admin.isSystemAdmin,
      });
    }
  }, [data, form]);

  const onFinish = async (values) => {
    try {
      const payload = {
        id,
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        phone: values.phone,
        superAdminLevel: values.superAdminLevel,
        isSystemAdmin: values.isSystemAdmin || false,
      };

      await updateAdmin(payload).unwrap();

      notify("success", {
        message: "Changes Saved",
        description: `${payload.name}'s details have been updated successfully.`,
      });

      navigate("/super-admin/admins");
    } catch (err) {
      // Zod error handling
      if (err?.data?.errors?.length) {
        const formatted = err.data.errors.map((e) => ({
          name: e.path[0],
          errors: [e.message],
        }));
        form.setFields(formatted);
      } else {
        notify("error", {
          message: "Update Failed",
          description: Helpers.errorHandler(err),
        });
      }
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: "100px 0", textAlign: "center" }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title="Edit Administrator"
        subtitle="Modify administrator details"
        backPath="/super-admin/admins"
      >
        <Card>
          <Form form={form} layout="vertical" onFinish={onFinish}>
            <Title level={5}>Account Info</Title>

            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="name"
                  label="Full Name"
                  rules={[{ required: true }]}
                >
                  <Input />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="email"
                  label="Email"
                  rules={[{ required: true, type: "email" }]}
                >
                  <Input />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="phone"
                  label="Phone"
                  rules={[
                    {
                      required: true,
                      pattern: /^[6-9]\d{9}$/,
                    },
                  ]}
                >
                  <Input />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="superAdminLevel"
                  label="Level"
                  rules={[{ required: true }]}
                >
                  <Select>
                    <Select.Option value="LEVEL_1">Level 1</Select.Option>
                    <Select.Option value="LEVEL_2">Level 2</Select.Option>
                    <Select.Option value="LEVEL_3">Level 3</Select.Option>
                  </Select>
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="isSystemAdmin"
                  label="System Admin"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
            </Row>

            <Space style={{ marginTop: 20 }}>
              <Button type="primary" htmlType="submit" loading={isUpdating}>
                Save Changes
              </Button>

              <Button onClick={() => navigate(-1)}>Cancel</Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
