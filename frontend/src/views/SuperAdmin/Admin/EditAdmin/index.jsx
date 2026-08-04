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
import { useSelector, useDispatch } from "react-redux";
import authSlice from "@redux/features/auth/slice";
import PageShell from "@layouts/PageShell";
import { useGetAdminQuery, useUpdateAdminMutation } from "@redux/api/adminApi";
import AppLayout from "@layouts/index";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Title } = Typography;

export default function EditAdmin() {
  const { id: paramId } = useParams();
  const { user: currentUser } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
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
        designation: admin.designation ?? "",
        dob: admin.dob ? dayjs(String(admin.dob).slice(0, 10)) : undefined,
        superAdminLevel: admin.superAdminLevel,
        isSystemAdmin: admin.isSystemAdmin,
        quotationCanCreate: admin.quotationCanCreate ?? true,
        quotationCanEdit: admin.quotationCanEdit ?? true,
        quotationCanApprove: admin.quotationCanApprove ?? false,
        quotationCanExport: admin.quotationCanExport ?? true,
        quotationViewOnly: admin.quotationViewOnly ?? false,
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
        designation: values.designation?.trim() || null,
        dob: values.dob ? values.dob.format("YYYY-MM-DD") : undefined,
        ...(!isOwnProfile && {
          superAdminLevel: values.superAdminLevel,
          isSystemAdmin: values.isSystemAdmin || false,
          quotationCanCreate: values.quotationCanCreate ?? true,
          quotationCanEdit: values.quotationCanEdit ?? true,
          quotationCanApprove: values.quotationCanApprove ?? false,
          quotationCanExport: values.quotationCanExport ?? true,
          quotationViewOnly: values.quotationViewOnly ?? false,
        }),
      };

      await updateAdmin(payload).unwrap();

      if (isOwnProfile) {
        dispatch(
          authSlice.actions.patchUser({
            name: payload.name,
            email: payload.email,
            phone: payload.phone,
            designation: payload.designation,
          }),
        );
      }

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
                <Form.Item
                  name="designation"
                  label="Designation"
                  extra="Optional. Used as the From title on quotations you create."
                >
                  <Input placeholder="e.g. Technical Director" allowClear />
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

            {!isOwnProfile && (
              <>
                <Title level={5} style={{ marginTop: 8 }}>
                  Quotation permissions
                </Title>
                <Row gutter={16}>
                  <Col xs={24} sm={12} md={8}>
                    <Form.Item
                      name="quotationCanCreate"
                      label="Can create quotations"
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12} md={8}>
                    <Form.Item
                      name="quotationCanEdit"
                      label="Can edit quotations"
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12} md={8}>
                    <Form.Item
                      name="quotationCanApprove"
                      label="Can approve quotations"
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12} md={8}>
                    <Form.Item
                      name="quotationCanExport"
                      label="Can export PDF/Excel"
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12} md={8}>
                    <Form.Item
                      name="quotationViewOnly"
                      label="View only mode"
                      valuePropName="checked"
                      extra="Overrides create/edit/approve/delete; export still allowed if enabled"
                    >
                      <Switch />
                    </Form.Item>
                  </Col>
                </Row>
              </>
            )}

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
