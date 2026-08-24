import React, { useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Modal,
  Popconfirm,
  QRCode,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  Upload,
  List,
} from "antd";
import {
  CheckOutlined,
  CloseOutlined,
  CopyOutlined,
  DownloadOutlined,
  ExportOutlined,
  MailOutlined,
  QrcodeOutlined,
  ReloadOutlined,
  SearchOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { useSelector } from "react-redux";
import { useDebounce } from "use-debounce";

import DataTable from "@components/DataTable";
import FilterBar from "@components/FilterBar";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { useGetBranchOptionsQuery } from "@redux/api/branchesApi";
import { useListOrgRolesQuery } from "@redux/api/orgRoleApi";
import {
  useApproveOnboardingMutation,
  useApproveRetirementMutation,
  useGetHrFormLinksQuery,
  useListHrFormSubmissionsQuery,
  useRegenerateHrFormLinkMutation,
  useRejectHrFormMutation,
  useResendHrReturnDocsEmailMutation,
  useUpdateHrFormLinkMutation,
  useUploadHrReturnDocumentsMutation,
} from "@redux/api/hrFormApi";
import { HR_RETURN_DOC_LABEL, HR_RETURN_DOC_OPTIONS } from "@constants/hrReturnDocs";

const { Text, Paragraph } = Typography;

const THEME = "#701a40";

const REASON_LABEL = {
  RETIREMENT: "Retirement",
  RESIGNATION: "Resignation",
  CONTRACT_END: "End of contract",
  OTHER: "Other",
};

function statusTag(status) {
  if (status === "PENDING") return <Tag color="gold">Pending</Tag>;
  if (status === "APPROVED") return <Tag color="green">Approved</Tag>;
  return <Tag color="red">Rejected</Tag>;
}

function statusPortalUrl(row) {
  if (!row?.formLinkToken || !row?.publicAccessToken) return "";
  return `${window.location.origin}/forms/retirement/${row.formLinkToken}/status/${row.publicAccessToken}`;
}

async function downloadWithAuth(url, fileName, authToken) {
  const res = await fetch(url, {
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
  });
  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = fileName || "document";
  a.click();
  URL.revokeObjectURL(href);
}

export default function FormLinkTab({ kind }) {
  const notify = useNotifier();
  const authToken = useSelector((s) => s.auth?.token);
  const { can, isSystemAdmin } = useModulePermission();
  const canEdit = can(MODULE.TECHNICIANS, "edit");
  const canCreate = can(MODULE.TECHNICIANS, "create");
  const isOnboarding = kind === "ONBOARDING";
  const slug = isOnboarding ? "onboarding" : "retirement";

  const [status, setStatus] = useState(undefined);
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 600);
  const [pagination, setPagination] = useState({ page: 1, limit: 10 });
  const [approveRow, setApproveRow] = useState(null);
  const [passwordModal, setPasswordModal] = useState(null);
  const [returnDocsRow, setReturnDocsRow] = useState(null);
  const [filesByType, setFilesByType] = useState({});
  const [approveForm] = Form.useForm();
  const [returnForm] = Form.useForm();
  const qrCanvasRef = useRef(null);
  const branchIds = Form.useWatch("branchIds", approveForm) ?? [];
  const viewAll = Form.useWatch("canViewAllBranches", approveForm);

  const { data: linksRes, isFetching: linksLoading } = useGetHrFormLinksQuery();
  const links = linksRes?.data ?? [];
  const link = links.find((row) => row.kind === kind);

  const queryParams = useMemo(
    () => ({
      kind,
      status: status || undefined,
      search: debouncedSearch || undefined,
      page: pagination.page,
      limit: pagination.limit,
    }),
    [kind, status, debouncedSearch, pagination.page, pagination.limit],
  );
  const { data: submissionsRes, isFetching } =
    useListHrFormSubmissionsQuery(queryParams);

  const [regenerate, { isLoading: regenerating }] =
    useRegenerateHrFormLinkMutation();
  const [updateLink, { isLoading: toggling }] = useUpdateHrFormLinkMutation();
  const [approveOnboarding, { isLoading: approvingOnboard }] =
    useApproveOnboardingMutation();
  const [approveRetirement, { isLoading: approvingRetire }] =
    useApproveRetirementMutation();
  const [rejectSubmission, { isLoading: rejecting }] =
    useRejectHrFormMutation();
  const [uploadReturnDocs, { isLoading: uploadingReturn }] =
    useUploadHrReturnDocumentsMutation();
  const [resendEmail, { isLoading: resending }] =
    useResendHrReturnDocsEmailMutation();

  const { data: rolesRes } = useListOrgRolesQuery(
    { page: 1, limit: 100, isActive: true, audience: "TECHNICIAN" },
    { skip: !isOnboarding },
  );
  const { data: branchOptionsRes } = useGetBranchOptionsQuery(undefined, {
    skip: !isOnboarding,
  });
  const orgRoleOptions = (rolesRes?.data?.data ?? []).map((r) => ({
    value: r.id,
    label: r.code ? `${r.name} (${r.code})` : r.name,
  }));
  const branchOptions = (branchOptionsRes?.data ?? []).map((b) => ({
    value: b.id,
    label: b.code ? `${b.name} (${b.code})` : b.name,
  }));

  const publicUrl = link?.token
    ? `${window.location.origin}/forms/${slug}/${link.token}`
    : "";

  const apiBase = (import.meta.env.VITE_BASE_URL || "").replace(/\/$/, "");

  const copyText = async (text, okMsg = "Copied") => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      notify("success", { message: okMsg });
    } catch {
      notify("error", { message: "Could not copy" });
    }
  };

  const copyLink = () => copyText(publicUrl, "Link copied");

  const handleRegenerate = async () => {
    try {
      await regenerate(slug).unwrap();
      notify("success", {
        message: "New link created",
        description: "The previous link will no longer work.",
      });
    } catch (err) {
      notify("error", {
        message: "Could not regenerate link",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleToggle = async (checked) => {
    try {
      await updateLink({ kind: slug, isActive: checked }).unwrap();
      notify("success", {
        message: checked ? "Form link enabled" : "Form link disabled",
      });
    } catch (err) {
      notify("error", {
        message: "Could not update link",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleReject = async (id) => {
    try {
      await rejectSubmission({ id }).unwrap();
      notify("success", { message: "Submission rejected" });
    } catch (err) {
      notify("error", {
        message: "Reject failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleApproveRetirement = async (id) => {
    try {
      await approveRetirement({ id }).unwrap();
      notify("success", {
        message: "Employee retired",
        description:
          "Portal access is now inactive. Upload return documents and they will be emailed.",
      });
    } catch (err) {
      notify("error", {
        message: "Approve failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleApproveOnboarding = async () => {
    try {
      const values = await approveForm.validateFields();
      const result = await approveOnboarding({
        id: approveRow.id,
        orgRoleId: values.orgRoleId,
        branchIds: values.canViewAllBranches ? undefined : values.branchIds,
        primaryBranchId: values.canViewAllBranches
          ? undefined
          : values.primaryBranchId,
        canViewAllBranches: Boolean(values.canViewAllBranches) && isSystemAdmin,
      }).unwrap();
      setApproveRow(null);
      approveForm.resetFields();
      setPasswordModal({
        name: result?.data?.technician?.fullName || approveRow.fullName,
        techId: result?.data?.technician?.techId,
        password: result?.data?.temporaryPassword,
      });
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Approve failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleUploadReturnDocs = async () => {
    try {
      const entries = Object.entries(filesByType).flatMap(([docType, list]) =>
        (list || [])
          .filter((f) => f.originFileObj)
          .map((f) => ({ docType, file: f.originFileObj })),
      );
      if (!entries.length) {
        notify("error", {
          message: "Add at least one file",
          description: "Upload a file under each document the employee requested.",
        });
        return;
      }
      const formData = new FormData();
      entries.forEach(({ docType, file }) => {
        formData.append("files", file);
        formData.append("docTypes", docType);
      });
      const result = await uploadReturnDocs({
        id: returnDocsRow.id,
        formData,
      }).unwrap();
      notify("success", {
        message: "Documents uploaded",
        description: result?.data?.emailQueued
          ? "Saved. Employee email with the status portal link is being sent."
          : result?.data?.emailSent
            ? "Saved and emailed to the employee."
            : "Saved. Use Resend email if the employee has an email on file.",
      });
      setFilesByType({});
      returnForm.resetFields();
      setReturnDocsRow(null);
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Upload failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const returnUploadTypes = (() => {
    const requested = returnDocsRow?.requestedReturnDocs || [];
    if (requested.length) return requested;
    return HR_RETURN_DOC_OPTIONS.map((o) => o.value);
  })();

  const columns = [
    {
      title: "Submitted",
      dataIndex: "createdAt",
      width: 150,
      render: (v) => (v ? dayjs(v).format("DD MMM YYYY HH:mm") : "—"),
    },
    {
      title: "Name",
      dataIndex: "fullName",
      width: 160,
      render: (v) => v || "—",
    },
    {
      title: isOnboarding ? "Phone" : "Employee ID",
      key: "identity",
      width: 140,
      render: (_, row) => (isOnboarding ? row.phone : row.techId || "—"),
    },
    {
      title: isOnboarding ? "Email" : "Last day",
      key: "extra",
      width: 180,
      render: (_, row) =>
        isOnboarding
          ? row.email
          : row.lastWorkingDate
            ? dayjs(row.lastWorkingDate).format("DD MMM YYYY")
            : "—",
    },
    {
      title: isOnboarding ? "City" : "Asks HR for",
      key: "detail",
      width: 200,
      render: (_, row) =>
        isOnboarding
          ? row.city
          : (row.requestedReturnDocs || []).length
            ? (row.requestedReturnDocs || [])
                .map((c) => HR_RETURN_DOC_LABEL[c] || c)
                .join(", ")
            : REASON_LABEL[row.reason] || row.reason || "—",
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 110,
      render: statusTag,
    },
    {
      title: "Actions",
      key: "actions",
      width: isOnboarding ? 160 : 280,
      render: (_, row) => {
        if (row.status === "PENDING") {
          return (
            <Space wrap>
              {isOnboarding && canCreate && (
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckOutlined />}
                  style={{ background: THEME, border: "none" }}
                  onClick={() => {
                    approveForm.resetFields();
                    setApproveRow(row);
                  }}
                >
                  Approve
                </Button>
              )}
              {!isOnboarding && canEdit && (
                <Popconfirm
                  title="Retire this employee?"
                  description="Portal login will be deactivated after approval."
                  onConfirm={() => handleApproveRetirement(row.id)}
                >
                  <Button
                    size="small"
                    type="primary"
                    icon={<CheckOutlined />}
                    loading={approvingRetire}
                    style={{ background: THEME, border: "none" }}
                  >
                    Approve
                  </Button>
                </Popconfirm>
              )}
              {canEdit && (
                <Popconfirm
                  title="Reject this submission?"
                  onConfirm={() => handleReject(row.id)}
                >
                  <Button
                    size="small"
                    danger
                    icon={<CloseOutlined />}
                    loading={rejecting}
                  >
                    Reject
                  </Button>
                </Popconfirm>
              )}
            </Space>
          );
        }

        if (!isOnboarding && row.status === "APPROVED") {
          const portal = statusPortalUrl(row);
          return (
            <Space wrap>
              {canEdit && (
                <Button
                  size="small"
                  icon={<UploadOutlined />}
                  onClick={() => {
                    returnForm.resetFields();
                    setFilesByType({});
                    setReturnDocsRow(row);
                  }}
                >
                  Return docs
                </Button>
              )}
              {portal && (
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={() => copyText(portal, "Status portal link copied")}
                >
                  Copy portal
                </Button>
              )}
              {canEdit && (row.attachments || []).length > 0 && (
                <Button
                  size="small"
                  icon={<MailOutlined />}
                  loading={resending}
                  onClick={async () => {
                    try {
                      await resendEmail(row.id).unwrap();
                      notify("success", { message: "Email resent" });
                    } catch (err) {
                      notify("error", {
                        message: "Resend failed",
                        description: Helpers.errorHandler(err),
                      });
                    }
                  }}
                >
                  Resend email
                </Button>
              )}
            </Space>
          );
        }

        return (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.reviewedBy?.name || "Reviewed"}
          </Text>
        );
      },
    },
  ];

  return (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16, borderRadius: 10 }}
        message={
          isOnboarding
            ? "Share this onboarding link with new joiners"
            : "Share this retirement link with employees who are leaving"
        }
        description={
          isOnboarding
            ? "Candidates fill the form without a login. Review submissions below, then approve to create the employee account and set a temporary password."
            : "Employee enters Tech ID + phone and selects documents they need from HR. After you approve, portal access is switched off. Open Return docs to upload each requested file (all at once), then the employee gets them on their status portal and by email."
        }
      />

      <Card style={{ borderRadius: 12, marginBottom: 16 }} loading={linksLoading}>
        <Flex gap={20} wrap="wrap" align="flex-start">
          <Flex vertical align="center" gap={8} style={{ minWidth: 148 }}>
            <div ref={qrCanvasRef}>
              <QRCode
                type="canvas"
                value={publicUrl || "https://"}
                size={140}
                status={
                  publicUrl ? (link?.isActive ? "active" : "expired") : "loading"
                }
                color={THEME}
                bgColor="#fff"
                bordered
                style={{ borderRadius: 10 }}
              />
            </div>
            <Text type="secondary" style={{ fontSize: 12, textAlign: "center" }}>
              <QrcodeOutlined /> Scan to open form
            </Text>
            {publicUrl && link?.isActive ? (
              <Button
                size="small"
                type="link"
                icon={<DownloadOutlined />}
                onClick={() => {
                  const canvas = qrCanvasRef.current?.querySelector("canvas");
                  if (!canvas) return;
                  const a = document.createElement("a");
                  a.download = `${slug}-form-qr.png`;
                  a.href = canvas.toDataURL("image/png");
                  a.click();
                }}
              >
                Download QR
              </Button>
            ) : null}
          </Flex>

          <Flex vertical gap={12} style={{ flex: 1, minWidth: 260 }}>
            <Flex justify="space-between" align="center" wrap="wrap" gap={12}>
              <Text strong>
                {isOnboarding ? "Onboarding form link" : "Retirement form link"}
              </Text>
              <Space>
                <Text type="secondary">Accepting responses</Text>
                <Switch
                  checked={Boolean(link?.isActive)}
                  disabled={!canEdit || !link}
                  loading={toggling}
                  onChange={handleToggle}
                />
              </Space>
            </Flex>
            <Input
              readOnly
              value={publicUrl}
              placeholder="Generating link…"
              addonAfter={
                <CopyOutlined
                  onClick={copyLink}
                  style={{ cursor: publicUrl ? "pointer" : "not-allowed" }}
                />
              }
            />
            <Space wrap>
              <Button
                icon={<CopyOutlined />}
                onClick={copyLink}
                disabled={!publicUrl}
              >
                Copy link
              </Button>
              <Button
                icon={<ExportOutlined />}
                disabled={!publicUrl}
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open form
              </Button>
              {canEdit && (
                <Popconfirm
                  title="Replace this link?"
                  description="Anyone with the old URL will no longer be able to submit."
                  onConfirm={handleRegenerate}
                >
                  <Button icon={<ReloadOutlined />} loading={regenerating}>
                    Generate new link
                  </Button>
                </Popconfirm>
              )}
            </Space>
          </Flex>
        </Flex>
      </Card>

      <FilterBar>
        <Input
          placeholder="Search name, email, phone, tech ID, city"
          prefix={<SearchOutlined style={{ color: "#bfbfbf" }} />}
          style={{ width: 320, borderRadius: 8 }}
          value={search}
          allowClear
          onChange={(e) => {
            setSearch(e.target.value);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
        />
        <Select
          value={status}
          allowClear
          placeholder="All statuses"
          style={{ width: 180 }}
          onChange={(v) => {
            setStatus(v || undefined);
            setPagination((p) => ({ ...p, page: 1 }));
          }}
          options={[
            { value: "PENDING", label: "Pending" },
            { value: "APPROVED", label: "Approved" },
            { value: "REJECTED", label: "Rejected" },
          ]}
        />
      </FilterBar>

      <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 12 }}>
        <DataTable
          dataSource={submissionsRes?.data?.data || []}
          columns={columns}
          meta={submissionsRes?.data?.meta}
          loading={isFetching}
          rowKey="id"
          scroll={{ x: isOnboarding ? 980 : 1200 }}
          onChange={(p, l) => setPagination({ page: p, limit: l })}
        />
      </Card>

      <Modal
        open={Boolean(approveRow)}
        title="Approve onboarding"
        okText="Create employee"
        okButtonProps={{
          loading: approvingOnboard,
          style: { background: THEME, borderColor: THEME },
        }}
        onOk={handleApproveOnboarding}
        onCancel={() => {
          setApproveRow(null);
          approveForm.resetFields();
        }}
        destroyOnClose
      >
        <Paragraph type="secondary">
          {approveRow?.fullName} · {approveRow?.email} · {approveRow?.phone}
        </Paragraph>
        <Form form={approveForm} layout="vertical">
          <Form.Item
            name="orgRoleId"
            label="Technician role group"
            rules={[{ required: true, message: "Select a role group" }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={orgRoleOptions}
              placeholder="e.g. Field Technician"
            />
          </Form.Item>
          <Form.Item
            name="canViewAllBranches"
            label="Company-wide branch access"
            valuePropName="checked"
          >
            <Switch disabled={!isSystemAdmin} />
          </Form.Item>
          <Form.Item
            name="branchIds"
            label="Assigned branches"
            rules={
              viewAll
                ? []
                : [{ required: true, message: "Select at least one branch" }]
            }
          >
            <Select
              mode="multiple"
              options={branchOptions}
              disabled={viewAll}
              placeholder="Select branches"
            />
          </Form.Item>
          <Form.Item
            name="primaryBranchId"
            label="Primary branch"
            rules={
              viewAll
                ? []
                : [{ required: true, message: "Select a primary branch" }]
            }
          >
            <Select
              options={branchOptions.filter((o) => branchIds.includes(o.value))}
              disabled={viewAll || !branchIds.length}
              placeholder="Select primary branch"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(passwordModal)}
        title="Employee created"
        footer={[
          <Button
            key="ok"
            type="primary"
            style={{ background: THEME, border: "none" }}
            onClick={() => setPasswordModal(null)}
          >
            Done
          </Button>,
        ]}
        onCancel={() => setPasswordModal(null)}
      >
        <Paragraph>
          {passwordModal?.name} is now in Current Employees
          {passwordModal?.techId ? ` as ${passwordModal.techId}` : ""}. Share
          this temporary password once, then ask them to change it on first login:
        </Paragraph>
        <Input.Password value={passwordModal?.password || ""} readOnly />
      </Modal>

      <Modal
        open={Boolean(returnDocsRow)}
        title="Upload return documents"
        okText="Upload all & email"
        width={620}
        okButtonProps={{
          loading: uploadingReturn,
          style: { background: THEME, borderColor: THEME },
        }}
        onOk={handleUploadReturnDocs}
        onCancel={() => {
          setReturnDocsRow(null);
          setFilesByType({});
          returnForm.resetFields();
        }}
        destroyOnClose
      >
        <Paragraph type="secondary" style={{ marginBottom: 12 }}>
          {returnDocsRow?.fullName} · {returnDocsRow?.techId} ·{" "}
          {returnDocsRow?.email || "no email"}
        </Paragraph>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Upload every document below in one go"
          description={
            (returnDocsRow?.requestedReturnDocs || []).length
              ? `Employee asked for: ${(returnDocsRow.requestedReturnDocs || [])
                  .map((c) => HR_RETURN_DOC_LABEL[c] || c)
                  .join(", ")}. Add a file under each type, then click Upload all & email.`
              : "Add a file under each document type, then upload once."
          }
        />
        {(returnDocsRow?.attachments || []).length > 0 && (
          <List
            size="small"
            style={{ marginBottom: 16 }}
            header={<Text strong>Already uploaded</Text>}
            dataSource={returnDocsRow.attachments}
            renderItem={(item) => (
              <List.Item
                actions={[
                  <Button
                    key="dl"
                    type="link"
                    size="small"
                    icon={<DownloadOutlined />}
                    onClick={() =>
                      downloadWithAuth(
                        `${apiBase}/hr-forms/submissions/${returnDocsRow.id}/attachments/${item.id}/download`,
                        item.fileName,
                        authToken,
                      ).catch((err) =>
                        notify("error", {
                          message: "Download failed",
                          description: err.message,
                        }),
                      )
                    }
                  >
                    Download
                  </Button>,
                ]}
              >
                {HR_RETURN_DOC_LABEL[item.docType] || item.docType}: {item.fileName}
              </List.Item>
            )}
          />
        )}
        <Form form={returnForm} layout="vertical">
          {returnUploadTypes.map((docType) => {
            const already = (returnDocsRow?.attachments || []).filter(
              (a) => a.docType === docType,
            );
            return (
              <Form.Item
                key={docType}
                label={
                  <Space>
                    <Text strong>{HR_RETURN_DOC_LABEL[docType] || docType}</Text>
                    {already.length > 0 ? (
                      <Tag color="green">{already.length} on file</Tag>
                    ) : (
                      <Tag>Needed</Tag>
                    )}
                  </Space>
                }
                style={{ marginBottom: 16 }}
              >
                <Upload
                  beforeUpload={() => false}
                  maxCount={3}
                  fileList={filesByType[docType] || []}
                  onChange={({ fileList }) =>
                    setFilesByType((prev) => ({
                      ...prev,
                      [docType]: fileList,
                    }))
                  }
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                >
                  <Button icon={<UploadOutlined />}>
                    Select file{already.length ? " (add more)" : ""}
                  </Button>
                </Upload>
              </Form.Item>
            );
          })}
        </Form>
      </Modal>
    </>
  );
}
