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
  DatePicker,
} from "antd";
import dayjs from "dayjs";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import PageShell from "@layouts/PageShell";
import { useGetAdminQuery, useUpdateAdminMutation } from "@redux/api/adminApi";
import AppLayout from "@layouts/index";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Title } = Typography;

export default function EditAdmin() {
  const { id: paramId } = useParams();
  const { user: currentUser } = useSelector((state) => state.auth);
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const notify = useNotifier();

  // Use URL param ID if editing another admin, otherwise use current user ID
  const id = paramId || currentUser?.id;
  const isOwnProfile = !paramId;

  const { data, isLoading } = useGetAdminQuery(id);
  const [updateAdmin, { isLoading: isUpdating }] = useUpdateAdminMutation();

  useEffect(() => {
    const admin = data?.data || data;
    if (admin) {
      form.setFieldsValue({
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        dob: admin.dob ? dayjs(String(admin.dob).slice(0, 10)) : undefined,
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
        dob: values.dob ? values.dob.format("YYYY-MM-DD") : undefined,
        ...(!isOwnProfile && {
          superAdminLevel: values.superAdminLevel,
          isSystemAdmin: values.isSystemAdmin || false,
        }),
      };

      await updateAdmin(payload).unwrap();

      notify("success", {
        message: "Changes Saved",
        description: `${payload.name}'s details have been updated successfully.`,
      });

      // Navigate back to admins list or home depending on if editing own profile
      navigate(isOwnProfile ? "/super-admin/home" : "/super-admin/admins");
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
        title={isOwnProfile ? "My Profile" : "Edit Administrator"}
        subtitle={
          isOwnProfile
            ? "Update your profile details"
            : "Modify administrator details"
        }
        backPath={isOwnProfile ? "/super-admin/home" : "/super-admin/admins"}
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
                <Form.Item name="dob" label="Date of Birth">
                  <DatePicker format="YYYY-MM-DD" />
                </Form.Item>
              </Col>

              {!isOwnProfile && (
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
              )}

              {!isOwnProfile && (
                <Col span={12}>
                  <Form.Item
                    name="isSystemAdmin"
                    label="System Admin"
                    valuePropName="checked"
                  >
                    <Switch />
                  </Form.Item>
                </Col>
              )}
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
