import React, { useMemo, useState } from "react";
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
  Alert,
} from "antd";
import { useNavigate } from "react-router-dom";
import PageShell from "@layouts/PageShell";
import { useCreateAdminMutation } from "@redux/api/adminApi";
import { useGetBranchOptionsQuery } from "@redux/api/branchesApi";
import { useGetDepartmentOptionsQuery } from "@redux/api/departmentApi";
import { useListOrgRolesQuery } from "@redux/api/orgRoleApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import AppLayout from "@layouts/index";
import {
  checkAdminDepartmentRole,
  isAdminRoleAllowedForDepartment,
  suggestedAdminRoleCode,
} from "@utils/departmentRoleMap";

const { Text, Title } = Typography;

export default function CreateAdmin() {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [createAdmin, { isLoading }] = useCreateAdminMutation();
  const notify = useNotifier();
  const [canViewAllBranches, setCanViewAllBranches] = useState(false);
  const [isSystemAdmin, setIsSystemAdmin] = useState(false);
  const { data: branchOptionsRes } = useGetBranchOptionsQuery();
  const { data: deptOptionsRes } = useGetDepartmentOptionsQuery();
  const { data: rolesRes } = useListOrgRolesQuery({
    page: 1,
    limit: 100,
    isActive: true,
    audience: "ADMIN",
  });
  const branchOptions = (branchOptionsRes?.data ?? []).map((b) => ({
    value: b.id,
    label: b.code ? `${b.name} (${b.code})` : b.name,
  }));
  const departments = deptOptionsRes?.data ?? [];
  const roles = rolesRes?.data?.data ?? [];
  const departmentId = Form.useWatch("departmentId", form);
  const orgRoleId = Form.useWatch("orgRoleId", form);

  const selectedDeptCode = useMemo(
    () => departments.find((d) => d.id === departmentId)?.code ?? null,
    [departments, departmentId],
  );
  const selectedRoleCode = useMemo(
    () => roles.find((r) => r.id === orgRoleId)?.code ?? null,
    [roles, orgRoleId],
  );
  const pairCheck = checkAdminDepartmentRole(selectedDeptCode, selectedRoleCode);

  const departmentOptions = departments.map((d) => ({
    value: d.id,
    label: d.code ? `${d.name} (${d.code})` : d.name,
  }));
  const orgRoleOptions = roles.map((r) => ({
    value: r.id,
    label: r.code ? `${r.name} (${r.code})` : r.name,
    disabled: !isAdminRoleAllowedForDepartment(selectedDeptCode, r.code),
  }));
  const branchIds = Form.useWatch("branchIds", form) ?? [];
  const viewAll = isSystemAdmin || canViewAllBranches;

  const onDepartmentChange = (deptId) => {
    form.setFieldsValue({ departmentId: deptId });
    const code = departments.find((d) => d.id === deptId)?.code;
    const suggested = suggestedAdminRoleCode(code);
    if (!suggested) return;
    const match = roles.find((r) => r.code === suggested);
    if (match) {
      form.setFieldsValue({ orgRoleId: match.id });
    }
  };

  const onFinish = async (values) => {
    const deptCode =
      departments.find((d) => d.id === values.departmentId)?.code ?? null;
    const roleCode =
      roles.find((r) => r.id === values.orgRoleId)?.code ?? null;
    const check = checkAdminDepartmentRole(deptCode, roleCode);
    if (!check.ok) {
      notify("error", {
        message: "Department / role mismatch",
        description: check.message,
      });
      return;
    }

    try {
      const payload = {
        ...values,
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        canViewAllBranches: Boolean(
          values.isSystemAdmin || values.canViewAllBranches,
        ),
        branchIds: values.branchIds?.length ? values.branchIds : undefined,
        primaryBranchId: values.branchIds?.length
          ? values.primaryBranchId || values.branchIds[0]
          : undefined,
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
        subtitle="Create a branch-scoped or view-all administrator"
        backPath="/super-admin/admins"
      >
        <Card>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            initialValues={{
              isSystemAdmin: false,
              canViewAllBranches: false,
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
                    </Text>{" "}
                    Full access to expense approvals.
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
                  <Switch
                    checkedChildren="Yes"
                    unCheckedChildren="No"
                    onChange={(v) => {
                      setIsSystemAdmin(v);
                      if (v) {
                        setCanViewAllBranches(true);
                        form.setFieldsValue({ canViewAllBranches: true });
                      }
                    }}
                  />
                </Form.Item>
                <div style={{ marginTop: -12, marginBottom: 16 }}>
                  <Text type="secondary" style={{ fontSize: "12px" }} italic>
                    Can manage other admins, branches, and delete customers.
                    Also enables view-all branches.
                  </Text>
                </div>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="departmentId"
                  label="Department"
                  extra="Picking a team department auto-selects the matching org role."
                >
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    options={departmentOptions}
                    placeholder="Select department"
                    onChange={onDepartmentChange}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="orgRoleId"
                  label="Org Role"
                  extra="Team roles (Service/Sales/…) must match department. Leadership roles are always allowed."
                  validateStatus={pairCheck.ok ? undefined : "error"}
                  help={pairCheck.ok ? undefined : pairCheck.message}
                >
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    options={orgRoleOptions}
                    placeholder="Select role (module permissions)"
                  />
                </Form.Item>
              </Col>
              {!pairCheck.ok && (
                <Col span={24}>
                  <Alert
                    type="error"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Blocked: department and team role do not match"
                    description={pairCheck.message}
                  />
                </Col>
              )}
            </Row>

            <Title level={5} style={{ marginTop: 8 }}>
              Branch access
            </Title>
            <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
              Assign specific branches for multi-location admins, or enable
              view-all for organization-wide access.
            </Text>
            <Row gutter={16}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="canViewAllBranches"
                  label="Can view all branches"
                  valuePropName="checked"
                  extra="Shows the All branches switcher. System admins always have this."
                >
                  <Switch
                    disabled={isSystemAdmin}
                    onChange={setCanViewAllBranches}
                  />
                </Form.Item>
              </Col>
            </Row>
            {!viewAll && (
              <Row gutter={16}>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="branchIds"
                    label="Assigned branches"
                    rules={[
                      {
                        required: true,
                        message: "Select at least one branch",
                      },
                    ]}
                    extra="This admin only sees data for these branches."
                  >
                    <Select
                      mode="multiple"
                      placeholder="Select branches"
                      options={branchOptions}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} sm={12}>
                  <Form.Item
                    name="primaryBranchId"
                    label="Primary branch"
                    rules={[
                      { required: true, message: "Select a primary branch" },
                    ]}
                    extra="Default branch when they log in."
                  >
                    <Select
                      placeholder="Select primary branch"
                      options={branchOptions.filter((o) =>
                        branchIds.includes(o.value),
                      )}
                      disabled={!branchIds.length}
                    />
                  </Form.Item>
                </Col>
              </Row>
            )}

            <Space style={{ marginTop: 20 }}>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                disabled={!pairCheck.ok}
              >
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
