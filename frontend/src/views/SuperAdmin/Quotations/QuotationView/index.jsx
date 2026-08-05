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
  Input,
} from "antd";
import {
  CopyOutlined,
  EditOutlined,
  DeleteOutlined,
  CheckOutlined,
  CloseOutlined,
  SendOutlined,
  ShoppingCartOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useQuotationPermissions from "@hooks/useQuotationPermissions";
import useQuotationBasePath from "@hooks/useQuotationBasePath";
import {
  useGetQuotationByIdQuery,
  useDeleteQuotationMutation,
  useGetQuotationSettingsQuery,
  useApproveQuotationMutation,
  useRejectQuotationMutation,
  useSubmitQuotationForApprovalMutation,
  useDuplicateQuotationMutation,
} from "@redux/api/quotationApi";
import { useCreatePurchaseOrderFromQuotationMutation } from "@redux/api/purchaseOrderApi";
import VendorSelect from "@views/SuperAdmin/PurchaseOrders/VendorSelect";
import QuotationExportButtons from "../QuotationExportButtons";
import { QuotationStatusBadge } from "../design";
import {
  formatQuotationCurrency,
  formatQuotationDate,
  QUOTATION_STATUS_COLORS,
  splitProductAndDescription,
  toPlainTextContent,
  canEditQuotationRecord,
  hasPendingQuotationApproval,
} from "../quotationUtils";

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
  const { canEdit, canDelete, canApprove } = useQuotationPermissions();
  const base = useQuotationBasePath();
  const userRole = useSelector((s) => s.auth?.user?.role);
  const isSuperAdmin = userRole === "SUPER_ADMIN";

  const { data: response, isLoading } = useGetQuotationByIdQuery(id);
  const { data: settingsRes } = useGetQuotationSettingsQuery();
  const [deleteQuotation, { isLoading: deleting }] = useDeleteQuotationMutation();
  const [duplicateQuotation, { isLoading: duplicating }] =
    useDuplicateQuotationMutation();
  const [approveQuotation, { isLoading: approving }] = useApproveQuotationMutation();
  const [rejectQuotation, { isLoading: rejecting }] = useRejectQuotationMutation();
  const [submitForApproval, { isLoading: submitting }] =
    useSubmitQuotationForApprovalMutation();
  const [createPoFromQuote, { isLoading: creatingPo }] =
    useCreatePurchaseOrderFromQuotationMutation();
  const [notesOpen, setNotesOpen] = useState(null);
  const [notesText, setNotesText] = useState("");
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poVendorId, setPoVendorId] = useState(undefined);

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

  const quotation = response?.data;
  const settings = settingsRes?.data;
  const gstEnabled =
    quotation?.status === "DRAFT"
      ? settings?.gstEnabled !== false
      : quotation?.gstEnabled != null
        ? quotation.gstEnabled !== false
        : settings?.gstEnabled !== false;
  const templateNote = settings?.defaultTerms?.trim() || null;
  const displayNote = quotation?.terms?.trim() || templateNote;
  const noteIsTemplateDefault = !quotation?.terms?.trim() && Boolean(templateNote);
  const hasPendingApproval = hasPendingQuotationApproval(quotation);
  const showEdit = canEdit && canEditQuotationRecord(quotation);
  const canSubmitApproval =
    canEdit &&
    quotation?.status === "DRAFT" &&
    !hasPendingApproval &&
    (quotation?.lineItems?.length ?? 0) > 0;
  const canApproveAction =
    canApprove &&
    quotation &&
    (quotation.status === "DRAFT" || quotation.status === "SENT");
  const canCreatePo =
    isSuperAdmin && canApprove && quotation?.status === "ACCEPTED";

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
      notify("success", { message: "Quotation duplicated" });
      if (newId) navigate(`${base}/${newId}/edit`);
      else navigate(base);
    } catch (err) {
      notify("error", {
        message: "Failed to duplicate",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const runApproval = async (action) => {
    try {
      if (action === "approve") {
        await approveQuotation({ id, notes: notesText || undefined }).unwrap();
        notify("success", { message: "Quotation approved" });
      } else if (action === "reject") {
        await rejectQuotation({ id, notes: notesText || undefined }).unwrap();
        notify("success", { message: "Quotation rejected" });
      } else if (action === "submit") {
        await submitForApproval({ id, notes: notesText || undefined }).unwrap();
        notify("success", { message: "Submitted for approval" });
      }
      setNotesOpen(null);
      setNotesText("");
    } catch (err) {
      const titles = {
        approve: "Approve failed",
        reject: "Reject failed",
        submit: "Submit failed",
      };
      notify("error", {
        message: titles[action] || "Action failed",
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
        navigate(`/super-admin/purchase-orders/${res.data.id}`);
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

  return (
    <AppLayout>
      <PageShell
        title={quotation.quoteNo}
        subtitle={quotation.customer?.companyName ?? "Sales quotation"}
        roleTag="Sales"
        backPath={base}
        extra={
          <Space wrap>
            <QuotationExportButtons
              quotationId={id}
              quoteNo={quotation.quoteNo}
              issueDate={quotation.issueDate}
              customerName={quotation.customer?.companyName}
            />
            {canSubmitApproval && (
              <Button
                icon={<SendOutlined />}
                loading={submitting}
                onClick={() => {
                  setNotesText("");
                  setNotesOpen("submit");
                }}
              >
                Submit for approval
              </Button>
            )}
            {canApproveAction && (
              <>
                <Button
                  icon={<CheckOutlined />}
                  loading={approving}
                  onClick={() => {
                    setNotesText("");
                    setNotesOpen("approve");
                  }}
                >
                  Approve
                </Button>
                <Button
                  danger
                  icon={<CloseOutlined />}
                  loading={rejecting}
                  onClick={() => {
                    setNotesText("");
                    setNotesOpen("reject");
                  }}
                >
                  Reject
                </Button>
              </>
            )}
            {canCreatePo && (
              <Button
                icon={<ShoppingCartOutlined />}
                loading={creatingPo}
                onClick={openCreatePo}
              >
                Create PO
              </Button>
            )}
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
            {canEdit && !showEdit && (
              <Button
                icon={<CopyOutlined />}
                loading={duplicating}
                onClick={handleDuplicate}
              >
                Duplicate
              </Button>
            )}
            {canDelete && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleting}
                onClick={confirmDelete}
              >
                Delete
              </Button>
            )}
          </Space>
        }
      >
        {contextHolder}

        <Modal
          title={
            notesOpen === "approve"
              ? "Approve quotation"
              : notesOpen === "reject"
                ? "Reject quotation"
                : "Submit for approval"
          }
          open={Boolean(notesOpen)}
          onCancel={() => setNotesOpen(null)}
          onOk={() => runApproval(notesOpen)}
          okText={
            notesOpen === "approve"
              ? "Approve"
              : notesOpen === "reject"
                ? "Reject"
                : "Submit"
          }
          okButtonProps={{
            danger: notesOpen === "reject",
            loading: approving || rejecting || submitting,
          }}
        >
          <Input.TextArea
            rows={3}
            placeholder="Optional notes"
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
          />
        </Modal>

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
                title="Status"
                value={quotation.status}
                formatter={() => <QuotationStatusBadge status={quotation.status} />}
              />
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <SummaryStat
                title="Grand total"
                value={formatQuotationCurrency(quotation.grandTotal)}
                strong
              />
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <SummaryStat
                title="Valid until"
                value={formatQuotationDate(quotation.validUntil)}
              />
            </Col>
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
                    {(quotation.billingPhone || quotation.customer?.pocPhone) &&
                      ` · ${quotation.billingPhone || quotation.customer?.pocPhone}`}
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
                      <Tag color={quotation.isInterState ? "blue" : "green"}>
                        {quotation.isInterState
                          ? "IGST · Inter-state"
                          : "CGST + SGST · Intra-state"}
                      </Tag>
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
                    <Text strong>
                      {formatQuotationCurrency(quotation.grandTotal)}
                    </Text>
                  </Descriptions.Item>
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
          {(quotation.lineItems ?? []).length === 0 ? (
            <Text type="secondary">No line items</Text>
          ) : (
            (quotation.lineItems ?? []).map((item, idx) => {
              const { product, description } = splitProductAndDescription(
                item.description,
              );
              return (
                <Card
                  key={item.id || idx}
                  type="inner"
                  size="small"
                  style={{ marginBottom: 8 }}
                  title={
                    <Space>
                      <Text strong>{product || `Item ${idx + 1}`}</Text>
                      {gstEnabled && item.gstRate != null ? (
                        <Tag>{Number(item.gstRate)}% GST</Tag>
                      ) : null}
                    </Space>
                  }
                >
                  {description ? (
                    <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
                      {description}
                    </Text>
                  ) : null}
                  <Space wrap size="large">
                    <span>
                      Qty {item.quantity} {item.uom || ""}
                    </span>
                    <span>@ {formatQuotationCurrency(item.unitPrice)}</span>
                    <span>
                      Line {formatQuotationCurrency(item.lineTotal)}
                    </span>
                  </Space>
                </Card>
              );
            })
          )}
        </Card>

        {(displayNote || quotation.notes) && (
          <Card title="Terms & notes" style={{ marginBottom: 16 }}>
            {displayNote ? (
              <div style={{ marginBottom: quotation.notes ? 16 : 0 }}>
                <Title level={5} style={{ marginTop: 0 }}>
                  Terms
                  {noteIsTemplateDefault ? (
                    <Tag style={{ marginLeft: 8 }}>Default template</Tag>
                  ) : null}
                </Title>
                <Text style={{ whiteSpace: "pre-wrap" }}>
                  {toPlainTextContent(displayNote)}
                </Text>
              </div>
            ) : null}
            {quotation.notes ? (
              <div>
                <Title level={5} style={{ marginTop: 0 }}>
                  Notes
                </Title>
                <Text style={{ whiteSpace: "pre-wrap" }}>{quotation.notes}</Text>
              </div>
            ) : null}
          </Card>
        )}

        <Card title="Status" size="small">
          <Tag color={QUOTATION_STATUS_COLORS[quotation.status]}>
            {quotation.status}
          </Tag>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
