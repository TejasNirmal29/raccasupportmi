import React, { useEffect, useMemo, useState } from "react";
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
  Alert,
} from "antd";
import { LockOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import authSlice from "@redux/features/auth/slice";
import PageShell from "@layouts/PageShell";
import { useGetAdminQuery, useUpdateAdminMutation } from "@redux/api/adminApi";
import {
  useGetBranchOptionsQuery,
  useGetUserBranchMembershipsQuery,
  useUpdateUserBranchMembershipsMutation,
} from "@redux/api/branchesApi";
import { useGetDepartmentOptionsQuery } from "@redux/api/departmentApi";
import { useListOrgRolesQuery } from "@redux/api/orgRoleApi";
import AppLayout from "@layouts/index";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  checkAdminDepartmentRole,
  isAdminRoleAllowedForDepartment,
  suggestedAdminRoleCode,
} from "@utils/departmentRoleMap";

const { Title, Text } = Typography;

export default function EditAdmin({ embedded = false }) {
  const { id: paramId } = useParams();
  const { user: currentUser } = useSelector((state) => state.auth);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const notify = useNotifier();
  const canManageBranches = Boolean(currentUser?.isSystemAdmin);

  // Use URL param ID if editing another admin, otherwise use current user ID
  const id = paramId || currentUser?.id;
  const isOwnProfile = !paramId;
  const [canViewAllBranches, setCanViewAllBranches] = useState(false);

  const { data, isLoading } = useGetAdminQuery(id);
  const [updateAdmin, { isLoading: isUpdating }] = useUpdateAdminMutation();

  const { data: branchOptionsRes } = useGetBranchOptionsQuery(undefined, {
    skip: isOwnProfile,
  });
  const { data: membershipsRes, isFetching: loadingMemberships } =
    useGetUserBranchMembershipsQuery(id, { skip: isOwnProfile || !id });
  const [updateUserBranchMemberships, { isLoading: isSavingMemberships }] =
    useUpdateUserBranchMembershipsMutation();
  const { data: deptOptionsRes } = useGetDepartmentOptionsQuery(undefined, {
    skip: isOwnProfile,
  });
  const { data: rolesRes } = useListOrgRolesQuery(
    { page: 1, limit: 100, isActive: true, audience: "ADMIN" },
    { skip: isOwnProfile },
  );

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
  const pairCheck = checkAdminDepartmentRole(
    selectedDeptCode,
    selectedRoleCode,
  );
  const departmentOptions = departments.map((d) => ({
    value: d.id,
    label: d.code ? `${d.name} (${d.code})` : d.name,
  }));
  const orgRoleOptions = roles.map((r) => ({
    value: r.id,
    label: r.code ? `${r.name} (${r.code})` : r.name,
    disabled: !isAdminRoleAllowedForDepartment(selectedDeptCode, r.code),
  }));
  const memberships = membershipsRes?.data;
  const admin = data?.data || data;

  const onDepartmentChange = (deptId) => {
    const code = departments.find((d) => d.id === deptId)?.code;
    const suggested = suggestedAdminRoleCode(code);
    if (!suggested) return;
    const match = roles.find((r) => r.code === suggested);
    if (match) form.setFieldsValue({ orgRoleId: match.id });
  };

  useEffect(() => {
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
        departmentId: admin.departmentId ?? undefined,
        orgRoleId: admin.orgRoleId ?? undefined,
      });
      setCanViewAllBranches(Boolean(admin.canViewAllBranches));
    }
  }, [admin, form]);

  useEffect(() => {
    if (memberships) {
      form.setFieldsValue({
        branchIds: memberships.branches.map((b) => b.branchId),
        primaryBranchId: memberships.primaryBranchId ?? undefined,
      });
    }
  }, [memberships, form]);

  const onFinish = async (values) => {
    if (!isOwnProfile) {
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
    }

    try {
      const viewAll = Boolean(
        values.canViewAllBranches || values.isSystemAdmin,
      );
      if (
        canManageBranches &&
        !isOwnProfile &&
        !viewAll &&
        !values.branchIds?.length
      ) {
        notify("error", {
          message: "Assigned branches required",
          description:
            "Select at least one branch when company-wide access is off.",
        });
        return;
      }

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
          canViewAllBranches: values.canViewAllBranches ?? false,
          departmentId: values.departmentId || null,
          orgRoleId: values.orgRoleId || null,
        }),
      };

      await updateAdmin(payload).unwrap();

      if (canManageBranches && !isOwnProfile && !viewAll) {
        await updateUserBranchMemberships({
          userId: id,
          branchIds: values.branchIds,
          primaryBranchId: values.primaryBranchId || values.branchIds[0],
        }).unwrap();
      }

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

  const body = (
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
                  <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: -12, marginBottom: 16 }}>
                    Label only. Access is org role + System Admin, not Level.
                  </Text>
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

              {!isOwnProfile && (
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
              )}
              {!isOwnProfile && (
                <Col span={12}>
                  <Form.Item
                    name="orgRoleId"
                    label="Org Role"
                    extra="Team roles must match department. Leadership roles are always allowed."
                    validateStatus={pairCheck.ok ? undefined : "error"}
                    help={pairCheck.ok ? undefined : pairCheck.message}
                  >
                    <Select
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      options={orgRoleOptions}
                      placeholder="Select role"
                    />
                  </Form.Item>
                </Col>
              )}
              {!isOwnProfile && !pairCheck.ok && (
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

            {!isOwnProfile && !admin?.orgRoleId && (
              <>
                <Title level={5} style={{ marginTop: 8 }}>
                  Quotation permissions (legacy fallback)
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
            {!isOwnProfile && admin?.orgRoleId && (
              <Text type="secondary" style={{ display: "block", marginTop: 8 }}>
                Quotation access is controlled by the assigned org role (and
                overrides on Roles → Assign).
              </Text>
            )}

            {!isOwnProfile && (
              <>
                <Title level={5} style={{ marginTop: 8 }}>
                  Branch access
                  {loadingMemberships && <Spin size="small" style={{ marginLeft: 10 }} />}
                </Title>
                {!canManageBranches && (
                  <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
                    Only system administrators can change branch memberships.
                  </Text>
                )}
                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="canViewAllBranches"
                      label="Can view all branches"
                      valuePropName="checked"
                      extra="System admins always have this on. Only system admins can grant it to others."
                    >
                      <Switch
                        disabled={!canManageBranches}
                        onChange={setCanViewAllBranches}
                      />
                    </Form.Item>
                  </Col>
                </Row>
                {!canViewAllBranches && (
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
                        extra="Which branches this admin can access."
                      >
                        <Select
                          mode="multiple"
                          placeholder="Select branches"
                          options={branchOptions}
                          allowClear
                          disabled={!canManageBranches}
                        />
                      </Form.Item>
                    </Col>
                    <Col xs={24} sm={12}>
                      <Form.Item
                        noStyle
                        shouldUpdate={(prev, cur) => prev.branchIds !== cur.branchIds}
                      >
                        {({ getFieldValue }) => {
                          const selected = getFieldValue("branchIds") ?? [];
                          return (
                            <Form.Item
                              name="primaryBranchId"
                              label="Primary branch"
                              extra="Default branch shown when this admin logs in."
                            >
                              <Select
                                placeholder="Select primary branch"
                                allowClear
                                options={branchOptions.filter((o) =>
                                  selected.includes(o.value),
                                )}
                                disabled={!canManageBranches || !selected.length}
                              />
                            </Form.Item>
                          );
                        }}
                      </Form.Item>
                    </Col>
                  </Row>
                )}
              </>
            )}

            <Space style={{ marginTop: 20 }} wrap>
              <Button
                type="primary"
                htmlType="submit"
                loading={isUpdating || isSavingMemberships}
                disabled={!isOwnProfile && !pairCheck.ok}
              >
                Save Changes
              </Button>

              {isOwnProfile ? (
                <Button
                  icon={<LockOutlined />}
                  onClick={() => navigate("/auth/change-password")}
                >
                  Change password
                </Button>
              ) : null}

              {!embedded ? (
                <Button onClick={() => navigate(-1)}>Cancel</Button>
              ) : null}
            </Space>
          </Form>
        </Card>
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title={isOwnProfile ? "My profile" : "Edit Administrator"}
        subtitle={
          isOwnProfile
            ? "Name, contact, and account details"
            : "Modify administrator details"
        }
        backPath={isOwnProfile ? "/super-admin/settings" : "/super-admin/admins"}
      >
        {body}
      </PageShell>
    </AppLayout>
  );
}
