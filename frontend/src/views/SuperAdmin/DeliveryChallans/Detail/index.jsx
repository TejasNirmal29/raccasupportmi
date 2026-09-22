import React, { useState } from "react";
import {
  Descriptions,
  Button,
  Space,
  Table,
  Card,
  Typography,
  Modal,
  Input,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  SendOutlined,
  StopOutlined,
  NumberOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { PageLoading, PageEmpty, PageError } from "@components/PageStates";
import PageActionBar from "@components/PageActionBar";
import StatusTag from "@components/StatusTag";
import {
  useGetDeliveryChallanByIdQuery,
  useDeleteDeliveryChallanMutation,
  useDispatchDeliveryChallanMutation,
  useCancelDeliveryChallanMutation,
  useUpdateDeliveryChallanMutation,
} from "@redux/api/deliveryChallanApi";
import {
  DC_STATUS_COLORS,
  DC_STATUS_LABELS,
  DC_REMARK_LABEL,
  formatDcDate,
  formatDcDisplay,
  isDcEditable,
  isDcNoEditable,
} from "../deliveryChallanUtils";
import { deliveryChallanBasePath } from "../deliveryChallanPaths";
import DeliveryChallanExportButtons from "../DeliveryChallanExportButtons";

const { Text, Paragraph } = Typography;
const BRAND = "#701a40";

export default function DeliveryChallanDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const base = deliveryChallanBasePath(pathname);
  const notify = useNotifier();
  const { can, isSystemAdmin } = useModulePermission();
  const {
    data: response,
    isLoading,
    isError,
    error: loadError,
  } = useGetDeliveryChallanByIdQuery(
    id,
    { skip: !id },
  );
  const [dispatchDc, { isLoading: dispatching }] =
    useDispatchDeliveryChallanMutation();
  const [cancelDc, { isLoading: cancelling }] =
    useCancelDeliveryChallanMutation();
  const [deleteDc, { isLoading: deleting }] = useDeleteDeliveryChallanMutation();
  const [updateDc, { isLoading: updatingDcNo }] =
    useUpdateDeliveryChallanMutation();
  const [dcNoModalOpen, setDcNoModalOpen] = useState(false);
  const [dcNoDraft, setDcNoDraft] = useState("");

  const dc = response?.data;
  const canEdit = can(MODULE.DELIVERY_CHALLANS, "edit");
  const canApprove = can(MODULE.DELIVERY_CHALLANS, "approve");
  const canDelete = Boolean(isSystemAdmin);

  if (isLoading) {
    return (
      <AppLayout>
        <PageLoading />
      </AppLayout>
    );
  }
  if (isError || !dc) {
    const message = Helpers.errorHandler(loadError);
    if (loadError?.status === 403) {
      return (
        <AppLayout>
          <PageError
            status="403"
            title="Access denied"
            subTitle={message}
            homePath={base}
            actionLabel="Back to delivery challans"
          />
        </AppLayout>
      );
    }

    return (
      <AppLayout>
        <PageEmpty
          title="Delivery challan not found"
          description={
            loadError?.status === 404
              ? "This delivery challan was deleted or does not exist."
              : message
          }
          actionLabel="Back to delivery challans"
          onAction={() => navigate(base)}
        />
      </AppLayout>
    );
  }

  const handleDispatch = () => {
    Modal.confirm({
      title: "Dispatch this challan?",
      content:
        "This will mark the challan as dispatched.",
      okText: "Dispatch",
      onOk: async () => {
        try {
          await dispatchDc(id).unwrap();
          notify("success", { message: "Delivery challan dispatched" });
        } catch (err) {
          notify("error", {
            message: "Dispatch failed",
            description: Helpers.errorHandler(err),
          });
          throw err;
        }
      },
    });
  };

  const handleCancel = () => {
    Modal.confirm({
      title: "Cancel this challan?",
      okText: "Cancel challan",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await cancelDc(id).unwrap();
          notify("success", { message: "Delivery challan cancelled" });
        } catch (err) {
          notify("error", {
            message: "Cancel failed",
            description: Helpers.errorHandler(err),
          });
          throw err;
        }
      },
    });
  };

  const handleDelete = () => {
    Modal.confirm({
      title: "Delete this challan?",
      okText: "Delete",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await deleteDc(id).unwrap();
          notify("success", { message: "Delivery challan deleted" });
          navigate(base);
        } catch (err) {
          notify("error", {
            message: "Delete failed",
            description: Helpers.errorHandler(err),
          });
          throw err;
        }
      },
    });
  };

  const openDcNoModal = () => {
    setDcNoDraft(dc.dcNo);
    setDcNoModalOpen(true);
  };

  const handleSaveDcNo = async () => {
    const trimmed = dcNoDraft.trim();
    if (!trimmed) {
      notify("error", { message: "Enter a DC number" });
      return;
    }
    try {
      await updateDc({ id: dc.id, dcNo: trimmed }).unwrap();
      notify("success", { message: "DC number updated" });
      setDcNoModalOpen(false);
    } catch (err) {
      notify("error", {
        message: "Update failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const lineColumns = [
    { title: "#", key: "sr", width: 48, render: (_, __, i) => i + 1 },
    {
      title: "Item",
      dataIndex: "description",
      render: (v, row) => (
        <div>
          <div>{v}</div>
          {(row.serials ?? []).length > 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {(row.serials ?? []).map((s) => `S/N ${s.serialNumber}`).join(" · ")}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      title: "Qty",
      key: "qty",
      width: 100,
      render: (_, row) =>
        `${row.quantity}${row.uom ? ` ${row.uom}` : ""}`,
    },
    {
      title: "Remark",
      key: "remark",
      width: 160,
      render: (_, row) =>
        row.remark === "OTHERS"
          ? row.remarkOther || "Others"
          : DC_REMARK_LABEL[row.remark] || row.remark,
    },
  ];

  return (
    <AppLayout>
      <PageShell
        title={formatDcDisplay(dc.branch, dc.dcNo)}
        subtitle={dc.customer?.companyName}
        roleTag="Sales"
        backPath={base}
        extra={
          <PageActionBar>
            <DeliveryChallanExportButtons
              dcId={dc.id}
              dcNo={dc.dcNo}
              customerName={dc.customer?.companyName}
              challanDate={dc.challanDate}
            />
            {isDcEditable(dc.status) && canEdit && (
              <Button
                icon={<EditOutlined />}
                onClick={() =>
                  navigate(`${base}/${dc.id}/edit`)
                }
              >
                Edit
              </Button>
            )}
            {isDcNoEditable(dc.status) && !isDcEditable(dc.status) && canEdit && (
              <Button icon={<NumberOutlined />} onClick={openDcNoModal}>
                Correct DC No
              </Button>
            )}
            {isDcEditable(dc.status) && canApprove && (
              <Button
                type="primary"
                icon={<SendOutlined />}
                loading={dispatching}
                style={{ background: BRAND }}
                onClick={handleDispatch}
              >
                Dispatch
              </Button>
            )}
            {isDcEditable(dc.status) && canEdit && (
              <Button
                icon={<StopOutlined />}
                loading={cancelling}
                onClick={handleCancel}
              >
                Cancel
              </Button>
            )}
            {isDcEditable(dc.status) && canDelete && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleting}
                onClick={handleDelete}
              >
                Delete
              </Button>
            )}
          </PageActionBar>
        }
      >
        <Space direction="vertical" size="middle" style={{ width: "100%" }}>
          <Card>
            <Descriptions column={{ xs: 1, sm: 2, md: 3 }} size="small">
              <Descriptions.Item label="Status">
                <StatusTag
                  status={dc.status}
                  label={DC_STATUS_LABELS[dc.status] || dc.status}
                  colors={DC_STATUS_COLORS}
                />
              </Descriptions.Item>
              <Descriptions.Item label="Date">
                {formatDcDate(dc.challanDate)}
              </Descriptions.Item>
              <Descriptions.Item label="Branch">
                {dc.branch?.name || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="PO No">
                {dc.customerPoNumber || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="PO Date">
                {formatDcDate(dc.customerPoDate)}
              </Descriptions.Item>
              <Descriptions.Item label="Courier">
                {dc.transportMode || "—"}
              </Descriptions.Item>
              <Descriptions.Item label="Customer" span={2}>
                {dc.shippingCompanyName || dc.customer?.companyName}
              </Descriptions.Item>
              <Descriptions.Item label="Total amount">
                {dc.totalAmount != null
                  ? Number(dc.totalAmount).toLocaleString("en-IN")
                  : "—"}
              </Descriptions.Item>
            </Descriptions>
            {dc.shippingAddress ? (
              <Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>
                {dc.shippingAddress}
                {dc.shippingCity ? `, ${dc.shippingCity}` : ""}
              </Paragraph>
            ) : null}
          </Card>
          <Card title="Line items">
            <Table
              rowKey="id"
              pagination={false}
              dataSource={dc.lineItems ?? []}
              columns={lineColumns}
            />
          </Card>
        </Space>
      </PageShell>
      <Modal
        title="Correct DC number"
        open={dcNoModalOpen}
        onCancel={() => setDcNoModalOpen(false)}
        onOk={handleSaveDcNo}
        confirmLoading={updatingDcNo}
        okText="Save"
      >
        <Space direction="vertical" style={{ width: "100%" }}>
          <Text type="secondary">
            Branch: {dc.branch?.name || "—"}. The number must be unique within
            this branch.
          </Text>
          <Input
            value={dcNoDraft}
            onChange={(e) => setDcNoDraft(e.target.value)}
            placeholder="DC-0001"
            size="large"
          />
        </Space>
      </Modal>
    </AppLayout>
  );
}
