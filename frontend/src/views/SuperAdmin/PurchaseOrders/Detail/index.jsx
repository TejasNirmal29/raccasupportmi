import React, { useState } from "react";
import {
  Descriptions,
  Button,
  Space,
  Tag,
  Table,
  Card,
  Row,
  Col,
  Typography,
  Modal,
  Form,
  Input,
} from "antd";
import {
  EditOutlined,
  CopyOutlined,
  DeleteOutlined,
  SendOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  InboxOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { purchaseOrderBasePath } from "@helpers/portalPaths";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { PageLoading, PageEmpty } from "@components/PageStates";
import PageActionBar from "@components/PageActionBar";
import {
  useGetPurchaseOrderByIdQuery,
  useDuplicatePurchaseOrderMutation,
  useDeletePurchaseOrderMutation,
  useSubmitPurchaseOrderMutation,
  useApprovePurchaseOrderMutation,
  useRejectPurchaseOrderMutation,
  useReceivePurchaseOrderMutation,
} from "@redux/api/purchaseOrderApi";
import {
  PO_STATUS_COLORS,
  formatPoCurrency,
  formatPoDate,
  isPoEditable,
  isPoDeletable,
} from "../purchaseOrderUtils";
import PurchaseOrderExportButtons from "../PurchaseOrderExportButtons";
const { Text, Paragraph } = Typography;
const { TextArea } = Input;
const BRAND = "#701a40";

function TransitionModal({ open, title, okText, danger, loading, onOk, onCancel }) {
  const [form] = Form.useForm();
  const handleOk = async () => {
    const values = await form.validateFields();
    onOk(values.notes);
    form.resetFields();
  };
  return (
    <Modal
      open={open}
      title={title}
      okText={okText}
      okButtonProps={{ danger, loading }}
      onOk={handleOk}
      onCancel={() => {
        form.resetFields();
        onCancel();
      }}
      destroyOnClose
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item name="notes" label="Notes (optional)">
          <TextArea rows={3} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function PurchaseOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const poBase = purchaseOrderBasePath(pathname);
  const poListPath = `${poBase}?tab=vendor`;
  const notify = useNotifier();
  const [modal, contextHolder] = Modal.useModal();
  const [transition, setTransition] = useState(null); // "submit" | "approve" | "reject"
  const { can, isSystemAdmin } = useModulePermission();
  const canEditModule = can(MODULE.PURCHASE_ORDERS, "edit");
  const canApproveModule = can(MODULE.PURCHASE_ORDERS, "approve");
  const canViewModule = can(MODULE.PURCHASE_ORDERS, "view");

  const { data: response, isLoading } = useGetPurchaseOrderByIdQuery(id, {
    skip: !id,
  });
  const [deletePurchaseOrder, { isLoading: deleting }] =
    useDeletePurchaseOrderMutation();
  const [duplicatePurchaseOrder, { isLoading: duplicating }] =
    useDuplicatePurchaseOrderMutation();
  const [submitPurchaseOrder, { isLoading: submitting }] =
    useSubmitPurchaseOrderMutation();
  const [approvePurchaseOrder, { isLoading: approving }] =
    useApprovePurchaseOrderMutation();
  const [rejectPurchaseOrder, { isLoading: rejecting }] =
    useRejectPurchaseOrderMutation();
  const [receivePurchaseOrder, { isLoading: receiving }] =
    useReceivePurchaseOrderMutation();

  const po = response?.data;
  const companyDeliveryAddress = po
    ? {
        companyName:
          po.shippingSameAsBilling !== false
            ? po.shippingCompanyName || po.billingCompanyName || "Racca Infotech Pvt. Ltd."
            : po.shippingCompanyName || "Racca Infotech Pvt. Ltd.",
        address:
          po.shippingSameAsBilling !== false
            ? po.shippingAddress || po.billingAddress || po.sellerAddress || po.branch?.address
            : po.shippingAddress,
        city:
          po.shippingSameAsBilling !== false
            ? po.shippingCity || po.billingCity || po.sellerCity || po.branch?.city
            : po.shippingCity,
        state:
          po.shippingSameAsBilling !== false
            ? po.shippingState || po.billingState || po.sellerState || po.branch?.state
            : po.shippingState,
        pincode:
          po.shippingSameAsBilling !== false
            ? po.shippingPincode || po.billingPincode || po.sellerPincode || po.branch?.pincode
            : po.shippingPincode,
      }
    : null;

  const handleDelete = async () => {
    try {
      await deletePurchaseOrder(id).unwrap();
      notify("success", { message: "Purchase order deleted" });
      navigate(poListPath);
    } catch (err) {
      notify("error", {
        message: "Delete failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleDuplicate = async () => {
    try {
      const response = await duplicatePurchaseOrder(id).unwrap();
      const duplicateId = response?.data?.id;
      if (!duplicateId) throw new Error("The new draft could not be opened.");
      notify("success", {
        message: "Purchase order duplicated as a draft",
        description: "Review the new PO before submitting it.",
      });
      navigate(`${poBase}/${duplicateId}/edit`);
    } catch (error) {
      notify("error", {
        message: "Could not duplicate purchase order",
        description: Helpers.errorHandler(error),
      });
    }
  };

  const confirmDelete = () => {
    modal.confirm({
      title: "Delete purchase order?",
      content: `This will soft-delete ${po?.poNo ?? "this purchase order"}. It can no longer be edited or approved.`,
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: handleDelete,
    });
  };

  const handleTransition = async (notes) => {
    try {
      if (transition === "submit") {
        await submitPurchaseOrder({ id, notes }).unwrap();
        notify("success", { message: "Purchase order submitted" });
      } else if (transition === "approve") {
        await approvePurchaseOrder({ id, notes }).unwrap();
        notify("success", { message: "Purchase order approved" });
      } else if (transition === "reject") {
        await rejectPurchaseOrder({ id, notes }).unwrap();
        notify("success", { message: "Purchase order rejected" });
      } else if (transition === "receive") {
        const res = await receivePurchaseOrder({ id, notes }).unwrap();
        const received = res?.data?.received?.length ?? 0;
        const skipped = res?.data?.skipped?.length ?? 0;
        notify("success", {
          message: "Goods received",
          description: `${received} line(s) received${skipped ? `, ${skipped} skipped` : ""}`,
        });
      }
      setTransition(null);
    } catch (err) {
      notify("error", {
        message: "Action failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell
          title="Purchase Order"
          subtitle="Loading..."
          roleTag="Purchasing"
          backPath={poListPath}
        >
          <PageLoading tip="Loading purchase order…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (!po) {
    return (
      <AppLayout>
        <PageShell
          title="Purchase Order"
          subtitle="Not found"
          roleTag="Purchasing"
          backPath={poListPath}
        >
          <PageEmpty
            title="Purchase order not found"
            description="This purchase order could not be loaded."
            actionLabel="Back to list"
            onAction={() => navigate(poListPath)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  const isDraft = po.status === "DRAFT";
  const isSent = po.status === "SENT";
  const canEdit = canEditModule && isPoEditable(po.status);
  const canDelete = isSystemAdmin && isPoDeletable(po.status);
  const canReceive =
    canEditModule &&
    !po.receivedAt &&
    (po.status === "SENT" || po.status === "ACCEPTED") &&
    (po.lineItems ?? []).some(
      (line) =>
        line.productId || line.sku?.trim() || line.hsnSac?.trim(),
    );

  return (
    <AppLayout>
      <PageShell
        title={po.poNo}
        subtitle={po.vendor?.name || "Purchase order details"}
        roleTag="Purchasing"
        backPath={poListPath}
        extra={
          <PageActionBar>
            {canViewModule && (
              <PurchaseOrderExportButtons
                poId={po.id}
                poNo={po.poNo}
                vendorName={po.vendor?.name}
                issueDate={po.issueDate}
              />
            )}
            {canEdit && (
              <Button
                icon={<EditOutlined />}
                aria-label="Edit purchase order"
                onClick={() => navigate(`${poBase}/${id}/edit`)}
              >
                Edit
              </Button>
            )}
            {can(MODULE.PURCHASE_ORDERS, "create") && (
              <Button
                icon={<CopyOutlined />}
                aria-label="Duplicate purchase order as a draft"
                loading={duplicating}
                onClick={handleDuplicate}
              >
                Duplicate
              </Button>
            )}
            {isDraft && canEditModule && (
              <Button
                type="primary"
                icon={<SendOutlined />}
                style={{ background: BRAND, borderColor: BRAND }}
                loading={submitting}
                aria-label="Submit purchase order"
                onClick={() => setTransition("submit")}
              >
                Submit
              </Button>
            )}
            {canDelete && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleting}
                aria-label="Delete purchase order"
                onClick={confirmDelete}
              >
                Delete
              </Button>
            )}
            {isSent && canApproveModule && (
              <>
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  style={{ background: "#16a34a", borderColor: "#16a34a" }}
                  loading={approving}
                  aria-label="Approve purchase order"
                  onClick={() => setTransition("approve")}
                >
                  Approve
                </Button>
                <Button
                  danger
                  icon={<CloseCircleOutlined />}
                  loading={rejecting}
                  aria-label="Reject purchase order"
                  onClick={() => setTransition("reject")}
                >
                  Reject
                </Button>
              </>
            )}
            {canReceive && (
              <Button
                type="primary"
                icon={<InboxOutlined />}
                style={{ background: "#0f766e", borderColor: "#0f766e" }}
                loading={receiving}
                aria-label="Receive goods"
                onClick={() => setTransition("receive")}
              >
                Receive goods
              </Button>
            )}
          </PageActionBar>
        }
      >
        {contextHolder}

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Text type="secondary" style={{ fontSize: 12 }}>
                Status
              </Text>
              <div>
                <Tag color={PO_STATUS_COLORS[po.status] ?? "default"} style={{ marginTop: 4 }}>
                  {po.status}
                </Tag>
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Text type="secondary" style={{ fontSize: 12 }}>
                Grand Total
              </Text>
              <div>
                <Text strong style={{ fontSize: 18, color: BRAND }}>
                  {formatPoCurrency(po.grandTotal)}
                </Text>
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Text type="secondary" style={{ fontSize: 12 }}>
                Branch
              </Text>
              <div>
                <Text strong>{po.branch?.name || "—"}</Text>
              </div>
            </Card>
          </Col>
        </Row>

        <Card title="Order Details" bordered={false} style={{ borderRadius: 12, marginBottom: 16 }}>
          <Descriptions column={{ xs: 1, sm: 2, md: 3 }} bordered size="small">
            <Descriptions.Item label="Vendor">{po.vendor?.name || "—"}</Descriptions.Item>
            <Descriptions.Item label="Issue Date">{formatPoDate(po.issueDate)}</Descriptions.Item>
            <Descriptions.Item label="Valid Until">{formatPoDate(po.validUntil)}</Descriptions.Item>
            <Descriptions.Item label="Source Quotation">
              {po.sourceQuotation?.quoteNo || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Interstate">
              {po.isInterState ? "Yes (IGST)" : "No (CGST + SGST)"}
            </Descriptions.Item>
            {Number(po.cgstAmount) > 0 ? (
              <Descriptions.Item label="CGST">
                {formatPoCurrency(po.cgstAmount)}
              </Descriptions.Item>
            ) : null}
            {Number(po.sgstAmount) > 0 ? (
              <Descriptions.Item label="SGST">
                {formatPoCurrency(po.sgstAmount)}
              </Descriptions.Item>
            ) : null}
            {Number(po.igstAmount) > 0 ? (
              <Descriptions.Item label="IGST">
                {formatPoCurrency(po.igstAmount)}
              </Descriptions.Item>
            ) : null}
            <Descriptions.Item label="Tax Total">
              {formatPoCurrency(po.taxTotal)}
            </Descriptions.Item>
            <Descriptions.Item label="Billing Address" span={3}>
              <div>
                {po.billingCompanyName ? (
                  <div>
                    <Text strong>{po.billingCompanyName}</Text>
                  </div>
                ) : null}
                {po.billingContactName ? <div>{po.billingContactName}</div> : null}
                {po.billingPhone ? <div>Ph: {po.billingPhone}</div> : null}
                {po.billingAddress ? (
                  <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {po.billingAddress}
                  </div>
                ) : null}
                {[po.billingCity, po.billingState, po.billingPincode]
                  .filter(Boolean)
                  .join(", ") ? (
                  <div>
                    {[po.billingCity, po.billingState, po.billingPincode]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                ) : null}
                {po.billingGstNumber ? <div>GSTIN: {po.billingGstNumber}</div> : null}
                {!po.billingCompanyName &&
                !po.billingAddress &&
                !po.billingCity ? (
                  <span>—</span>
                ) : null}
              </div>
            </Descriptions.Item>
            <Descriptions.Item label="Shipping Address" span={3}>
              <div>
                <Text strong>{companyDeliveryAddress?.companyName || "Racca Infotech Pvt. Ltd."}</Text>
                {companyDeliveryAddress?.address ? (
                  <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                    {companyDeliveryAddress.address}
                  </div>
                ) : null}
                {[
                  companyDeliveryAddress?.city,
                  companyDeliveryAddress?.state,
                  companyDeliveryAddress?.pincode,
                ]
                  .filter(Boolean)
                  .join(", ") ? (
                  <div>
                    {[
                      companyDeliveryAddress?.city,
                      companyDeliveryAddress?.state,
                      companyDeliveryAddress?.pincode,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </div>
                ) : null}
              </div>
            </Descriptions.Item>
            <Descriptions.Item label="Terms & Conditions" span={3}>
              {po.termsCategory ? (
                <Tag style={{ marginBottom: 6 }}>{po.termsCategory}</Tag>
              ) : null}
              <Paragraph style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>
                {po.terms || "—"}
              </Paragraph>
            </Descriptions.Item>
            <Descriptions.Item label="Notes" span={3}>
              {po.notes || "—"}
            </Descriptions.Item>
          </Descriptions>
        </Card>

        <Card title="Line Items" bordered={false} style={{ borderRadius: 12, marginBottom: 16 }}>
          <Table
            size="small"
            rowKey="id"
            dataSource={po.lineItems ?? []}
            pagination={false}
            scroll={{ x: 800 }}
            columns={[
              { title: "Description", dataIndex: "description", render: (text) => (
                <span style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                  {text || "—"}
                </span>
              ) },
              {
                title: "Product",
                key: "product",
                width: 160,
                render: (_, row) =>
                  row.product
                    ? `${row.product.name}${row.product.sku ? ` (${row.product.sku})` : ""}`
                    : row.productId
                      ? "Linked"
                      : "—",
              },
              ...(po.showSkuHsn
                ? [
                    {
                      title: "SKU / HSN",
                      key: "skuHsn",
                      width: 120,
                      render: (_, row) =>
                        row.sku?.trim() || row.hsnSac?.trim() || "—",
                    },
                  ]
                : []),
              { title: "Qty", dataIndex: "quantity", width: 80 },
              { title: "UOM", dataIndex: "uom", width: 80 },
              {
                title: "Unit Price",
                dataIndex: "unitPrice",
                width: 110,
                render: formatPoCurrency,
              },
              { title: "Disc %", dataIndex: "discountPercent", width: 80 },
              { title: "GST %", dataIndex: "gstRate", width: 80 },
              {
                title: "Line Total",
                dataIndex: "lineTotal",
                width: 120,
                render: formatPoCurrency,
              },
            ]}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={po.showSkuHsn ? 6 : 5}>
                  <Text strong>Totals</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={1}>
                  <Text strong>{formatPoCurrency(po.taxTotal)}</Text>
                </Table.Summary.Cell>
                <Table.Summary.Cell index={2}>
                  <Text strong>{formatPoCurrency(po.grandTotal)}</Text>
                </Table.Summary.Cell>
              </Table.Summary.Row>
            )}
          />
        </Card>
      </PageShell>

      <TransitionModal
        open={transition === "submit"}
        title="Submit Purchase Order"
        okText="Submit"
        loading={submitting}
        onOk={handleTransition}
        onCancel={() => setTransition(null)}
      />
      <TransitionModal
        open={transition === "approve"}
        title="Approve Purchase Order"
        okText="Approve"
        loading={approving}
        onOk={handleTransition}
        onCancel={() => setTransition(null)}
      />
      <TransitionModal
        open={transition === "reject"}
        title="Reject Purchase Order"
        okText="Reject"
        danger
        loading={rejecting}
        onOk={handleTransition}
        onCancel={() => setTransition(null)}
      />
      <TransitionModal
        open={transition === "receive"}
        title="Receive goods"
        okText="Receive"
        loading={receiving}
        onOk={handleTransition}
        onCancel={() => setTransition(null)}
      />
    </AppLayout>
  );
}
