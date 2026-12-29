import React, { useEffect, useState } from "react";
import {
  Descriptions,
  Tag,
  Button,
  Space,
  Spin,
  Typography,
  Card,
  Row,
  Col,
  Modal,
  Statistic,
  Alert,
  Dropdown,
} from "antd";
import {
  CopyOutlined,
  EditOutlined,
  DeleteOutlined,
  ShoppingCartOutlined,
  FileSearchOutlined,
  CalendarOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  MoreOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import useQuotationBasePath from "@hooks/useQuotationBasePath";
import {
  customerPoBasePath,
  purchaseEnquiryBasePath,
  purchaseOrderBasePath,
} from "@helpers/portalPaths";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  useGetQuotationByIdQuery,
  useDeleteQuotationMutation,
  useGetQuotationSettingsQuery,
  useDuplicateQuotationMutation,
  useUpdateQuotationMutation,
  useRescheduleQuotationFollowUpMutation,
  useCloseQuotationFromFollowUpMutation,
} from "@redux/api/quotationApi";
import { useCreatePurchaseOrderFromQuotationMutation } from "@redux/api/purchaseOrderApi";
import {
  useCreatePurchaseEnquiryFromQuotationMutation,
} from "@redux/api/purchaseEnquiryApi";
import VendorSelect from "@views/SuperAdmin/PurchaseOrders/VendorSelect";
import { useQuotationExport } from "../QuotationExportButtons";
import QuotationFollowUpModal from "../QuotationFollowUpModal";
import QuotationVersionTimeline from "./QuotationVersionTimeline";
import { QuotationStatusBadge } from "../design";
import {
  formatQuotationCurrency,
  formatQuotationDate,
  quotationUtcDayMs,
  quotationCloseReasonLabel,
  toPlainTextContent,
  canEditQuotationRecord,
  termsCategoryLabel,
} from "../quotationUtils";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";

const { Text, Title } = Typography;

function SummaryStat({ title, value, suffix, strong = false, formatter }) {
  return (
    <Card size="small" bordered={false} style={{ background: "#f7fbff", height: "100%" }}>
      <Statistic
        title={title}
        value={value}
        suffix={suffix}
        formatter={formatter}
        valueStyle={strong ? { fontWeight: 700 } : undefined}
      />
    </Card>
  );
}

export default function QuotationView() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotifier();
  const [modal, contextHolder] = Modal.useModal();
  const { canEdit, canDelete, canCreate } = useQuotationPermissions();
  const { can } = useModulePermission();
  const base = useQuotationBasePath();
  const { pathname } = useLocation();
  const enquiryBase = purchaseEnquiryBasePath(pathname);
  const poBase = purchaseOrderBasePath(pathname);
  const customerPoBase = customerPoBasePath(pathname);
  const userRole = useSelector((s) => s.auth?.user?.role);
  const isSuperAdmin = userRole === "SUPER_ADMIN";

  const { data: response, isLoading } = useGetQuotationByIdQuery(id);
  const { data: settingsRes } = useGetQuotationSettingsQuery();
  const [deleteQuotation, { isLoading: deleting }] = useDeleteQuotationMutation();
  const [duplicateQuotation, { isLoading: duplicating }] =
    useDuplicateQuotationMutation();
  const [updateQuotation, { isLoading: completingQuote }] =
    useUpdateQuotationMutation();
  const [rescheduleFollowUp, { isLoading: reschedulingFollowUp }] =
    useRescheduleQuotationFollowUpMutation();
  const [closeFromFollowUp, { isLoading: closingFollowUp }] =
    useCloseQuotationFromFollowUpMutation();
  const [createPoFromQuote, { isLoading: creatingPo }] =
    useCreatePurchaseOrderFromQuotationMutation();
  const [createEnquiryFromQuote, { isLoading: creatingEnquiry }] =
    useCreatePurchaseEnquiryFromQuotationMutation();
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poVendorId, setPoVendorId] = useState(undefined);
  const [followUpModalOpen, setFollowUpModalOpen] = useState(false);

  // Return from Vendors create page with a newly created vendor
  useEffect(() => {
    const vendorId = searchParams.get("vendorId");
    if (!vendorId) return;
    setPoVendorId(vendorId);
    setPoModalOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("vendorId");
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (searchParams.get("followUp") === "1") {
      setFollowUpModalOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("followUp");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const quotation = response?.data;
  const {
    canExport,
    pdfLoading,
    excelLoading,
    handleExport,
    openExcelModal,
    excelModal,
  } = useQuotationExport({
    quotationId: id,
    quoteNo: quotation?.quoteNo,
    issueDate: quotation?.issueDate,
    customerName: quotation?.customer?.companyName,
    subject: quotation?.notes,
  });
  const settings = settingsRes?.data;
  const gstEnabled = quotation?.gstEnabled !== false;
  const hasBuybacks = (quotation?.buybacks ?? []).length > 0;
  const buybackTotal = hasBuybacks
    ? Number(
        quotation.buybackTotal ??
          (quotation.buybacks ?? []).reduce(
            (sum, b) => sum + Math.abs(Number(b.totalCost ?? 0)),
            0,
          ),
      )
    : 0;
  const payableAmount = hasBuybacks
    ? Number(
        quotation.payableAmount ??
          Math.max(0, Number(quotation.grandTotal ?? 0) - buybackTotal),
      )
    : Number(quotation?.grandTotal ?? 0);
  const customerCreditDue = hasBuybacks
    ? Math.max(0, buybackTotal - Number(quotation.grandTotal ?? 0))
    : 0;
  const showSkuHsn = quotation?.showSkuHsn === true;
  const showUom = quotation?.showUom !== false;
  const showDiscount = quotation?.showDiscount === true;
  const templateNote = settings?.defaultTerms?.trim() || null;
  const displayNote = quotation?.terms?.trim() || templateNote;
  const noteIsTemplateDefault = !quotation?.terms?.trim() && Boolean(templateNote);
  const showEdit = canEdit && canEditQuotationRecord(quotation);
  const showDuplicate = canCreate && Boolean(quotation);
  const canCreatePo =
    isSuperAdmin &&
    can(MODULE.PURCHASE_ORDERS, "create") &&
    (quotation?.status === "SENT" || quotation?.status === "ACCEPTED");
  const canCreateCustomerPo =
    can(MODULE.CUSTOMER_POS, "create") && Boolean(quotation);
  const purchaseEnquiry = quotation?.purchaseEnquiry;
  const canManageEnquiry =
    isSuperAdmin && can(MODULE.PURCHASE_ENQUIRY, "view");
  const canCreateEnquiry =
    isSuperAdmin && can(MODULE.PURCHASE_ENQUIRY, "create");
  const showCreateEnquiryFromDraft =
    showEdit && quotation?.status === "DRAFT" && canCreateEnquiry;
  const showPurchaseEnquiryButton =
    canManageEnquiry &&
    purchaseEnquiry &&
    (quotation?.status === "SENT" || quotation?.status === "ACCEPTED");
  const showCreateEnquiryButton =
    canCreateEnquiry &&
    !purchaseEnquiry &&
    (quotation?.status === "SENT" || quotation?.status === "ACCEPTED");
  const showFollowUpActions =
    canEdit &&
    !quotation?.closeReason &&
    (quotation?.status === "SENT" || quotation?.status === "ACCEPTED");
  const followUpDue =
    showFollowUpActions &&
    quotation?.nextFollowUpAt &&
    quotationUtcDayMs(quotation.nextFollowUpAt) <= quotationUtcDayMs(new Date());

  const openPurchaseEnquiry = () => {
    if (!purchaseEnquiry?.id) return;
    navigate(`${enquiryBase}/${purchaseEnquiry.id}`);
  };

  const handleCompleteAndCreateEnquiry = async () => {
    try {
      const res = await updateQuotation({ id, status: "SENT" }).unwrap();
      const enquiry = res?.data?.purchaseEnquiry;
      notify("success", {
        message: "Quote completed",
        description: enquiry
          ? `Purchase enquiry ${enquiry.enqNo} created as draft.`
          : undefined,
      });
      if (enquiry?.id) {
        navigate(`${enquiryBase}/${enquiry.id}/edit`);
      }
    } catch (err) {
      notify("error", {
        message: "Failed to complete quote",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleRescheduleFollowUp = async (body) => {
    try {
      await rescheduleFollowUp({ id, ...body }).unwrap();
      setFollowUpModalOpen(false);
      notify("success", { message: "Follow-up rescheduled" });
    } catch (err) {
      notify("error", {
        message: "Failed to reschedule follow-up",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleCloseFromFollowUp = async (body) => {
    try {
      await closeFromFollowUp({ id, ...body }).unwrap();
      setFollowUpModalOpen(false);
      notify("success", { message: "Quote closed" });
    } catch (err) {
      notify("error", {
        message: "Failed to close quote",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleCreatePurchaseEnquiry = async () => {
    try {
      const res = await createEnquiryFromQuote({ quotationId: id }).unwrap();
      const enquiry = res?.data;
      notify("success", {
        message: "Purchase enquiry created",
        description: enquiry?.enqNo
          ? `${enquiry.enqNo} saved as draft.`
          : undefined,
      });
      if (enquiry?.id) {
        navigate(`${enquiryBase}/${enquiry.id}/edit`);
      }
    } catch (err) {
      notify("error", {
        message: "Failed to create purchase enquiry",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteQuotation(id).unwrap();
      notify("success", { message: "Quotation deleted" });
      navigate(base);
    } catch (err) {
      notify("error", {
        message: "Delete failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const confirmDelete = () => {
    modal.confirm({
      title: "Delete quotation?",
      content: `This will permanently delete ${quotation?.quoteNo ?? "this quotation"}.`,
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: handleDelete,
    });
  };

  const handleDuplicate = async () => {
    try {
      const res = await duplicateQuotation(id).unwrap();
      const newId = res?.data?.id;
      notify("success", { message: "Duplicated as a new draft" });
      if (newId) navigate(`${base}/${newId}/edit`);
      else navigate(base);
    } catch (err) {
      notify("error", {
        message: "Failed to duplicate",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const openCreatePo = () => {
    setPoVendorId(undefined);
    setPoModalOpen(true);
  };

  const handleCreatePo = async () => {
    if (!poVendorId) {
      notify("error", { message: "Select a vendor" });
      return;
    }
    try {
      const res = await createPoFromQuote({
        quotationId: id,
        vendorId: poVendorId,
      }).unwrap();
      setPoModalOpen(false);
      notify("success", {
        message: "Purchase order created",
        description: res?.data?.poNo
          ? `PO ${res.data.poNo} created. Quotation marked CONVERTED.`
          : "Quotation marked CONVERTED.",
      });
      if (res?.data?.id) {
        navigate(`${poBase}/${res.data.id}`);
      }
    } catch (err) {
      notify("error", {
        message: "Create PO failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell
          title="Quotation"
          subtitle="Loading..."
          roleTag="Sales"
          backPath={base}
        >
          <div style={{ textAlign: "center", padding: 48 }}>
            <Spin size="large" />
          </div>
        </PageShell>
      </AppLayout>
    );
  }

  if (!quotation) {
    return (
      <AppLayout>
        <PageShell
          title="Quotation"
          subtitle="Not found"
          roleTag="Sales"
          backPath={base}
        >
          <Card>
            <Text type="secondary">This quotation could not be loaded.</Text>
          </Card>
        </PageShell>
      </AppLayout>
    );
  }

  const openCustomerPo = () => {
    const params = new URLSearchParams();
    if (quotation?.id) params.set("quotationId", String(quotation.id));
    if (quotation?.customerId) {
      params.set("customerId", String(quotation.customerId));
    }
    if (quotation?.branchId) {
      params.set("branchId", String(quotation.branchId));
    }
    const query = params.toString();
    navigate(
      query ? `${customerPoBase}/new?${query}` : `${customerPoBase}/new`,
    );
  };

  const exportMenuItems = canExport
    ? [
        {
          key: "export-quotation-pdf",
          icon: <FilePdfOutlined />,
          label: "Quotation PDF",
          disabled: pdfLoading,
        },
        {
          key: "export-proforma-pdf",
          icon: <FilePdfOutlined />,
          label: "Proforma Invoice PDF",
          disabled: pdfLoading,
        },
        {
          key: "export-excel",
          icon: <FileExcelOutlined />,
          label: "Excel",
          disabled: excelLoading,
        },
      ]
    : [];

  const middleMenuItems = [
    showFollowUpActions && {
      key: "follow-up",
      icon: <CalendarOutlined />,
      label: "Follow up",
    },
    showCreateEnquiryFromDraft && {
      key: "create-enquiry-from-draft",
      icon: <FileSearchOutlined />,
      label: "Create Purchase Enquiry",
      disabled: completingQuote,
    },
    showPurchaseEnquiryButton && {
      key: "purchase-enquiry",
      icon: <FileSearchOutlined />,
      label: "Purchase Enquiry",
    },
    showCreateEnquiryButton && {
      key: "create-enquiry",
      icon: <FileSearchOutlined />,
      label: "Create Purchase Enquiry",
      disabled: creatingEnquiry,
    },
    canCreatePo && {
      key: "create-po",
      icon: <ShoppingCartOutlined />,
      label: "Create PO",
      disabled: creatingPo,
    },
    canCreateCustomerPo && {
      key: "create-customer-po",
      icon: <ShoppingCartOutlined />,
      label: "Create Customer PO",
    },
    showDuplicate && {
      key: "duplicate",
      icon: <CopyOutlined />,
      label: "Duplicate as draft",
      disabled: duplicating,
    },
  ].filter(Boolean);

  const deleteMenuItems = canDelete
    ? [
        {
          key: "delete",
          icon: <DeleteOutlined />,
          label: "Delete",
          danger: true,
          disabled: deleting,
        },
      ]
    : [];

  const actionMenuItems = [
    ...exportMenuItems,
    ...(exportMenuItems.length > 0 && middleMenuItems.length > 0
      ? [{ type: "divider", key: "divider-export" }]
      : []),
    ...middleMenuItems,
    ...((exportMenuItems.length > 0 || middleMenuItems.length > 0) &&
    deleteMenuItems.length > 0
      ? [{ type: "divider", key: "divider-delete" }]
      : []),
    ...deleteMenuItems,
  ];

  const handleActionMenuClick = ({ key }) => {
    switch (key) {
      case "export-quotation-pdf":
        handleExport("pdf", "pdf", "QUOTATION");
        break;
      case "export-proforma-pdf":
        handleExport("pdf", "pdf", "PROFORMA_INVOICE");
        break;
      case "export-excel":
        openExcelModal();
        break;
      case "follow-up":
        setFollowUpModalOpen(true);
        break;
      case "create-enquiry-from-draft":
        handleCompleteAndCreateEnquiry();
        break;
      case "purchase-enquiry":
        openPurchaseEnquiry();
        break;
      case "create-enquiry":
        handleCreatePurchaseEnquiry();
        break;
      case "create-po":
        openCreatePo();
        break;
      case "create-customer-po":
        openCustomerPo();
        break;
      case "duplicate":
        handleDuplicate();
        break;
      case "delete":
        confirmDelete();
        break;
      default:
        break;
    }
  };

  return (
    <AppLayout>
      <PageShell
        title={quotation.quoteNo}
        subtitle={quotation.customer?.companyName ?? "Sales quotation"}
        roleTag="Sales"
        backPath={base}
        extra={
          <Space wrap>
            {showEdit && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => navigate(`${base}/${id}/edit`)}
                style={{ background: "#701a40" }}
              >
                Edit
              </Button>
            )}
            {actionMenuItems.length > 0 && (
              <Dropdown
                menu={{ items: actionMenuItems, onClick: handleActionMenuClick }}
                trigger={["click"]}
              >
                <Button
                  icon={<MoreOutlined />}
                  aria-label="Quotation actions"
                />
              </Dropdown>
            )}
          </Space>
        }
      >
        {contextHolder}
        {excelModal}

        {followUpDue && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message="Follow-up due"
            description={
              <>
                Next follow-up was scheduled for{" "}
                {formatQuotationDate(quotation.nextFollowUpAt)}. Reschedule or close
                this quote.
              </>
            }
            action={
              <Button size="small" onClick={() => setFollowUpModalOpen(true)}>
                Manage follow-up
              </Button>
            }
          />
        )}

        <QuotationFollowUpModal
          open={followUpModalOpen}
          onCancel={() => setFollowUpModalOpen(false)}
          quotation={quotation}
          onReschedule={handleRescheduleFollowUp}
          onClose={handleCloseFromFollowUp}
          rescheduling={reschedulingFollowUp}
          closing={closingFollowUp}
        />

        <Modal
          title="Create purchase order from quotation"
          open={poModalOpen}
          onCancel={() => setPoModalOpen(false)}
          onOk={handleCreatePo}
          okText="Create PO"
          okButtonProps={{ loading: creatingPo, disabled: !poVendorId }}
          destroyOnClose
        >
          <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
            Copies product lines into a draft PO and marks this quotation
            CONVERTED.
          </Text>
          <div style={{ marginBottom: 8 }}>
            <Text strong>Vendor</Text>
          </div>
          <VendorSelect value={poVendorId} onChange={setPoVendorId} />
        </Modal>

        {quotation.notes?.trim() ? (
          <Card
            size="small"
            style={{
              marginBottom: 16,
              borderColor: "#d9e7f2",
              background: "#f7fbff",
            }}
            styles={{ body: { padding: "12px 16px" } }}
          >
            <Text
              type="secondary"
              style={{
                display: "block",
                fontSize: 12,
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                marginBottom: 4,
              }}
            >
              Subject
            </Text>
            <Text strong style={{ fontSize: 15, whiteSpace: "pre-wrap" }}>
              {quotation.notes.trim()}
            </Text>
          </Card>
        ) : null}

        <Card
          style={{
            marginBottom: 16,
            borderColor: "#d9e7f2",
            background: "linear-gradient(180deg, #f7fbff 0%, #ffffff 100%)",
          }}
          styles={{ body: { padding: 16 } }}
        >
          <Row gutter={[16, 16]}>
            <Col xs={24} sm={12} lg={6}>
              <SummaryStat title="Quote No." value={quotation.quoteNo} />
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <SummaryStat
                title="Branch"
                value={
                  quotation.branch?.code
                    ? `${quotation.branch.name} (${quotation.branch.code})`
                    : quotation.branch?.name || "—"
                }
              />
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <SummaryStat
                title="Status"
                value={quotation.status}
                formatter={() => <QuotationStatusBadge status={quotation.status} />}
              />
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <SummaryStat
                title="Grand total"
                value={formatQuotationCurrency(quotation.grandTotal)}
                strong={!hasBuybacks}
              />
            </Col>
            {hasBuybacks ? (
              <Col xs={24} sm={12} lg={6}>
                <SummaryStat
                  title="Net Customer Payable"
                  value={formatQuotationCurrency(payableAmount)}
                  strong
                />
              </Col>
            ) : null}
            {customerCreditDue > 0 ? (
              <Col xs={24} sm={12} lg={6}>
                <SummaryStat
                  title="Customer Credit / Refund Due"
                  value={formatQuotationCurrency(customerCreditDue)}
                  strong
                />
              </Col>
            ) : null}
            <Col xs={24} sm={12} lg={6}>
              <SummaryStat
                title="Valid until"
                value={formatQuotationDate(quotation.validUntil)}
              />
            </Col>
            {quotation.nextFollowUpAt && !quotation.closeReason ? (
              <Col xs={24} sm={12} lg={6}>
                <SummaryStat
                  title="Next follow-up"
                  value={formatQuotationDate(quotation.nextFollowUpAt)}
                />
              </Col>
            ) : null}
            {quotation.closeReason ? (
              <Col xs={24} sm={12} lg={6}>
                <SummaryStat
                  title="Close reason"
                  value={quotationCloseReasonLabel(quotation.closeReason)}
                />
              </Col>
            ) : null}
          </Row>
        </Card>

        <Card title="Quote Overview / Summary" style={{ marginBottom: 16 }}>
          <Row gutter={[16, 16]}>
            <Col xs={24} md={12}>
              <Card type="inner" size="small" title="Billing & Shipping">
                <Descriptions column={1} size="small">
                  <Descriptions.Item label="Bill-to">
                    {quotation.billingCompanyName || quotation.customer?.companyName}
                  </Descriptions.Item>
                  <Descriptions.Item label="Contact">
                    {quotation.billingContactName || quotation.customer?.pocName}
                    {(quotation.billingPhone ||
                      customerContactPhone(quotation.customer)) &&
                      ` · ${quotation.billingPhone || customerContactPhone(quotation.customer)}`}
                  </Descriptions.Item>
                  <Descriptions.Item label="Address">
                    {[
                      quotation.billingAddress || quotation.customer?.address,
                      quotation.billingCity || quotation.customer?.city,
                      quotation.billingPincode || quotation.customer?.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </Descriptions.Item>
                  {(quotation.billingGstNumber ||
                    quotation.customer?.gstNumber) && (
                    <Descriptions.Item label="GSTIN">
                      {quotation.billingGstNumber || quotation.customer?.gstNumber}
                    </Descriptions.Item>
                  )}
                  {gstEnabled ? (
                    <Descriptions.Item label="Place of supply">
                      {quotation.placeOfSupply ?? "—"}
                    </Descriptions.Item>
                  ) : null}
                </Descriptions>
              </Card>
            </Col>
            <Col xs={24} md={12}>
              <Card
                type="inner"
                size="small"
                title={
                  gstEnabled ? (
                    <Space>
                      <span>Tax</span>
                      <Tag color="blue">As per the government</Tag>
                    </Space>
                  ) : (
                    "Totals"
                  )
                }
              >
                <Descriptions column={1} size="small">
                  {gstEnabled ? (
                    <>
                      {quotation.isInterState ? (
                        <Descriptions.Item label="IGST">
                          {formatQuotationCurrency(quotation.igstAmount)}
                        </Descriptions.Item>
                      ) : (
                        <>
                          <Descriptions.Item label="CGST">
                            {formatQuotationCurrency(quotation.cgstAmount)}
                          </Descriptions.Item>
                          <Descriptions.Item label="SGST">
                            {formatQuotationCurrency(quotation.sgstAmount)}
                          </Descriptions.Item>
                        </>
                      )}
                      <Descriptions.Item label="Total tax">
                        {formatQuotationCurrency(quotation.taxTotal)}
                      </Descriptions.Item>
                    </>
                  ) : null}
                  <Descriptions.Item label={gstEnabled ? "Grand total" : "Total"}>
                    <Text strong={!hasBuybacks}>
                      {formatQuotationCurrency(quotation.grandTotal)}
                    </Text>
                  </Descriptions.Item>
                  {hasBuybacks ? (
                    <>
                      <Descriptions.Item label="Less: Buyback Credit">
                        {formatQuotationCurrency(-buybackTotal)}
                      </Descriptions.Item>
                      <Descriptions.Item label="Net Customer Payable">
                        <Text strong style={{ color: "#059669" }}>
                          {formatQuotationCurrency(payableAmount)}
                        </Text>
                      </Descriptions.Item>
                      {customerCreditDue > 0 ? (
                        <Descriptions.Item label="Customer Credit / Refund Due">
                          <Text strong style={{ color: "#b45309" }}>
                            {formatQuotationCurrency(customerCreditDue)}
                          </Text>
                        </Descriptions.Item>
                      ) : null}
                    </>
                  ) : null}
                </Descriptions>
              </Card>
            </Col>
            <Col xs={24}>
              <Card type="inner" size="small" title="Delivery · Validity · Warranty">
                <Row gutter={16}>
                  <Col xs={24} md={8}>
                    <Text type="secondary">Delivery</Text>
                    <div>
                      {settings?.defaultDelivery?.trim() || "—"}
                    </div>
                  </Col>
                  <Col xs={24} md={8}>
                    <Text type="secondary">Validity</Text>
                    <div>Until {formatQuotationDate(quotation.validUntil)}</div>
                  </Col>
                  <Col xs={24} md={8}>
                    <Text type="secondary">Warranty</Text>
                    <div>
                      {settings?.defaultWarranty?.trim() || "—"}
                    </div>
                  </Col>
                </Row>
              </Card>
            </Col>
          </Row>
        </Card>

        <Card title="Line items" style={{ marginBottom: 16 }}>
          {(quotation.lineItems ?? []).length === 0 &&
          (quotation.buybacks ?? []).length === 0 ? (
            <Text type="secondary">No line items</Text>
          ) : (
            <>
              {(quotation.lineItems ?? []).map((item, idx) => {
              const codeTag =
                item.sku?.trim() || item.hsnSac?.trim() || null;
              const productLabel = item.product
                ? `${item.product.name}${item.product.sku ? ` (${item.product.sku})` : ""}`
                : item.productId
                  ? "Linked product"
                  : null;
              return (
                <Card
                  key={item.id || idx}
                  type="inner"
                  size="small"
                  style={{ marginBottom: 8 }}
                  title={
                    <Space wrap>
                      <Text strong>{`Item ${idx + 1}`}</Text>
                      {productLabel ? (
                        <Tag color="purple">{productLabel}</Tag>
                      ) : null}
                      {showSkuHsn && codeTag ? <Tag>SKU / HSN {codeTag}</Tag> : null}
                      {gstEnabled && item.gstRate != null ? (
                        <Tag>{Number(item.gstRate)}% GST</Tag>
                      ) : null}
                    </Space>
                  }
                >
                  {item.description ? (
                    <Text
                      style={{
                        display: "block",
                        marginBottom: 8,
                        whiteSpace: "pre-wrap",
                      }}
                    >
                      {item.description}
                    </Text>
                  ) : null}
                  <Space wrap size="large">
                    <span style={{ whiteSpace: "nowrap" }}>Qty {item.quantity}</span>
                    {showUom ? (
                      <span style={{ whiteSpace: "nowrap" }}>UOM {item.uom || ""}</span>
                    ) : null}
                    <span>@ {formatQuotationCurrency(item.unitPrice)}</span>
                    {canEdit && item.purchasePrice != null ? (
                      <span style={{ color: "#64748b" }}>
                        Purchase {formatQuotationCurrency(item.purchasePrice)}
                      </span>
                    ) : null}
                    {showDiscount && Number(item.discountPercent) > 0 ? (
                      <span>Disc {Number(item.discountPercent)}%</span>
                    ) : null}
                    <span>
                      Line {formatQuotationCurrency(item.lineTotal)}
                    </span>
                  </Space>
                  {canEdit && item.internalNote?.trim() ? (
                    <Text
                      type="secondary"
                      style={{
                        display: "block",
                        marginTop: 8,
                        whiteSpace: "pre-wrap",
                        fontSize: 12,
                      }}
                    >
                      Internal: {item.internalNote}
                    </Text>
                  ) : null}
                </Card>
              );
            })}
              {(quotation.buybacks ?? []).map((buyback, bIdx) => {
                const credit = Math.abs(Number(buyback.totalCost ?? 0));
                return (
                  <Card
                    key={buyback.id || `buyback-${bIdx}`}
                    type="inner"
                    size="small"
                    style={{ marginBottom: 8 }}
                    title={
                      <Space wrap>
                        <Text strong>{`Buyback ${bIdx + 1}`}</Text>
                        <Tag color="orange">Buyback</Tag>
                        {buyback.sku?.trim() ? (
                          <Tag>SKU {buyback.sku.trim()}</Tag>
                        ) : null}
                      </Space>
                    }
                  >
                    <Text
                      style={{
                        display: "block",
                        marginBottom: buyback.remarks?.trim() ? 4 : 8,
                        whiteSpace: "pre-wrap",
                        fontWeight: 500,
                      }}
                    >
                      {buyback.productName || "—"}
                    </Text>
                    {buyback.remarks?.trim() ? (
                      <Text
                        type="secondary"
                        style={{
                          display: "block",
                          marginBottom: 8,
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {buyback.remarks.trim()}
                      </Text>
                    ) : null}
                    <Space wrap size="large">
                      <span style={{ whiteSpace: "nowrap" }}>
                        Qty {buyback.quantity ?? 1}
                      </span>
                      <span>
                        Line -{formatQuotationCurrency(credit)}
                      </span>
                    </Space>
                  </Card>
                );
              })}
            </>
          )}
        </Card>

        {displayNote && (
          <Card title="Terms" style={{ marginBottom: 16 }}>
            <div>
              <Title level={5} style={{ marginTop: 0 }}>
                Terms
                {quotation?.termsCategory ? (
                  <Tag style={{ marginLeft: 8 }}>
                    {termsCategoryLabel(quotation.termsCategory)}
                  </Tag>
                ) : null}
                {noteIsTemplateDefault ? (
                  <Tag style={{ marginLeft: 8 }}>Default template</Tag>
                ) : null}
              </Title>
              <Text style={{ whiteSpace: "pre-wrap" }}>
                {toPlainTextContent(displayNote)}
              </Text>
            </div>
          </Card>
        )}

        <Card title="Status" size="small">
          <QuotationStatusBadge status={quotation.status} />
        </Card>

        <QuotationVersionTimeline quotationId={quotation.id} />
      </PageShell>
    </AppLayout>
  );
}
