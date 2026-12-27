import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Checkbox,
  Row,
  Col,
  DatePicker,
  Select,
  Space,
  Upload,
  Typography,
  Alert,
} from "antd";
import {
  DeleteOutlined,
  EyeOutlined,
  PlusOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useLocation, useSearchParams } from "react-router-dom";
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
  buildCustomerPoLinesPayload,
  validateCustomerPoLines,
} from "./lineValidation";
import {
  useCreateCustomerPoMutation,
  useGetCustomerPoByIdQuery,
  useUpdateCustomerPoMutation,
  useGetCatalogProductsQuery,
  useLazyDownloadCustomerPoFileQuery,
} from "@redux/api/customerPoApi";
import {
  useGetQuotationByIdQuery,
  useListQuotationsQuery,
} from "@redux/api/quotationApi";
import {
  customerPoBasePath,
  purchaseOrderBasePath,
} from "@helpers/portalPaths";
import CustomerPoLineRow from "./CustomerPoLineRow";

const { Text } = Typography;
const BRAND = "#9333ea";

function mapQuotationLineItemsToPoLines(lineItems) {
  const quoteLines = (lineItems ?? []).filter(
    (l) => l.lineType === "PRODUCT" && l.productId,
  );
  if (quoteLines.length === 0) return [];
  const byProduct = new Map();
  quoteLines.forEach((l) => {
    const qty = Number(l.quantity) || 0;
    if (qty <= 0) return;
    const prev = byProduct.get(l.productId);
    if (prev) {
      prev.orderedQty += qty;
    } else {
      byProduct.set(l.productId, {
        key: `q-${l.productId}`,
        productId: l.productId,
        description: l.description || l.product?.name || "",
        sku: l.sku ?? l.product?.sku ?? null,
        uom: l.uom ?? l.product?.unit ?? null,
        hsnSac: l.hsnSac ?? l.product?.hsnSac ?? null,
        orderedQty: qty,
        dispatchedQty: 0,
        draftReservedQty: 0,
      });
    }
  });
  return Array.from(byProduct.values());
}

export default function CustomerPoCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const prefillQuotationId = !isEdit ? searchParams.get("quotationId") : null;
  const prefillCustomerId = !isEdit ? searchParams.get("customerId") : null;
  const prefillBranchId = !isEdit ? searchParams.get("branchId") : null;
  const prefillAppliedRef = useRef(false);
  const customerPoBase = customerPoBasePath(pathname);
  const poHubPath = `${purchaseOrderBasePath(pathname)}?tab=customer`;
  const notify = useNotifier();
  const [form] = Form.useForm();
  const { can } = useModulePermission();
  const canViewQuotations = can(MODULE.QUOTATIONS, "view");
  const {
    branches,
    createBranchId,
    canViewAll,
    membershipError,
    selectedBranchId,
    isLoading: branchLoading,
  } = useBranch();
  const [quoteSearch, setQuoteSearch] = useState("");
  const [debouncedQuoteSearch] = useDebounce(quoteSearch, 400);
  const [customerSeed, setCustomerSeed] = useState(null);
  const [customerSelectKey, setCustomerSelectKey] = useState(0);
  const [selectedQuotationIdForCustomer, setSelectedQuotationIdForCustomer] =
    useState(null);

  const watchedCustomerId = Form.useWatch("customerId", form);

  const {
    data: poRes,
    isLoading: loadingPo,
    isError: poLoadError,
    error: poError,
  } = useGetCustomerPoByIdQuery(id, { skip: !isEdit });
  const [lines, setLines] = useState([]);
  const [productSearch, setProductSearch] = useState("");
  const [debouncedProductSearch] = useDebounce(productSearch, 300);
  const trimmedProductSearch = debouncedProductSearch.trim();
  const { data: productsRes, isFetching: searchingProducts } =
    useGetCatalogProductsQuery(
      { q: trimmedProductSearch, limit: 50 },
      {
        skip:
          trimmedProductSearch.length === 0 ||
          trimmedProductSearch.length > 100,
      },
    );
  const catalogProducts = useMemo(
    () =>
      (productsRes?.data ?? productsRes?.items ?? []).filter(
        (p) => p.isActive !== false,
      ),
    [productsRes],
  );
  const catalogProductMap = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p])),
    [catalogProducts],
  );
  const selectedProductIds = useMemo(
    () => new Set(lines.map((l) => l.productId).filter(Boolean)),
    [lines],
  );

  const po = poRes?.data;

  const [createPo, { isLoading: creating }] = useCreateCustomerPoMutation();
  const [updatePo, { isLoading: updating }] = useUpdateCustomerPoMutation();
  const [downloadCustomerPoFile, { isFetching: downloadingFile }] =
    useLazyDownloadCustomerPoFileQuery();
  const [removeExistingFile, setRemoveExistingFile] = useState(false);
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
  const hasLinkedDc = Boolean(isEdit && (po?.deliveryChallans?.length ?? 0) > 0);
  const hasNonDraftLinkedDc = Boolean(
    isEdit && (po?.deliveryChallans ?? []).some((dc) => dc.status !== "DRAFT"),
  );
  const branchSelectDisabled = singleBranchOnly || membershipError || hasLinkedDc;
  const { data: prefillQuoteRes } = useGetQuotationByIdQuery(
    prefillQuotationId,
    { skip: !prefillQuotationId || !canViewQuotations },
  );
  const prefillQuote = prefillQuoteRes?.data;

  const { data: quotesRes } = useListQuotationsQuery({
    page: 1,
    limit: 25,
    search: debouncedQuoteSearch || undefined,
    customerId: watchedCustomerId || undefined,
  }, { skip: !canViewQuotations });

  const { data: selectedQuoteDetailRes } = useGetQuotationByIdQuery(
    selectedQuotationIdForCustomer,
    { skip: !selectedQuotationIdForCustomer || !canViewQuotations },
  );

  const quoteOptions = useMemo(() => {
    const byId = new Map();
    if (po?.quotation?.id) {
      byId.set(po.quotation.id, {
        value: po.quotation.id,
        label: po.quotation.quoteNo,
        customerId: po.quotation.customerId ?? po.customerId ?? null,
        customer: po.quotation.customer ?? po.customer ?? null,
      });
    }
    if (prefillQuote?.id) {
      byId.set(prefillQuote.id, {
        value: prefillQuote.id,
        label: `${prefillQuote.quoteNo}${prefillQuote.customer?.companyName ? ` · ${prefillQuote.customer.companyName}` : ""}`,
        customerId: prefillQuote.customerId ?? prefillQuote.customer?.id ?? null,
        customer: prefillQuote.customer ?? null,
      });
    }
    for (const q of quotesRes?.data?.data ?? []) {
      byId.set(q.id, {
        value: q.id,
        label: `${q.quoteNo}${q.customer?.companyName ? ` · ${q.customer.companyName}` : ""}`,
        customerId: q.customerId ?? q.customer?.id ?? null,
        customer: q.customer ?? null,
      });
    }
    return Array.from(byId.values());
  }, [quotesRes, po?.quotation, po?.customerId, po?.customer, prefillQuote]);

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
    setLines(
      (po.lines ?? []).map((l, idx) => ({
        key: l.id || `line-${idx}`,
        id: l.id,
        productId: l.productId,
        description: l.description,
        sku: l.sku ?? null,
        uom: l.uom ?? null,
        hsnSac: l.hsnSac ?? null,
        orderedQty: Number(l.orderedQty) || 1,
        dispatchedQty: Number(l.dispatchedQty) || 0,
        draftReservedQty: Number(l.draftReservedQty) || 0,
      })),
    );
    setCustomerSeed(po.customer ?? null);
    setCustomerSelectKey((k) => k + 1);
  }, [po, form]);

  useEffect(() => {
    if (isEdit || prefillAppliedRef.current || !prefillQuote || branchLoading) {
      return;
    }
    prefillAppliedRef.current = true;
    const candidateBranchId = prefillQuote.branchId || prefillBranchId;
    const hasBranchAccess =
      candidateBranchId &&
      branchOptions.some((b) => b.value === candidateBranchId);
    const nextValues = {
      quotationId: prefillQuote.id,
      customerId: prefillQuote.customerId || prefillCustomerId || undefined,
    };
    if (hasBranchAccess) {
      nextValues.branchId = candidateBranchId;
    }
    form.setFieldsValue(nextValues);
    if (prefillQuote.customer) {
      setCustomerSeed(prefillQuote.customer);
      setCustomerSelectKey((k) => k + 1);
    }
    const mappedLines = mapQuotationLineItemsToPoLines(prefillQuote.lineItems);
    if (mappedLines.length > 0) {
      setLines(mappedLines);
    }
  }, [
    isEdit,
    prefillQuote,
    prefillCustomerId,
    prefillBranchId,
    branchLoading,
    branchOptions,
    form,
  ]);

  const syncStatusWithQuotation = (quotationId) => {
    if (!isEdit) return;
    const status = form.getFieldValue("status");
    if (quotationId && status === "RECEIVED") {
      form.setFieldsValue({ status: "LINKED" });
    } else if (!quotationId && status === "LINKED") {
      form.setFieldsValue({ status: "RECEIVED" });
    }
  };

  useEffect(() => {
    const quote = selectedQuoteDetailRes?.data;
    if (!quote || quote.id !== selectedQuotationIdForCustomer) return;
    const nextCustomerId = quote.customerId || quote.customer?.id;
    if (nextCustomerId) {
      form.setFieldsValue({ customerId: nextCustomerId });
    }
    if (quote.customer) {
      setCustomerSeed(quote.customer);
      setCustomerSelectKey((k) => k + 1);
    }
    const mappedLines = mapQuotationLineItemsToPoLines(quote.lineItems);
    if (mappedLines.length === 0) {
      message.info("Selected quotation has no product lines to load.");
    } else if (lines.length === 0) {
      setLines(mappedLines);
    } else {
      Modal.confirm({
        title: "Replace existing PO lines?",
        content:
          "This quotation has product lines. Replace the current PO lines with lines from the selected quotation?",
        okText: "Replace Lines",
        cancelText: "Keep Current Lines",
        onOk: () => setLines(mappedLines),
      });
    }
    setSelectedQuotationIdForCustomer(null);
  }, [selectedQuoteDetailRes, selectedQuotationIdForCustomer, form, lines.length]);

  const onQuotationChange = (value, option) => {
    syncStatusWithQuotation(value);
    if (!value) {
      setSelectedQuotationIdForCustomer(null);
      return;
    }
    const nextCustomerId = option?.customerId || option?.customer?.id;
    const nextCustomer = option?.customer || null;
    if (nextCustomerId) {
      form.setFieldsValue({ customerId: nextCustomerId });
    }
    if (nextCustomer) {
      setCustomerSeed(nextCustomer);
      setCustomerSelectKey((k) => k + 1);
    }
    setSelectedQuotationIdForCustomer(value);
  };

  const onBranchChange = () => {
    setQuoteSearch("");
  };

  const onCustomerChange = () => {
    const currentQuotationId = form.getFieldValue("quotationId");
    if (currentQuotationId) {
      form.setFieldsValue({ quotationId: undefined });
      syncStatusWithQuotation(undefined);
    }
    setSelectedQuotationIdForCustomer(undefined);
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
    const lineValidation = validateCustomerPoLines(lines);
    if (!lineValidation.valid) {
      notify("error", {
        message: lineValidation.message,
        description: lineValidation.description,
      });
      return;
    }
    const validLines = buildCustomerPoLinesPayload(lines);

    try {
      if (isEdit) {
        const file = values.file?.[0]?.originFileObj;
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
          lines: validLines,
          ...(file
            ? { file }
            : removeExistingFile
              ? { removeFile: true }
              : {}),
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
        ...(validLines.length > 0 ? { lines: validLines } : {}),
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
            onValuesChange={(changedValues) => {
              if ("customerId" in changedValues) {
                onCustomerChange(changedValues.customerId);
              }
            }}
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
                    hasLinkedDc
                      ? "Branch cannot be changed because this Customer PO is linked to a Delivery Challan"
                      : singleBranchOnly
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
                  extra={
                    hasNonDraftLinkedDc
                      ? "Customer cannot be changed because this Customer PO has non-draft Delivery Challans"
                      : hasLinkedDc
                        ? "Changing customer will automatically update linked draft Delivery Challans"
                        : undefined
                  }
                >
                  <CustomerSearchSelect
                    key={customerSelectKey}
                    initialCustomer={customerSeed}
                    disabled={hasNonDraftLinkedDc}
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
                      onChange={onQuotationChange}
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
              <Col xs={24} md={12}>
                <Form.Item
                  name="file"
                  label={isEdit && po?.fileName ? "Replace PO Document" : "PO Document"}
                  valuePropName="fileList"
                  getValueFromEvent={(e) => {
                    const nextList = Array.isArray(e) ? e : e?.fileList?.slice(-1);
                    if (nextList?.length > 0) {
                      setRemoveExistingFile(false);
                    }
                    return nextList;
                  }}
                  extra="PDF, JPG, PNG, or WEBP (max 10 MB). Uploaded with the record on save."
                >
                  <Upload
                    beforeUpload={() => false}
                    maxCount={1}
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                  >
                    <Button icon={<UploadOutlined />}>
                      {isEdit && po?.fileName ? "Select replacement file" : "Select file"}
                    </Button>
                  </Upload>
                </Form.Item>
              </Col>
              {isEdit && po?.fileName && (
                <Col xs={24} md={12}>
                  <Form.Item label="Current PO Document">
                    {removeExistingFile ? (
                      <Alert
                        type="warning"
                        showIcon
                        message={`Marked for removal: ${po.fileName}`}
                        description="The existing attachment will be removed when you save changes."
                        action={
                          <Button
                            size="small"
                            onClick={() => setRemoveExistingFile(false)}
                          >
                            Undo
                          </Button>
                        }
                      />
                    ) : (
                      <Alert
                        type="info"
                        showIcon
                        message={`Attached: ${po.fileName}`}
                        action={
                          <Space size="small">
                            <Button
                              size="small"
                              icon={<EyeOutlined />}
                              loading={downloadingFile}
                              aria-label={`Preview or open ${po.fileName}`}
                              onClick={async () => {
                                const popup = window.open("", "_blank");
                                if (!popup) {
                                  notify("warning", {
                                    message: "Popup blocked",
                                    description:
                                      "Please allow popups for this site to preview the attachment.",
                                  });
                                  return;
                                }
                                popup.opener = null;
                                try {
                                  const blob = await downloadCustomerPoFile(id).unwrap();
                                  const url = URL.createObjectURL(blob);
                                  if (!popup.closed) {
                                    popup.location.href = url;
                                  }
                                  setTimeout(() => URL.revokeObjectURL(url), 60_000);
                                } catch (err) {
                                  if (!popup.closed) {
                                    popup.close();
                                  }
                                  notify("error", {
                                    message: "Could not open attachment",
                                    description: Helpers.errorHandler(err),
                                  });
                                }
                              }}
                            >
                              Preview / Open
                            </Button>
                            <Button
                              size="small"
                              danger
                              icon={<DeleteOutlined />}
                              aria-label={`Remove ${po.fileName}`}
                              onClick={() => {
                                setRemoveExistingFile(true);
                                form.setFieldValue("file", []);
                              }}
                            >
                              Remove
                            </Button>
                          </Space>
                        }
                      />
                    )}
                  </Form.Item>
                </Col>
              )}
              <Col span={24}>
                <Form.Item name="notes" label="Notes">
                  <Input.TextArea rows={2} />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Card
                  size="small"
                  title="Product Lines"
                  style={{ marginBottom: 16 }}
                >
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message="Lines with a description and no selected catalog product will link a matching catalog item or create a non-stock item on save. Technicians need Inventory Create permission to create new catalog items."
                  />
                  {lines.length === 0 ? (
                    <Text
                      type="secondary"
                      style={{
                        display: "block",
                        textAlign: "center",
                        padding: "16px 8px",
                      }}
                    >
                      No product lines added. Add catalog products or link a
                      quotation to seed them.
                    </Text>
                  ) : (
                    lines.map((record, idx) => (
                      <CustomerPoLineRow
                        key={record.key}
                        record={record}
                        serialNo={idx + 1}
                        isEdit={isEdit}
                        catalogProducts={catalogProducts}
                        catalogProductMap={catalogProductMap}
                        selectedProductIds={selectedProductIds}
                        searchingProducts={searchingProducts}
                        trimmedProductSearch={trimmedProductSearch}
                        onProductSearch={setProductSearch}
                        onSelectProduct={(lineKey, productId) => {
                          const p = catalogProductMap.get(productId);
                          setLines((prev) =>
                            prev.map((item) =>
                              item.key === lineKey
                                ? {
                                    ...item,
                                    productId,
                                    productName: p?.name || "",
                                    description:
                                      p?.description || p?.name || "",
                                    sku: p?.sku ?? null,
                                    uom: p?.unit ?? null,
                                    hsnSac: p?.hsnSac ?? null,
                                  }
                                : item,
                            ),
                          );
                        }}
                        onChangeDescription={(lineKey, val) => {
                          setLines((prev) =>
                            prev.map((item) =>
                              item.key === lineKey
                                ? { ...item, description: val }
                                : item,
                            ),
                          );
                        }}
                        onChangeOrderedQty={(lineKey, val) => {
                          setLines((prev) =>
                            prev.map((item) =>
                              item.key === lineKey
                                ? { ...item, orderedQty: val || 1 }
                                : item,
                            ),
                          );
                        }}
                        onChangeUom={(lineKey, val) => {
                          setLines((prev) =>
                            prev.map((item) =>
                              item.key === lineKey
                                ? { ...item, uom: val ?? null }
                                : item,
                            ),
                          );
                        }}
                        onRemove={(lineKey) => {
                          setLines((prev) =>
                            prev.filter((item) => item.key !== lineKey),
                          );
                        }}
                      />
                    ))
                  )}

                  <Button
                    type="dashed"
                    block
                    icon={<PlusOutlined />}
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        {
                          key: `new-${Date.now()}-${prev.length}`,
                          productId: undefined,
                          description: "",
                          sku: null,
                          uom: null,
                          hsnSac: null,
                          orderedQty: 1,
                          dispatchedQty: 0,
        draftReservedQty: 0,
                        },
                      ])
                    }
                  >
                    Add Product
                  </Button>
                </Card>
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
