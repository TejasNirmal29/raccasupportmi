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
  Spin,
  Flex,
  DatePicker,
  Switch,
  Select,
} from "antd";
import { SaveOutlined } from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetTechnicianQuery,
  useUpdateTechnicianMutation,
} from "@redux/api/technicianApi";
import {
  useGetBranchOptionsQuery,
  useGetTechnicianBranchMembershipsQuery,
  useUpdateTechnicianBranchMembershipsMutation,
} from "@redux/api/branchesApi";
import { useListOrgRolesQuery } from "@redux/api/orgRoleApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import dayjs from "dayjs";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";

const { Title, Text } = Typography;

export default function EditTechnician() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const PRIMARY_COLOR = "#701a40";
  const currentUser = useSelector((state) => state.auth?.user);
  const { can, isSystemAdmin } = useModulePermission();
  const canManageBranches =
    isSystemAdmin || can(MODULE.TECHNICIANS, "edit");
  const canViewAllWatched = Form.useWatch("canViewAllBranches", form);

  const { data: technician, isFetching } = useGetTechnicianQuery(id);
  const [updateTechnician, { isLoading: isUpdating }] =
    useUpdateTechnicianMutation();
  const { data: rolesRes } = useListOrgRolesQuery({
    page: 1,
    limit: 100,
    isActive: true,
    audience: "TECHNICIAN",
  });
  const orgRoleOptions = (rolesRes?.data?.data ?? []).map((r) => ({
    value: r.id,
    label: r.code ? `${r.name} (${r.code})` : r.name,
  }));

  const { data: branchOptionsRes } = useGetBranchOptionsQuery();
  const { data: membershipsRes, isFetching: loadingMemberships } =
    useGetTechnicianBranchMembershipsQuery(id, { skip: !id });
  const [updateTechnicianBranchMemberships, { isLoading: isSavingMemberships }] =
    useUpdateTechnicianBranchMembershipsMutation();

  const branchOptions = (branchOptionsRes?.data ?? []).map((b) => ({
    value: b.id,
    label: b.code ? `${b.name} (${b.code})` : b.name,
  }));
  const memberships = membershipsRes?.data;
  const branchIds = Form.useWatch("branchIds", form) ?? [];

  useEffect(() => {
    if (technician) {
      form.setFieldsValue({
        fullName: technician.fullName,
        city: technician.city,
        phone: technician.phone,
        email: technician.email,
        panNumber: technician.panNumber,
        address: technician.address,
        joinDate: technician.joinDate ? dayjs(technician.joinDate) : undefined,
        dob: technician.dob ? dayjs(technician.dob) : undefined,
        quotationCanCreate: technician.quotationCanCreate ?? false,
        quotationCanEdit: technician.quotationCanEdit ?? false,
        quotationCanExport: technician.quotationCanExport ?? false,
        orgRoleId: technician.orgRoleId ?? undefined,
        canViewAllBranches: technician.canViewAllBranches ?? false,
      });
    }
  }, [technician, form]);

  useEffect(() => {
    if (memberships) {
      form.setFieldsValue({
        branchIds: memberships.branches.map((b) => b.branchId),
        primaryBranchId: memberships.primaryBranchId ?? undefined,
      });
    }
  }, [memberships, form]);

  const onFinish = async (values) => {
    try {
      // Data transformation to align with UpdateTechnicianDto
      const payload = {
        fullName: values.fullName?.trim(),
        city: values.city?.trim(),
        phone: values.phone?.trim(),
        email: values.email?.trim().toLowerCase(),
        // panNumber & address use the 'optionalString' logic (empty -> undefined)
        panNumber: values.panNumber?.trim().toUpperCase() || undefined,
        address: values.address?.trim() || undefined,
        // Only send password if it has a value
        password: values.password?.trim() || undefined,
        // Coerce date for backend
        joinDate: values.joinDate ? dayjs(values.joinDate) : undefined,
        dob: values.dob ? dayjs(values.dob) : undefined,
        quotationCanCreate: values.quotationCanCreate ?? false,
        quotationCanEdit: values.quotationCanEdit ?? false,
        quotationCanExport: values.quotationCanExport ?? false,
        orgRoleId: values.orgRoleId || null,
        canViewAllBranches: isSystemAdmin
          ? Boolean(values.canViewAllBranches)
          : undefined,
        ...(canManageBranches && !values.canViewAllBranches
          ? {
              branchIds: values.branchIds ?? [],
              primaryBranchId:
                values.primaryBranchId || values.branchIds?.[0],
            }
          : canManageBranches && values.canViewAllBranches
            ? {}
            : {}),
      };

      if (
        canManageBranches &&
        !values.canViewAllBranches &&
        !(values.branchIds?.length)
      ) {
        notify("error", {
          message: "Select at least one branch or enable company-wide access",
        });
        return;
      }

      if (
        canManageBranches &&
        !values.canViewAllBranches &&
        values.branchIds?.length &&
        !values.primaryBranchId &&
        !values.branchIds[0]
      ) {
        notify("error", { message: "Primary branch is required" });
        return;
      }

      // Remove undefined keys so we don't send empty fields to the partial update DTO
      Object.keys(payload).forEach(
        (key) => payload[key] === undefined && delete payload[key],
      );

      await updateTechnician({ id, ...payload }).unwrap();

      notify("success", { message: "Technician Updated Successfully" });
      navigate("/super-admin/technicians");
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
          <Spin size="large" tip="Loading technician profile..." />
        </Flex>
      </AppLayout>
    );

  return (
    <AppLayout>
      <PageShell
        title="Edit Technician"
        subtitle="Update profile details and account access"
        backPath="/super-admin/technicians?tab=current"
      >
        <Card>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            size="large"
            requiredMark={false}
          >
            <Title level={5}>Personal Profile</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="fullName"
                  label="Full Name"
                  rules={[
                    { min: 2, message: "Minimum 2 characters" },
                    { max: 100, message: "Maximum 100 characters" },
                  ]}
                >
                  <Input placeholder="John Doe" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="city" label="City">
                  <Input placeholder="Pune" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="phone"
                  label="Phone"
                  rules={[
                    {
                      pattern: /^[6-9]\d{9}$/,
                      message: "Invalid Indian number",
                    },
                  ]}
                >
                  <Input addonBefore="+91" maxLength={10} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="email"
                  label="Email Address"
                  rules={[{ type: "email", message: "Invalid email format" }]}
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
            <Title level={5}>Access & Security</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="panNumber"
                  label="PAN Number"
                  rules={[
                    {
                      pattern: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i,
                      message: "Invalid PAN format",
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
                  label="Reset Password"
                  rules={[
                    { min: 8, message: "Minimum 8 characters" },
                    { max: 72, message: "Maximum 72 characters" },
                  ]}
                >
                  <Input.Password placeholder="Leave blank to keep current" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="address" label="Full Address">
                  <Input.TextArea
                    rows={2}
                    placeholder="Building, Street, Area..."
                  />
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Title level={5}>
              Branch access
              {loadingMemberships && <Spin size="small" style={{ marginLeft: 10 }} />}
            </Title>
            {!canManageBranches && (
              <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
                You need Technicians edit permission to change branch memberships.
              </Text>
            )}
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="canViewAllBranches"
                  label="Can view all branches (company-wide)"
                  valuePropName="checked"
                  extra="Only system admins can grant company-wide access."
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
                  extra="Branch-scoped records for this technician. Or enable company-wide above."
                >
                  <Select
                    mode="multiple"
                    placeholder="Select branches"
                    options={branchOptions}
                    allowClear
                    disabled={!canManageBranches || canViewAllWatched}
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
                            message: "Primary branch is required",
                          },
                        ]
                  }
                  extra="Default branch shown when this technician logs in."
                >
                  <Select
                    placeholder="Select primary branch"
                    allowClear
                    options={branchOptions.filter((o) =>
                      branchIds.includes(o.value),
                    )}
                    disabled={
                      !canManageBranches ||
                      canViewAllWatched ||
                      !branchIds.length
                    }
                  />
                </Form.Item>
              </Col>
            </Row>

            <Title level={5} style={{ marginTop: 8 }}>
              Role & permissions
            </Title>
            <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
              Role group sets modules (e.g. Inventory via Logistics Field). Tickets
              stay self-scoped; inventory/stock follows branch or company access
              above. Fine-tune under Roles → Assign & override.
            </Typography.Paragraph>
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
                >
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    options={orgRoleOptions}
                    placeholder="e.g. Field Technician"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item label=" ">
                  <Button
                    type="link"
                    style={{ paddingInline: 0 }}
                    onClick={() => navigate("/super-admin/roles")}
                  >
                    Manage role groups →
                  </Button>
                </Form.Item>
              </Col>
            </Row>

            {!technician?.orgRoleId && (
              <>
            <Title level={5} style={{ marginTop: 8 }}>
              Quotation flags (legacy fallback)
            </Title>
            <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
              Used only when no role group is assigned. Prefer assigning a
              technician role under Roles.
            </Typography.Paragraph>
            <Row gutter={16}>
              <Col xs={24} sm={8}>
                <Form.Item
                  name="quotationCanCreate"
                  label="Can create (Draft only)"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item
                  name="quotationCanEdit"
                  label="Can edit quotations"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item
                  name="quotationCanExport"
                  label="Can export PDF/Excel"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
            </Row>
              </>
            )}
            {technician?.orgRoleId && (
              <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
                Quotation access comes from the assigned role group (and any
                per-person overrides on the Roles → Assign page).
              </Typography.Paragraph>
            )}

            <Space
              style={{
                width: "100%",
                justifyContent: "flex-end",
                marginTop: 20,
              }}
            >
              <Button onClick={() => navigate("/super-admin/technicians")}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isUpdating || isSavingMemberships}
                icon={<SaveOutlined />}
                style={{ background: PRIMARY_COLOR, border: "none" }}
              >
                Update Profile
              </Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
