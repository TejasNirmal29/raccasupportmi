import React, { useEffect, useMemo, useState } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Row,
  Col,
  DatePicker,
  Select,
  Space,
  Upload,
  Typography,
  Alert,
} from "antd";
import { UploadOutlined } from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import dayjs from "dayjs";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading, PageEmpty } from "@components/PageStates";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import BranchCreateBanner from "@components/BranchCreateBanner";
import { useNotifier } from "@components/NotificationProvider";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import {
  useCreateCustomerPoMutation,
  useGetCustomerPoByIdQuery,
  useUpdateCustomerPoMutation,
} from "@redux/api/customerPoApi";
import { useListQuotationsQuery } from "@redux/api/quotationApi";
import {
  customerPoBasePath,
  purchaseOrderBasePath,
} from "@helpers/portalPaths";

const { Text } = Typography;
const BRAND = "#9333ea";

export default function CustomerPoCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const customerPoBase = customerPoBasePath(pathname);
  const poHubPath = `${purchaseOrderBasePath(pathname)}?tab=customer`;
  const notify = useNotifier();
  const [form] = Form.useForm();
  const { can } = useModulePermission();
  const canViewQuotations = can(MODULE.QUOTATIONS, "view");
  const { branches, createBranchId, canViewAll, membershipError, selectedBranchId } =
    useBranch();
  const [quoteSearch, setQuoteSearch] = useState("");
  const [debouncedQuoteSearch] = useDebounce(quoteSearch, 400);
  const [customerSeed, setCustomerSeed] = useState(null);
  const [customerSelectKey, setCustomerSelectKey] = useState(0);

  const watchedBranchId = Form.useWatch("branchId", form);

  const {
    data: poRes,
    isLoading: loadingPo,
    isError: poLoadError,
    error: poError,
  } = useGetCustomerPoByIdQuery(id, { skip: !isEdit });
  const po = poRes?.data;

  const [createPo, { isLoading: creating }] = useCreateCustomerPoMutation();
  const [updatePo, { isLoading: updating }] = useUpdateCustomerPoMutation();
  const saving = creating || updating;

  // /branches/me already scopes options: view-all → all active; else membership only.
  // Technicians never hit this page (SUPER_ADMIN routes), but the same membership
  // list is used for org-role admins without canViewAllBranches.
  const branchOptions = useMemo(() => {
    const byId = new Map(
      branches.map((b) => [
        b.id,
        {
          value: b.id,
          label: b.code ? `${b.name} (${b.code})` : b.name,
        },
      ]),
    );
    // Edit edge case: keep current branch visible if memberships changed.
    if (po?.branch?.id && !byId.has(po.branch.id)) {
      byId.set(po.branch.id, {
        value: po.branch.id,
        label: po.branch.code
          ? `${po.branch.name} (${po.branch.code})`
          : po.branch.name,
        disabled: true,
      });
    }
    return Array.from(byId.values());
  }, [branches, po?.branch]);

  const singleBranchOnly = !canViewAll && branchOptions.length === 1;
  const branchSelectDisabled = singleBranchOnly || membershipError;
  const quoteBranchId = watchedBranchId || createBranchId || undefined;

  const { data: quotesRes } = useListQuotationsQuery({
    page: 1,
    limit: 25,
    search: debouncedQuoteSearch || undefined,
    branchId: quoteBranchId,
  }, { skip: !canViewQuotations });

  const quoteOptions = useMemo(() => {
    const byId = new Map();
    if (po?.quotation?.id) {
      byId.set(po.quotation.id, {
        value: po.quotation.id,
        label: po.quotation.quoteNo,
      });
    }
    for (const q of quotesRes?.data?.data ?? []) {
      byId.set(q.id, {
        value: q.id,
        label: `${q.quoteNo}${q.customer?.companyName ? ` · ${q.customer.companyName}` : ""}`,
      });
    }
    return Array.from(byId.values());
  }, [quotesRes, po?.quotation]);

  useEffect(() => {
    if (!po) return;
    form.setFieldsValue({
      poNumber: po.poNumber,
      customerId: po.customerId,
      branchId: po.branchId,
      quotationId: po.quotationId || undefined,
      receivedDate: po.receivedDate ? dayjs(po.receivedDate) : undefined,
      status: po.status,
      notes: po.notes || undefined,
    });
    setCustomerSeed(po.customer ?? null);
    setCustomerSelectKey((k) => k + 1);
  }, [po, form]);

  const syncStatusWithQuotation = (quotationId) => {
    if (!isEdit) return;
    const status = form.getFieldValue("status");
    if (quotationId && status === "RECEIVED") {
      form.setFieldsValue({ status: "LINKED" });
    } else if (!quotationId && status === "LINKED") {
      form.setFieldsValue({ status: "RECEIVED" });
    }
  };

  const onBranchChange = () => {
    // Quotation list is still branch-scoped; customer search is global.
    if (canViewQuotations) {
      form.setFieldsValue({ quotationId: undefined });
      syncStatusWithQuotation(undefined);
    }
    setQuoteSearch("");
  };

  useEffect(() => {
    if (isEdit) return;
    const next =
      (singleBranchOnly ? branchOptions[0]?.value : null) ||
      createBranchId ||
      selectedBranchId ||
      branchOptions[0]?.value;
    if (next && !form.getFieldValue("branchId")) {
      form.setFieldsValue({ branchId: next });
    }
  }, [
    isEdit,
    createBranchId,
    selectedBranchId,
    singleBranchOnly,
    branchOptions,
    form,
  ]);

  const onFinish = async (values) => {
    if (membershipError) {
      notify("error", {
        message: "No branch assigned",
        description: "Contact an administrator to get branch access.",
      });
      return;
    }
    try {
      if (isEdit) {
        await updatePo({
          id,
          poNumber: values.poNumber.trim(),
          customerId: values.customerId,
          branchId: values.branchId,
          ...(canViewQuotations && {
            quotationId: values.quotationId || null,
          }),
          receivedDate: values.receivedDate.format("YYYY-MM-DD"),
          status: values.status,
          notes: values.notes?.trim() || null,
        }).unwrap();
        notify("success", { message: "Customer PO updated" });
        navigate(`${customerPoBase}/${id}`);
        return;
      }

      const file = values.file?.[0]?.originFileObj;
      const payload = {
        poNumber: values.poNumber.trim(),
        customerId: values.customerId,
        ...(canViewQuotations && {
          quotationId: values.quotationId || null,
        }),
        receivedDate: values.receivedDate.format("YYYY-MM-DD"),
        notes: values.notes?.trim() || null,
        ...(file ? { file } : {}),
        branchId: values.branchId || createBranchId || undefined,
      };

      const created = await createPo(payload).unwrap();
      notify("success", { message: "Customer PO registered" });
      const newId = created?.data?.id;
      navigate(
        newId ? `${customerPoBase}/${newId}` : poHubPath,
      );
    } catch (err) {
      notify("error", {
        message: isEdit ? "Update failed" : "Create failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isEdit && loadingPo) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Customer PO"
          subtitle="Loading…"
          roleTag="Sales"
          backPath={poHubPath}
        >
          <PageLoading tip="Loading customer PO…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isEdit && (poLoadError || !po)) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Customer PO"
          subtitle="Not found"
          roleTag="Sales"
          backPath={poHubPath}
        >
          <PageEmpty
            title="Customer PO not found"
            description={
              Helpers.errorHandler(poError) ||
              "This customer purchase order could not be loaded."
            }
            actionLabel="Back to list"
            onAction={() => navigate(poHubPath)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={isEdit ? "Edit Customer PO" : "Register Customer PO"}
        subtitle={
          isEdit
            ? po?.poNumber
            : "Link a customer purchase order to a quotation"
        }
        roleTag="Sales"
        backPath={
          isEdit
            ? `${customerPoBase}/${id}`
            : poHubPath
        }
      >
        {!isEdit && <BranchCreateBanner style={{ marginBottom: 16 }} />}

        {membershipError ? (
          <PageEmpty
            title="No branch assigned"
            description="Contact an administrator to get branch access before registering a Customer PO."
            actionLabel="Back to list"
            onAction={() => navigate(poHubPath)}
          />
        ) : (
        <Card style={{ borderRadius: 12 }}>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            initialValues={{
              receivedDate: dayjs(),
              branchId: createBranchId || undefined,
            }}
          >
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="poNumber"
                  label="Customer PO Number"
                  rules={[{ required: true, message: "Enter PO number" }]}
                >
                  <Input placeholder="e.g. CUST-PO-1042" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="receivedDate"
                  label="Received Date"
                  rules={[{ required: true }]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="branchId"
                  label="Branch"
                  rules={[{ required: true, message: "Select branch" }]}
                  extra={
                    singleBranchOnly
                      ? "Locked to your assigned branch"
                      : canViewAll
                        ? "You can assign any active branch"
                        : "Only branches assigned to your account are listed"
                  }
                >
                  <Select
                    showSearch
                    optionFilterProp="label"
                    placeholder="Select branch"
                    disabled={branchSelectDisabled}
                    options={branchOptions}
                    onChange={onBranchChange}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="customerId"
                  label="Customer"
                  rules={[{ required: true, message: "Select customer" }]}
                >
                  <CustomerSearchSelect
                    key={customerSelectKey}
                    initialCustomer={customerSeed}
                    allowCreate={can(MODULE.CUSTOMERS, "create")}
                  />
                </Form.Item>
              </Col>
              {canViewQuotations && (
                <Col xs={24} md={12}>
                  <Form.Item name="quotationId" label="Link Quotation">
                    <Select
                      allowClear
                      showSearch
                      filterOption={false}
                      onSearch={setQuoteSearch}
                      options={quoteOptions}
                      placeholder="Search quotation (optional)"
                      notFoundContent={
                        quoteSearch.length < 1
                          ? "Type to search quotations"
                          : "No quotations found"
                      }
                      onChange={(value) => syncStatusWithQuotation(value)}
                    />
                  </Form.Item>
                </Col>
              )}
              {isEdit && (
                <Col xs={24} md={12}>
                  <Form.Item name="status" label="Status">
                    <Select
                      options={[
                        { value: "RECEIVED", label: "Received" },
                        { value: "LINKED", label: "Linked" },
                        { value: "ARCHIVED", label: "Archived" },
                      ]}
                    />
                  </Form.Item>
                </Col>
              )}
              {!isEdit && (
              <Col xs={24} md={12}>
                <Form.Item
                  name="file"
                  label="PO Document"
                  valuePropName="fileList"
                  getValueFromEvent={(e) =>
                    Array.isArray(e) ? e : e?.fileList?.slice(-1)
                  }
                    extra="PDF or image of the customer PO. Uploaded with the record on save."
                >
                  <Upload beforeUpload={() => false} maxCount={1}>
                    <Button icon={<UploadOutlined />}>Select file</Button>
                  </Upload>
                </Form.Item>
              </Col>
              )}
              {isEdit && po?.fileName && (
                <Col xs={24} md={12}>
                  <Form.Item label="PO Document">
                    <Alert
                      type="info"
                      showIcon
                      message={`Attached: ${po.fileName}`}
                      description="File replacement is not available on edit. Delete and re-register if you need a new attachment."
                    />
                  </Form.Item>
                </Col>
              )}
              <Col span={24}>
                <Form.Item name="notes" label="Notes">
                  <Input.TextArea rows={2} />
                </Form.Item>
              </Col>
            </Row>

            <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
              {canViewQuotations
                ? "Linking a quotation marks the PO as linked when saved. Leave quotation empty if the PO is not linked yet."
                : "Quotation search requires Quotes view access. Existing links will be preserved."}
            </Text>

            <Space>
              <Button
                type="primary"
                htmlType="submit"
                loading={saving}
                style={{ background: BRAND, borderColor: BRAND }}
              >
                {isEdit ? "Save Changes" : "Register PO"}
              </Button>
              <Button onClick={() => navigate(-1)}>Cancel</Button>
            </Space>
          </Form>
        </Card>
        )}
      </PageShell>
    </AppLayout>
  );
}
