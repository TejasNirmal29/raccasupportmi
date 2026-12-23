import React, { useRef, useState } from "react";
import {
  Descriptions,
  Button,
  Space,
  Table,
  Card,
  Typography,
  Modal,
  Input,
  Upload,
  Tag,
  Alert,
  Flex,
} from "antd";
import {
  EditOutlined,
  DeleteOutlined,
  SendOutlined,
  StopOutlined,
  NumberOutlined,
  UploadOutlined,
  DownloadOutlined,
  GlobalOutlined,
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
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";
import {
  useGetDeliveryChallanByIdQuery,
  useDeleteDeliveryChallanMutation,
  useDispatchDeliveryChallanMutation,
  useCancelDeliveryChallanMutation,
  useUpdateDeliveryChallanMutation,
  useUploadDeliveryChallanPodMutation,
  useLazyDownloadDeliveryChallanPodQuery,
  useLazyDownloadDeliveryChallanPodDocumentQuery,
  useRemoveDeliveryChallanPodDocumentMutation,
  useRemoveLegacyDeliveryChallanPodMutation,
} from "@redux/api/deliveryChallanApi";
import {
  DC_STATUS_COLORS,
  DC_STATUS_LABELS,
  DC_REMARK_LABEL,
  formatDcDate,
  formatDcDisplay,
  isDcEditable,
  isDcNoEditable,
  getDcDisplayStatus,
  getDcStatusHint,
} from "../deliveryChallanUtils";
import { deliveryChallanBasePath } from "../deliveryChallanPaths";
import DeliveryChallanExportButtons from "../DeliveryChallanExportButtons";
import { downloadFile } from "@utils/exportUtils";

const { Text, Paragraph } = Typography;
const BRAND = "#701a40";
const courierOptions = [
  ["SELF", "Self / Own Company"],
  ["BLUEDART", "Blue Dart"],
  ["MARK_EXPRESS", "Mark Express Pvt. Ltd."],
  ["SHREE_MARUTI", "Shree Maruti"],
  ["ANJALI_COURIERS", "Anjali Couriers Pvt. Ltd."],
  ["TIRUPATHI", "Tirupathi"],
  ["KALAYATAN_CARGO", "Kalayatan Cargo"],
  ["DTDC", "DTDC"],
  ["INDIA_POST", "India Post"],
  ["DHL_EXPRESS", "DHL Express"],
  ["FEDEX", "FedEx"],
  ["UPS", "UPS"],
  ["DELHIVERY", "Delhivery"],
  ["GATI", "Gati"],
  ["SAFEXPRESS", "Safexpress"],
  ["TCI_EXPRESS", "TCI Express"],
  ["PROFESSIONAL_COURIERS", "The Professional Couriers"],
  ["TRACKON", "Trackon"],
  ["XPRESSBEES", "XpressBees"],
  ["EKART", "Ekart Logistics"],
  ["SHADOWFAX", "Shadowfax"],
  ["VRL_LOGISTICS", "VRL Logistics"],
  ["ALLCARGO", "Allcargo Logistics"],
  ["OTHERS", "Others"],
];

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
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [dispatchPodFiles, setDispatchPodFiles] = useState([]);
  const [downloadingDocId, setDownloadingDocId] = useState(null);
  const [deletingDocId, setDeletingDocId] = useState(null);
  const [uploadPod, { isLoading: uploadingPod }] = useUploadDeliveryChallanPodMutation();
  const [downloadPod, { isFetching: downloadingPod }] = useLazyDownloadDeliveryChallanPodQuery();
  const [downloadPodDocument] = useLazyDownloadDeliveryChallanPodDocumentQuery();
  const [removePodDocument] = useRemoveDeliveryChallanPodDocumentMutation();
  const [removeLegacyPod, { isLoading: deletingLegacyPod }] =
    useRemoveLegacyDeliveryChallanPodMutation();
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

  const handleDispatch = async () => {
        try {
          const now = new Date();
          const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
          const podFiles = dispatchPodFiles
            .map((item) => item.originFileObj || item)
            .filter(Boolean);
          await dispatchDc({
            id,
            dispatchDate: localDate,
            podFiles,
          }).unwrap();
          setDispatchModalOpen(false);
          setDispatchPodFiles([]);
          notify("success", {
            message:
              podFiles.length > 0
                ? "Delivery challan dispatched and closed with signed POD"
                : "Delivery challan dispatched",
          });
        } catch (err) {
          notify("error", {
            message: "Dispatch failed",
            description: Helpers.errorHandler(err),
          });
        }
  };

  const handlePodUpload = async (file) => {
    try {
      await uploadPod({ id, file }).unwrap();
      notify("success", { message: "Signed POD uploaded; delivery closed" });
    } catch (err) {
      notify("error", { message: "POD upload failed", description: Helpers.errorHandler(err) });
    }
  };

  const handlePodDownload = async () => {
    try {
      const result = await downloadPod(id);
      if (result.error) throw result.error;
      if (!(result.data instanceof Blob) || result.data.size === 0) throw new Error("The POD file is empty");
      downloadFile(result.data, dc.podFileName || `signed-pod-${dc.dcNo}`);
    } catch (err) {
      notify("error", { message: "POD download failed", description: Helpers.errorHandler(err) });
    }
  };

  const handlePodDocumentDownload = async (doc) => {
    setDownloadingDocId(doc.id);
    try {
      const result = await downloadPodDocument({ id, docId: doc.id });
      if (result.error) throw result.error;
      if (!(result.data instanceof Blob) || result.data.size === 0) throw new Error("The POD file is empty");
      downloadFile(result.data, doc.name || `signed-pod-${dc.dcNo}`);
    } catch (err) {
      notify("error", { message: "POD download failed", description: Helpers.errorHandler(err) });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handlePodDocumentDelete = (doc) => {
    Modal.confirm({
      title: "Remove this POD document?",
      content: `This will permanently delete "${doc.name || "POD document"}". If no POD documents remain, the delivery challan will return to pending POD status.`,
      okText: "Delete POD",
      okButtonProps: { danger: true },
      onOk: async () => {
        setDeletingDocId(doc.id);
        try {
          await removePodDocument({ id, docId: doc.id }).unwrap();
          notify("success", { message: "POD document removed" });
        } catch (err) {
          notify("error", {
            message: "Could not remove POD document",
            description: Helpers.errorHandler(err),
          });
        } finally {
          setDeletingDocId(null);
        }
      },
    });
  };

  const handleLegacyPodDelete = () => {
    Modal.confirm({
      title: "Remove this POD file?",
      content: `This will permanently delete "${dc.podFileName || "POD file"}" and return the delivery to pending POD status.`,
      okText: "Delete POD",
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removeLegacyPod(id).unwrap();
          notify("success", { message: "POD file removed" });
        } catch (err) {
          notify("error", {
            message: "Could not remove POD file",
            description: Helpers.errorHandler(err),
          });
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
                onClick={() => {
                  setDispatchModalOpen(true);
                }}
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
                <Space direction="vertical" size={3} align="start">
                  <StatusTag
                    status={getDcDisplayStatus(dc) || dc.status}
                    label={DC_STATUS_LABELS[getDcDisplayStatus(dc)] || getDcDisplayStatus(dc) || dc.status}
                    colors={DC_STATUS_COLORS}
                  />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {getDcStatusHint(dc)}
                  </Text>
                </Space>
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
              {dc.dispatchDate && <Descriptions.Item label="Dispatch date">{formatDcDate(dc.dispatchDate)}</Descriptions.Item>}
              {dc.courierCompany === "SELF" ? (
                <>
                  {dc.selfPersonName && <Descriptions.Item label="Carried by">{dc.selfPersonName}</Descriptions.Item>}
                </>
              ) : (
                <>
                  {dc.courierCompany && <Descriptions.Item label="Courier company">{courierOptions.find(([value]) => value === dc.courierCompany)?.[1] || dc.courierOtherName || dc.courierCompany}</Descriptions.Item>}
                  {dc.docketNumber && <Descriptions.Item label="Docket number">{dc.docketNumber}</Descriptions.Item>}
                </>
              )}
              <Descriptions.Item label="Customer" span={2}>
                {dc.shippingCompanyName || dc.customer?.companyName}
              </Descriptions.Item>
              {(dc.shippingContactName || dc.customer?.pocName) && (
                <Descriptions.Item label="Contact">
                  {dc.shippingContactName || dc.customer?.pocName}
                </Descriptions.Item>
              )}
              {(dc.shippingPhone || customerContactPhone(dc.customer)) && (
                <Descriptions.Item label="Phone">
                  {dc.shippingPhone || customerContactPhone(dc.customer)}
                </Descriptions.Item>
              )}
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
          {dc.courierCompany && dc.courierCompany !== "SELF" && (
            <Card size="small" title="Shipment tracking">
              <Flex justify="space-between" align="center" wrap gap="middle">
                <Space direction="vertical" size={2}>
                  <Text strong>
                    {courierOptions.find(([value]) => value === dc.courierCompany)?.[1] || dc.courierOtherName || dc.courierCompany}
                  </Text>
                  {dc.docketNumber && (
                    <Text type="secondary">Docket / AWB: {dc.docketNumber}</Text>
                  )}
                </Space>
                {dc.trackingLink ? (
                  <Button
                    type="primary"
                    icon={<GlobalOutlined />}
                    href={dc.trackingLink}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Track shipment
                  </Button>
                ) : (
                  <Text type="secondary">No tracking link is available for this dispatch.</Text>
                )}
              </Flex>
            </Card>
          )}
          {dc.status === "DISPATCHED" && (() => {
            const podDocuments = Array.isArray(dc.podDocuments) ? dc.podDocuments : [];
            const podCount = podDocuments.length > 0 ? podDocuments.length : dc.podFileName ? 1 : 0;
            const hasAnyPod = podCount > 0;
            return (
              <Card
                title="Proof of delivery"
                extra={(
                  <Tag color={hasAnyPod && dc.podStatus === "RECEIVED" ? "success" : "warning"}>
                    {hasAnyPod && dc.podStatus === "RECEIVED"
                      ? "Delivery closed"
                      : dc.podStatus === "RECEIVED"
                        ? "POD received · file missing"
                        : "POD pending"}
                  </Tag>
                )}
              >
                <Space direction="vertical" size="middle" style={{ width: "100%" }}>
                  <Text type="secondary">
                    {dc.podStatus === "RECEIVED"
                      ? hasAnyPod
                        ? `Signed proof received${dc.podReceivedAt ? ` on ${formatDcDate(dc.podReceivedAt)}` : ""}. The delivery is closed.`
                        : "This delivery was marked received earlier, but has no signed file attached. Upload the signed copy to complete the record."
                      : `Upload the signed invoice or challan copy to close this delivery${dc.podDueDate ? `. POD requested by ${formatDcDate(dc.podDueDate)}` : ""}.`}
                  </Text>
                  <Space wrap>
                    {podDocuments.length > 0
                      ? podDocuments.map((doc, index) => (
                          <Space.Compact key={doc.id}>
                            <Button
                              icon={<DownloadOutlined />}
                              loading={downloadingDocId === doc.id}
                              onClick={() => handlePodDocumentDownload(doc)}
                            >
                              {doc.name || `Download POD ${index + 1}`}
                            </Button>
                            {canEdit && (
                              <Button
                                danger
                                icon={<DeleteOutlined />}
                                loading={deletingDocId === doc.id}
                                aria-label={`Delete ${doc.name || `POD ${index + 1}`}`}
                                onClick={() => handlePodDocumentDelete(doc)}
                              />
                            )}
                          </Space.Compact>
                        ))
                      : dc.podFileName && (
                          <Space.Compact>
                            <Button
                              icon={<DownloadOutlined />}
                              loading={downloadingPod}
                              onClick={handlePodDownload}
                            >
                              Download signed POD
                            </Button>
                            {canEdit && (
                              <Button
                                danger
                                icon={<DeleteOutlined />}
                                loading={deletingLegacyPod}
                                aria-label="Delete signed POD"
                                onClick={handleLegacyPodDelete}
                              />
                            )}
                          </Space.Compact>
                        )}
                    {canEdit && podCount < 5 && (
                      <Upload
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        showUploadList={false}
                        disabled={uploadingPod}
                        beforeUpload={(file) => {
                          if (file.size > 10 * 1024 * 1024) {
                            notify("error", {
                              message: "File is too large",
                              description: "Choose a PDF or image up to 10 MB.",
                            });
                            return Upload.LIST_IGNORE;
                          }
                          void handlePodUpload(file);
                          return Upload.LIST_IGNORE;
                        }}
                      >
                        <Button
                          type={hasAnyPod && dc.podStatus === "RECEIVED" ? "default" : "primary"}
                          icon={<UploadOutlined />}
                          loading={uploadingPod}
                        >
                          {hasAnyPod && dc.podStatus === "RECEIVED"
                            ? `Upload additional POD (${podCount}/5)`
                            : "Upload signed POD and close delivery"}
                        </Button>
                      </Upload>
                    )}
                  </Space>
                  {canEdit && podCount < 5 && (
                    <Text type="secondary">
                      Accepted formats: PDF, JPG, PNG, or WEBP. Maximum 5 documents total, 10 MB each.
                    </Text>
                  )}
                </Space>
              </Card>
            );
          })()}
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
        title="Dispatch delivery challan"
        open={dispatchModalOpen}
        onCancel={() => {
          setDispatchModalOpen(false);
          setDispatchPodFiles([]);
        }}
        footer={null}
        width={560}
      >
        <Alert
          type="info"
          showIcon
          message="Dispatch deducts linked inventory. Upload signed POD documents now to close delivery immediately, or leave empty to start the 3-day POD reminder."
          style={{ marginBottom: 16 }}
        />
        <Card
          size="small"
          title="Proof of delivery"
          extra={
            <Tag color={dispatchPodFiles.length > 0 ? "green" : "orange"}>
              {dispatchPodFiles.length > 0 ? "Will close on dispatch" : "POD pending"}
            </Tag>
          }
          style={{ marginBottom: 16 }}
        >
          <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
            {dispatchPodFiles.length > 0
              ? "Signed POD files are attached. Delivery will close immediately when dispatch succeeds."
              : "Without POD files, delivery stays dispatched with POD pending and is requested 3 days after dispatch."}
          </Typography.Paragraph>
          <Typography.Text strong style={{ display: "block", marginBottom: 8 }}>
            Signed POD documents (optional, up to 5)
          </Typography.Text>
          <Upload
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            fileList={dispatchPodFiles}
            beforeUpload={(file) => {
              if (file.size > 10 * 1024 * 1024) {
                notify("error", {
                  message: "File is too large",
                  description: "Choose a PDF or image up to 10 MB.",
                });
                return Upload.LIST_IGNORE;
              }
              setDispatchPodFiles((prev) => {
                if (prev.length >= 5) {
                  notify("error", {
                    message: "Maximum 5 POD documents",
                    description: "Remove a file before adding another.",
                  });
                  return prev;
                }
                return [...prev, { uid: file.uid, name: file.name, status: "done", originFileObj: file }];
              });
              return false;
            }}
            onRemove={(file) => {
              setDispatchPodFiles((prev) => prev.filter((item) => item.uid !== file.uid));
            }}
          >
            <Button icon={<UploadOutlined />} disabled={dispatchPodFiles.length >= 5}>
              Select signed POD files ({dispatchPodFiles.length}/5)
            </Button>
          </Upload>
          <Typography.Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
            Accepted formats: PDF, JPG, PNG, or WEBP. Maximum 5 files, 10 MB each.
          </Typography.Text>
        </Card>
        <Space style={{ width: "100%", justifyContent: "flex-end" }}>
          <Button
            onClick={() => {
              setDispatchModalOpen(false);
              setDispatchPodFiles([]);
            }}
          >
            Cancel
          </Button>
          <Button type="primary" loading={dispatching} onClick={handleDispatch}>
            Confirm dispatch
          </Button>
        </Space>
      </Modal>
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
