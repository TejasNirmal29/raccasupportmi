import React, { useState } from "react";
import {
  Descriptions,
  Button,
  Tag,
  Table,
  Card,
  Modal,
  Form,
  Input,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  SendOutlined,
  StopOutlined,
  SwapOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import {
  purchaseEnquiryBasePath,
  purchaseOrderBasePath,
} from "@helpers/portalPaths";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { PageLoading, PageEmpty } from "@components/PageStates";
import PageActionBar from "@components/PageActionBar";
import VendorSelect from "../../PurchaseOrders/VendorSelect";
import {
  useGetPurchaseEnquiryByIdQuery,
  useDeletePurchaseEnquiryMutation,
  useSendPurchaseEnquiryMutation,
  useClosePurchaseEnquiryMutation,
  useConvertPurchaseEnquiryMutation,
} from "@redux/api/purchaseEnquiryApi";
import {
  ENQUIRY_STATUS_COLORS,
  isEnquiryEditable,
  canSendEnquiry,
  canCloseEnquiry,
  canConvertEnquiry,
  formatEnquiryDate,
} from "../purchaseEnquiryUtils";

const BRAND = "var(--brand, #701a40)";

export default function PurchaseEnquiryDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const enquiryBase = purchaseEnquiryBasePath(pathname);
  const poBase = purchaseOrderBasePath(pathname);
  const notify = useNotifier();
  const [modal, contextHolder] = Modal.useModal();
  const { can, isSystemAdmin } = useModulePermission();
  const canEditModule = can(MODULE.PURCHASE_ENQUIRY, "edit");
  const canCreateModule = can(MODULE.PURCHASE_ENQUIRY, "create");
  const [convertOpen, setConvertOpen] = useState(false);
  const [convertForm] = Form.useForm();

  const {
    data: response,
    isLoading,
    isError,
    error,
  } = useGetPurchaseEnquiryByIdQuery(id, {
    skip: !id,
  });
  const [deleteEnquiry, { isLoading: deleting }] =
    useDeletePurchaseEnquiryMutation();
  const [sendEnquiry, { isLoading: sending }] = useSendPurchaseEnquiryMutation();
  const [closeEnquiry, { isLoading: closing }] =
    useClosePurchaseEnquiryMutation();
  const [convertEnquiry, { isLoading: converting }] =
    useConvertPurchaseEnquiryMutation();

  const enq = response?.data;

  const runAction = async (label, fn) => {
    try {
      await fn();
      notify("success", { message: label });
    } catch (err) {
      notify("error", {
        message: "Action failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleConvert = async () => {
    try {
      const values = await convertForm.validateFields();
      const res = await convertEnquiry({
        id,
        vendorId: values.vendorId || undefined,
        notes: values.notes || undefined,
      }).unwrap();
      notify("success", { message: "Converted to purchase order" });
      setConvertOpen(false);
      const poId = res?.data?.purchaseOrder?.id;
      if (poId) navigate(`${poBase}/${poId}`);
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Convert failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell
          title="Purchase Enquiry"
          roleTag="Purchase Enquiries"
          backPath={enquiryBase}
        >
          <PageLoading />
        </PageShell>
      </AppLayout>
    );
  }

  if (isError || !enq) {
    return (
      <AppLayout>
        <PageShell
          title="Purchase Enquiry"
          roleTag="Purchase Enquiries"
          backPath={enquiryBase}
        >
          <PageEmpty
            title="Not found"
            description={
              Helpers.errorHandler(error) || "Enquiry not found"
            }
            actionLabel="Back to list"
            onAction={() => navigate(enquiryBase)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  const showEdit = canEditModule && isEnquiryEditable(enq.status);
  const showSend = canEditModule && canSendEnquiry(enq.status);
  const showClose = canEditModule && canCloseEnquiry(enq.status);
  const showConvert = canCreateModule && canConvertEnquiry(enq.status);

  const lineColumns = [
    {
      title: "#",
      dataIndex: "sortOrder",
      width: 50,
      render: (v, _, i) => (v ?? i) + 1,
    },
    { title: "Description", dataIndex: "description" },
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
    {
      title: "SKU / HSN",
      key: "skuHsn",
      width: 120,
      render: (_, row) => row.sku?.trim() || row.hsnSac?.trim() || "—",
    },
    { title: "UOM", dataIndex: "uom", width: 80, render: (v) => v || "—" },
    { title: "Qty", dataIndex: "quantity", width: 80 },
    { title: "Notes", dataIndex: "notes", render: (v) => v || "—" },
  ];

  return (
    <AppLayout>
      <PageShell
        title={enq.enqNo}
        subtitle={enq.subject || "Purchase enquiry"}
        roleTag="Purchase Enquiries"
        backPath={enquiryBase}
        extra={
          <PageActionBar>
            {showEdit && (
              <Button
                icon={<EditOutlined />}
                aria-label="Edit enquiry"
                onClick={() =>
                  navigate(`${enquiryBase}/${id}/edit`)
                }
              >
                Edit
              </Button>
            )}
            {showSend && (
              <Button
                type="primary"
                icon={<SendOutlined />}
                loading={sending}
                aria-label="Send enquiry"
                style={{ background: BRAND, borderColor: BRAND }}
                onClick={() =>
                  runAction("Enquiry sent", () => sendEnquiry(id).unwrap())
                }
              >
                Send
              </Button>
            )}
            {showConvert && (
              <Button
                icon={<SwapOutlined />}
                aria-label="Convert to purchase order"
                onClick={() => {
                  convertForm.setFieldsValue({
                    vendorId: enq.vendorId || undefined,
                  });
                  setConvertOpen(true);
                }}
              >
                Convert to PO
              </Button>
            )}
            {showClose && (
              <Button
                icon={<StopOutlined />}
                loading={closing}
                aria-label="Close enquiry"
                onClick={() =>
                  runAction("Enquiry closed", () => closeEnquiry(id).unwrap())
                }
              >
                Close
              </Button>
            )}
            {isSystemAdmin && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleting}
                aria-label="Delete enquiry"
                onClick={() =>
                  modal.confirm({
                    title: "Delete enquiry?",
                    okText: "Delete",
                    okButtonProps: { danger: true },
                    onOk: async () => {
                      await runAction("Enquiry deleted", () =>
                        deleteEnquiry(id).unwrap(),
                      );
                      navigate(enquiryBase);
                    },
                  })
                }
              >
                Delete
              </Button>
            )}
          </PageActionBar>
        }
      >
        {contextHolder}

        <Card style={{ borderRadius: 12, marginBottom: 16 }}>
          <Descriptions column={{ xs: 1, sm: 2, md: 3 }} bordered size="small">
            <Descriptions.Item label="Status">
              <Tag color={ENQUIRY_STATUS_COLORS[enq.status]}>{enq.status}</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Vendor">
              {enq.vendor?.name || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Branch">
              {enq.branch?.name || "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Issue Date">
              {formatEnquiryDate(enq.issueDate)}
            </Descriptions.Item>
            <Descriptions.Item label="Valid Until">
              {formatEnquiryDate(enq.validUntil)}
            </Descriptions.Item>
            <Descriptions.Item label="Converted PO">
              {enq.convertedPurchaseOrder?.poNo ? (
                <Button
                  type="link"
                  style={{ padding: 0 }}
                  onClick={() =>
                    navigate(
                      `${poBase}/${enq.convertedPurchaseOrderId}`,
                    )
                  }
                >
                  {enq.convertedPurchaseOrder.poNo}
                </Button>
              ) : (
                "—"
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Notes" span={3}>
              {enq.notes || "—"}
            </Descriptions.Item>
          </Descriptions>
        </Card>

        <Card title="Line items" style={{ borderRadius: 12 }}>
          <Table
            size="small"
            rowKey="id"
            pagination={false}
            columns={lineColumns}
            dataSource={enq.lineItems ?? []}
          />
        </Card>
      </PageShell>

      <Modal
        open={convertOpen}
        title="Convert to Purchase Order"
        okText="Convert"
        okButtonProps={{
          loading: converting,
          style: { background: BRAND, borderColor: BRAND },
        }}
        onOk={handleConvert}
        onCancel={() => setConvertOpen(false)}
        destroyOnClose
      >
        <Form form={convertForm} layout="vertical" style={{ marginTop: 16 }}>
          <Form.Item
            name="vendorId"
            label="Vendor"
            rules={[
              {
                required: !enq.vendorId,
                message: "Select a vendor to convert",
              },
            ]}
            extra="PO will be created as Draft with qty lines (set prices on the PO)."
          >
            <VendorSelect />
          </Form.Item>
          <Form.Item name="notes" label="Notes">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </AppLayout>
  );
}
