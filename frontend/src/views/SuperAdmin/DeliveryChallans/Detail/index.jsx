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
  Form,
  Select,
  DatePicker,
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
import {
  useGetDeliveryChallanByIdQuery,
  useDeleteDeliveryChallanMutation,
  useDispatchDeliveryChallanMutation,
  useCancelDeliveryChallanMutation,
  useUpdateDeliveryChallanMutation,
  useUploadDeliveryChallanPodMutation,
  useLazyDownloadDeliveryChallanPodQuery,
} from "@redux/api/deliveryChallanApi";
import {
  DC_STATUS_COLORS,
  DC_STATUS_LABELS,
  DC_REMARK_LABEL,
  formatDcDate,
  formatDcDisplay,
  isDcEditable,
  isDcNoEditable,
  buildCourierTrackingLink,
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
  const [dispatchForm] = Form.useForm();
  const trackingLinkAutoRef = useRef(true);
  const [uploadPod, { isLoading: uploadingPod }] = useUploadDeliveryChallanPodMutation();
  const [downloadPod, { isFetching: downloadingPod }] = useLazyDownloadDeliveryChallanPodQuery();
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

  const handleDispatch = async (values) => {
        try {
          await dispatchDc({ id, ...values, dispatchDate: values.dispatchDate.format("YYYY-MM-DD") }).unwrap();
          setDispatchModalOpen(false);
          dispatchForm.resetFields();
          trackingLinkAutoRef.current = true;
          notify("success", { message: "Delivery challan dispatched" });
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
                  trackingLinkAutoRef.current = true;
                  dispatchForm.resetFields();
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
          {dc.status === "DISPATCHED" && (
            <Card
              title="Proof of delivery"
              extra={(
                <Tag color={dc.podFileName && dc.podStatus === "RECEIVED" ? "success" : "warning"}>
                  {dc.podFileName && dc.podStatus === "RECEIVED"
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
                    ? dc.podFileName
                      ? `Signed proof received${dc.podReceivedAt ? ` on ${formatDcDate(dc.podReceivedAt)}` : ""}. The delivery is closed.`
                      : "This delivery was marked received earlier, but has no signed file attached. Upload the signed copy to complete the record."
                    : `Upload the signed invoice or challan copy to close this delivery${dc.podDueDate ? `. POD requested by ${formatDcDate(dc.podDueDate)}` : ""}.`}
                </Text>
                <Space wrap>
                  {dc.podFileName && (
                    <Button
                      icon={<DownloadOutlined />}
                      loading={downloadingPod}
                      onClick={handlePodDownload}
                    >
                      Download signed POD
                    </Button>
                  )}
                  {canEdit && (!dc.podFileName || dc.podStatus !== "RECEIVED") && (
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
                        type="primary"
                        icon={<UploadOutlined />}
                        loading={uploadingPod}
                      >
                        Upload signed POD and close delivery
                      </Button>
                    </Upload>
                  )}
                </Space>
                {canEdit && (!dc.podFileName || dc.podStatus !== "RECEIVED") && (
                  <Text type="secondary">Accepted formats: PDF, JPG, PNG, or WEBP. Maximum size: 10 MB.</Text>
                )}
              </Space>
            </Card>
          )}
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
        onCancel={() => setDispatchModalOpen(false)}
        footer={null}
        destroyOnClose
        width={560}
      >
        <Form
          form={dispatchForm}
          layout="vertical"
          onFinish={handleDispatch}
          onValuesChange={(changedValues, allValues) => {
            if (
              Object.prototype.hasOwnProperty.call(changedValues, "courierCompany") &&
              changedValues.courierCompany !== "OTHERS"
            ) {
              dispatchForm.setFieldsValue({ courierOtherName: undefined });
            }
            if (changedValues.courierCompany === "SELF") {
              trackingLinkAutoRef.current = true;
              dispatchForm.setFieldsValue({ docketNumber: undefined, trackingLink: "" });
              return;
            }
            if (Object.prototype.hasOwnProperty.call(changedValues, "trackingLink")) {
              trackingLinkAutoRef.current = false;
              return;
            }
            if (
              trackingLinkAutoRef.current &&
              (Object.prototype.hasOwnProperty.call(changedValues, "courierCompany") ||
                Object.prototype.hasOwnProperty.call(changedValues, "docketNumber"))
            ) {
              dispatchForm.setFieldsValue({
                trackingLink: buildCourierTrackingLink(allValues.courierCompany, allValues.docketNumber) || "",
              });
            }
          }}
          initialValues={{ dispatchDate: null, trackingLink: "" }}
        >
          <Alert
            type="info"
            showIcon
            message="Dispatch deducts linked inventory and starts the 3-day POD reminder."
            style={{ marginBottom: 16 }}
          />
          <Form.Item
            name="dispatchDate"
            label="Dispatch date"
            rules={[{ required: true, message: "Select the dispatch date" }]}
          >
            <DatePicker format="DD-MMM-YYYY" style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            name="courierCompany"
            label="Delivery method"
            rules={[{ required: true, message: "Select how this delivery is being sent" }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Choose a courier or self-delivery"
              options={courierOptions.map(([value, label]) => ({ value, label }))}
            />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(previous, current) => previous.courierCompany !== current.courierCompany}>
            {({ getFieldValue }) => {
              const courier = getFieldValue("courierCompany");
              if (!courier) return null;
              if (courier === "SELF") {
                return (
                  <Form.Item
                    name="selfPersonName"
                    label="Person carrying the delivery"
                    rules={[{ required: true, message: "Enter the person's name" }]}
                  >
                    <Input placeholder="Full name" autoComplete="name" />
                  </Form.Item>
                );
              }
              return (
                <>
                  {courier === "OTHERS" && (
                    <Form.Item
                      name="courierOtherName"
                      label="Courier company name"
                      rules={[{ required: true, message: "Enter the courier company name" }]}
                    >
                      <Input placeholder="Enter courier company" />
                    </Form.Item>
                  )}
                  <Form.Item
                    name="docketNumber"
                    label="Docket / AWB number"
                    rules={[{ required: true, message: "Enter the docket or AWB number" }]}
                  >
                    <Input placeholder="Enter the shipment reference number" />
                  </Form.Item>
                  <Form.Item
                    name="trackingLink"
                    label="Tracking link (optional)"
                    rules={[{ type: "url", warningOnly: true, message: "Enter a valid tracking URL" }]}
                    extra="Suggested automatically when available. You can edit the link or leave it blank."
                  >
                    <Input placeholder="https://…" inputMode="url" />
                  </Form.Item>
                </>
              );
            }}
          </Form.Item>
          <Space style={{ width: "100%", justifyContent: "flex-end" }}>
            <Button onClick={() => setDispatchModalOpen(false)}>Cancel</Button>
            <Button type="primary" htmlType="submit" loading={dispatching}>
              Confirm dispatch
            </Button>
          </Space>
        </Form>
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
