import React, { useEffect } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Row,
  Col,
  Typography,
  Divider,
  Space,
  DatePicker,
  Select,
  Switch,
} from "antd";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useCreateTechnicianMutation } from "@redux/api/technicianApi";
import { useGetBranchOptionsQuery } from "@redux/api/branchesApi";
import { useListOrgRolesQuery } from "@redux/api/orgRoleApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import dayjs from "dayjs";
import { useBranch } from "@contexts/BranchContext";
import BranchCreateBanner from "@components/BranchCreateBanner";
import useModulePermission from "@hooks/useModulePermission";

const { Title, Text } = Typography;

export default function CreateTechnician() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [createTechnician, { isLoading }] = useCreateTechnicianMutation();
  const { createBranchId } = useBranch();
  const { isSystemAdmin } = useModulePermission();
  const { data: branchOptionsRes } = useGetBranchOptionsQuery();
  const { data: rolesRes } = useListOrgRolesQuery({
    page: 1,
    limit: 100,
    isActive: true,
    audience: "TECHNICIAN",
  });
  const branchOptions = (branchOptionsRes?.data ?? []).map((b) => ({
    value: b.id,
    label: b.code ? `${b.name} (${b.code})` : b.name,
  }));
  const orgRoleOptions = (rolesRes?.data?.data ?? []).map((r) => ({
    value: r.id,
    label: r.code ? `${r.name} (${r.code})` : r.name,
  }));
  const branchIds = Form.useWatch("branchIds", form) ?? [];
  const canViewAllWatched = Form.useWatch("canViewAllBranches", form);

  useEffect(() => {
    if (canViewAllWatched || !createBranchId) return;
    const current = form.getFieldValue("branchIds");
    if (!current?.length) {
      form.setFieldsValue({
        branchIds: [createBranchId],
        primaryBranchId: createBranchId,
      });
    }
  }, [createBranchId, form, canViewAllWatched]);

  const onFinish = async (values) => {
    try {
      const viewAll = Boolean(values.canViewAllBranches) && isSystemAdmin;
      const {
        branchIds: _b,
        primaryBranchId: _p,
        canViewAllBranches: _c,
        ...rest
      } = values;
      const payload = {
        ...rest,
        fullName: values.fullName?.trim(),
        city: values.city?.trim(),
        phone: values.phone?.trim(),
        email: values.email?.trim().toLowerCase(),
        panNumber: values.panNumber?.trim().toUpperCase() || undefined,
        address: values.address?.trim() || undefined,
        joinDate: values.joinDate ? dayjs(values.joinDate) : undefined,
        dob: values.dob ? dayjs(values.dob) : undefined,
        canViewAllBranches: viewAll,
        orgRoleId: values.orgRoleId || null,
        ...(viewAll
          ? {}
          : {
              branchIds: values.branchIds?.length
                ? values.branchIds
                : createBranchId
                  ? [createBranchId]
                  : undefined,
              primaryBranchId: values.branchIds?.length
                ? values.primaryBranchId || values.branchIds[0]
                : createBranchId || undefined,
            }),
      };

      await createTechnician(payload).unwrap();

      notify("success", { message: "Technician Created Successfully" });
      navigate("/super-admin/technicians?tab=current");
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
        title="Add Technician"
        subtitle="Register a new technician to the platform"
        backPath="/super-admin/technicians?tab=current"
      >
        <BranchCreateBanner />
        <Card>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            size="large"
            initialValues={{
              joinDate: dayjs(),
              ...(createBranchId
                ? {
                    branchIds: [createBranchId],
                    primaryBranchId: createBranchId,
                  }
                : {}),
            }}
          >
            <Title level={5}>Personal Profile</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="fullName"
                  label="Full Name"
                  rules={[
                    { required: true, message: "Please enter full name" },
                    { min: 2, message: "Name must be at least 2 characters" },
                  ]}
                >
                  <Input placeholder="John Doe" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="city"
                  label="City"
                  rules={[{ required: true, message: "City is required" }]}
                >
                  <Input placeholder="Pune" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="phone"
                  label="Phone Number"
                  rules={[
                    { required: true, message: "Mobile number is required" },
                    {
                      pattern: /^[6-9]\d{9}$/,
                      message: "Invalid Indian mobile number",
                    },
                  ]}
                >
                  <Input
                    addonBefore="+91"
                    maxLength={10}
                    placeholder="9876543210"
                  />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="email"
                  label="Email Address"
                  rules={[
                    { required: true, message: "Email is required" },
                    { type: "email", message: "Invalid email format" },
                  ]}
                >
                  <Input placeholder="john@example.com" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item name="joinDate" label="Joining Date">
                  <DatePicker style={{ width: "100%" }} format="DD-MM-YYYY" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="dob" label="Date of Birth">
                  <DatePicker style={{ width: "100%" }} format="DD-MM-YYYY" />
                </Form.Item>
              </Col>
            </Row>

            <Divider />

            <Title level={5}>Professional & Security</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="panNumber"
                  label="PAN Number"
                  rules={[
                    {
                      pattern: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i,
                      message: "Invalid PAN format (e.g. ABCDE1234F)",
                    },
                  ]}
                >
                  <Input
                    placeholder="ABCDE1234F"
                    style={{ textTransform: "uppercase" }}
                    maxLength={10}
                  />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="password"
                  label="Portal Password"
                  rules={[
                    { required: true, message: "Password is required" },
                    {
                      min: 8,
                      message: "Password must be at least 8 characters",
                    },
                    { max: 72, message: "Password too long" },
                  ]}
                >
                  <Input.Password placeholder="Min 8 characters" />
                </Form.Item>
              </Col>

              <Col span={24}>
                <Form.Item name="address" label="Full Address">
                  <Input.TextArea
                    rows={3}
                    placeholder="Full residential address..."
                  />
                </Form.Item>
              </Col>
            </Row>

            <Divider />

            <Title level={5}>Role & access</Title>
            <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
              Role group controls which modules this technician can open. They
              only ever see their own tickets, expenses, and quotes.
            </Text>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="orgRoleId"
                  label="Technician role group"
                  rules={[
                    {
                      required: true,
                      message: "Select a technician role group",
                    },
                  ]}
                  extra="Use Field Technician, Technician + Quotes, or Technician Lead — or a custom tech role."
                >
                  <Select
                    showSearch
                    optionFilterProp="label"
                    options={orgRoleOptions}
                    placeholder="e.g. Field Technician"
                  />
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Title level={5}>Branch Access</Title>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="canViewAllBranches"
                  label="Can view all branches (company-wide)"
                  valuePropName="checked"
                  extra="Only system admins can grant company-wide access. Otherwise assign specific branches below."
                >
                  <Switch disabled={!isSystemAdmin} />
                </Form.Item>
              </Col>
            </Row>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="branchIds"
                  label="Assigned branches"
                  rules={
                    canViewAllWatched
                      ? []
                      : [
                          {
                            required: true,
                            message: "Select at least one branch",
                          },
                        ]
                  }
                  extra="Technician sees branch-scoped data for these locations (tickets/inventory)."
                >
                  <Select
                    mode="multiple"
                    placeholder="Select branches"
                    options={branchOptions}
                    allowClear
                    disabled={canViewAllWatched}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="primaryBranchId"
                  label="Primary branch"
                  rules={
                    canViewAllWatched
                      ? []
                      : [
                          {
                            required: true,
                            message: "Select a primary branch",
                          },
                        ]
                  }
                >
                  <Select
                    placeholder="Select primary branch"
                    options={branchOptions.filter((o) =>
                      branchIds.includes(o.value),
                    )}
                    disabled={canViewAllWatched || !branchIds.length}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Space
              style={{
                width: "100%",
                justifyContent: "flex-end",
                marginTop: 24,
              }}
            >
              <Button onClick={() => navigate("/super-admin/technicians")}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                style={{ background: "#701a40", border: "none", minWidth: 120 }}
              >
                Save Technician
              </Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
