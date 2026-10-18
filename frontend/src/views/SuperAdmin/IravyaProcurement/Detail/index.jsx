import React, { useEffect, useMemo, useState } from "react";
import { Alert, Button, Card, Checkbox, Col, Collapse, DatePicker, Descriptions, Flex, Form, Input, InputNumber, Row, Select, Spin, Tag, Typography, Upload } from "antd";
import { CheckCircleOutlined, EditOutlined, PaperClipOutlined, SaveOutlined, SendOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import dayjs from "dayjs";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useGetIravyaProcurementRequestQuery,
  useGetIravyaProcurementMessagesQuery,
  useLazyDownloadIravyaProcurementAttachmentQuery,
  useSendIravyaProcurementMessageMutation,
  useSaveIravyaProcurementOffersMutation,
  useUploadIravyaProcurementOfferAttachmentMutation,
  useUpdateIravyaProcurementStatusMutation,
} from "@redux/api/iravyaProcurementApi";

const { Text, Title } = Typography;
const TIERS = ["L1", "L2", "L3"];
const MAX_OFFER_FILES = 5;
const MAX_OFFER_FILE_BYTES = 10 * 1024 * 1024;

function TierOfferLabel({ index, tier, form }) {
  const visible = Form.useWatch(["offers", index, "visibleToBuyer"], form);
  return (
    <Flex align="center" gap={10}>
      <Text strong>{tier} service offer</Text>
      <Tag color={visible ? "green" : "default"}>{visible ? "Visible to customer" : "Hidden from customer"}</Tag>
    </Flex>
  );
}
function TierOfferFields({ index, form, requestId, uploadAttachment, notify, isTrial, subscriptionActive }) {
  const visible = Form.useWatch(["offers", index, "visibleToBuyer"], form);
  // Attachments are stored in the form but aren't registered Form.Items. `preserve`
  // is required so useWatch sees values written by Upload's onChange handler.
  const files = Form.useWatch(["offers", index, "attachments"], { form, preserve: true }) ?? [];
  const tier = TIERS[index];
  const uploadEnabled = Boolean(requestId && visible && subscriptionActive && !isTrial);
  const uploadedFileCount = files.filter((file) => file.status === "done" && file.id).length;
  const uploadInProgress = files.some((file) => file.status === "uploading");
  const canAddFile = uploadEnabled && uploadedFileCount < MAX_OFFER_FILES && !uploadInProgress;

  const uploadProps = {
    accept: ".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx",
    multiple: false,
    fileList: files,
    showUploadList: { showPreviewIcon: (file) => Boolean(file.originFileObj), showRemoveIcon: true, showDownloadIcon: false },
    beforeUpload: (file) => {
      const committedFiles = files.filter((entry) => ["done", "uploading"].includes(entry.status));
      if (committedFiles.length >= MAX_OFFER_FILES) {
        notify("warning", { message: `A tier can have up to ${MAX_OFFER_FILES} customer files` });
        return Upload.LIST_IGNORE;
      }
      if (file.size > MAX_OFFER_FILE_BYTES) {
        notify("error", { message: "File is too large", description: "Choose a file up to 10 MB." });
        return Upload.LIST_IGNORE;
      }
      return true;
    },
    customRequest: async ({ file, onSuccess, onError }) => {
      try {
        const response = await uploadAttachment({ id: requestId, tier, file }).unwrap();
        const uploaded = response?.data?.data ?? response?.data ?? response;
        if (!uploaded?.id || !uploaded?.displayName) throw new Error("The server did not confirm the uploaded file.");
        onSuccess(uploaded);
        notify("success", {
          message: "Customer file uploaded",
          description: `${uploaded.displayName} is attached to ${tier}. Save and sync the offer to share it with the customer.`,
        });
      } catch (error) {
        onError(error);
        notify("error", { message: "Could not upload customer file", description: Helpers.errorHandler(error) });
      }
    },
    onChange: ({ fileList }) => form.setFieldValue(
      ["offers", index, "attachments"],
      fileList.map((file) => {
        const uploaded = file.response;
        return uploaded?.id
          ? { ...file, id: uploaded.id, displayName: uploaded.displayName, name: uploaded.displayName, status: "done" }
          : file;
      }),
    ),
    onRemove: (file) => {
      form.setFieldValue(["offers", index, "attachments"], files.filter((entry) => entry.uid !== file.uid));
      if (file.status === "done") {
        notify("info", { message: "File removal is pending", description: "Save and sync the offer to remove this file from the customer offer." });
      }
    },
    onPreview: (file) => {
      const source = file.originFileObj;
      if (!source) {
        notify("info", { message: "Preview unavailable", description: "This saved file is attached to the offer, but its local preview is no longer available. Select the original file again to preview it." });
        return;
      }
      const url = URL.createObjectURL(source);
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      if (!source.type.startsWith("image/") && source.type !== "application/pdf") link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    },
  };
  return (
    <div style={{ paddingTop: 8 }}>
      <>
        <Row gutter={12}>
          <Col xs={24} sm={12}>
            <Form.Item name={["offers", index, "price"]} label="Price" rules={[{ required: visible, message: "Enter the offer price" }]}>
              <InputNumber min={0} precision={2} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name={["offers", index, "currency"]} label="Currency" rules={[{ required: visible }]}>
              <Select options={[{ value: "INR", label: "INR" }, { value: "USD", label: "USD" }, { value: "EUR", label: "EUR" }]} />
            </Form.Item>
          </Col>
        </Row>
        <Form.Item name={["offers", index, "description"]} label="Description (optional)">
          <Input.TextArea rows={4} maxLength={10000} showCount placeholder="Add scope or service details for the customer (optional)." />
        </Form.Item>
        <Form.Item label={`Files for this ${tier} offer (${uploadedFileCount}/${MAX_OFFER_FILES})`}>
          <Upload {...uploadProps} disabled={!canAddFile}>
            <Button icon={<PaperClipOutlined />} disabled={!canAddFile}>Attach file</Button>
          </Upload>
          <Text type="secondary">{!visible
            ? "Turn on Show to customer before adding customer-ready files."
            : !subscriptionActive
              ? "Customer files are available while the subscription is active."
              : isTrial
                ? "Trial includes L1 only. Customer file uploads require a paid plan."
              : uploadedFileCount >= MAX_OFFER_FILES
                ? "The file limit is reached. Remove a file and save/sync the offer before adding another."
                : uploadInProgress
                  ? "Your file is uploading. Please wait for the confirmation before adding another."
                : "These files belong to this tier's offer, not the request's Supporting files. They appear to the buyer after Save and sync. Remove a file here, then Save and sync to delete it from Bidmi. PDFs and images can be previewed; DOCX/XLSX files can be downloaded. Each file may be up to 10 MB."}</Text>
        </Form.Item>
        <Form.Item name={["offers", index, "internalNotes"]} label="Private RIPL note">
          <Input.TextArea rows={2} maxLength={5000} placeholder="Visible only to the RIPL team" />
        </Form.Item>
        <Form.Item name={["offers", index, "validUntil"]} label="Offer valid until">
          <DatePicker style={{ width: "100%" }} disabledDate={(date) => date && date.isBefore(dayjs(), "day")} />
        </Form.Item>
      </>
    </div>
  );
}
export default function IravyaProcurementDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canEditProcurement = can(MODULE.IRAVYA_PROCUREMENT, "edit");
  const [form] = Form.useForm();
  const [message, setMessage] = useState("");
  const [editingOffers, setEditingOffers] = useState(false);
  const { data: response, isLoading, isError, error } = useGetIravyaProcurementRequestQuery(id);
  const { data: messagesResponse, isFetching: messagesLoading } = useGetIravyaProcurementMessagesQuery(id);
  const [saveOffers, offerState] = useSaveIravyaProcurementOffersMutation();
  const [sendMessage, messageState] = useSendIravyaProcurementMessageMutation();
  const [uploadAttachment] = useUploadIravyaProcurementOfferAttachmentMutation();
  const [downloadAttachment] = useLazyDownloadIravyaProcurementAttachmentQuery();
  const [updateStatus, statusState] = useUpdateIravyaProcurementStatusMutation();
  const request = response?.data;
  const payload = request?.payload ?? {};
  const details = payload.request ?? {};
  const isTrial = (details.subscriptionTier ?? "TRIAL") === "TRIAL";
  const subscriptionActive = (details.subscriptionStatus ?? "ACTIVE") === "ACTIVE";
  const availableTiers = useMemo(() => {
    const incoming = Array.isArray(details.availableOfferTiers) ? details.availableOfferTiers : ["L1"];
    const unique = [...new Set(incoming)].filter((tier) => TIERS.includes(tier));
    return unique.length ? unique : ["L1"];
  }, [details.availableOfferTiers]);
  const firstAvailableTier = availableTiers[0];
  const visibleOfferTiers = [
    Form.useWatch(["offers", 0, "visibleToBuyer"], form),
    Form.useWatch(["offers", 1, "visibleToBuyer"], form),
    Form.useWatch(["offers", 2, "visibleToBuyer"], form),
  ];
  const hasVisibleEligibleOffer = availableTiers.some(
    (tier) => visibleOfferTiers[TIERS.indexOf(tier)] === true,
  );
  const messages = messagesResponse?.data ?? [];
  const selectedOffer = request?.offers?.find((offer) => offer.tier === request?.selectedTier);
  const canOffer = subscriptionActive && ["SENT_TO_RIPL", "RESPONSE_RECEIVED"].includes(request?.status);
  const savedOffers = Array.isArray(request?.offers) ? request.offers : [];
  const visibleSavedOffers = savedOffers.filter((offer) => offer.visibleToBuyer);
  const privateSavedOffers = savedOffers.filter((offer) => !offer.visibleToBuyer);
  const hasSavedOffers = savedOffers.length > 0;
  const showOfferForm = canEditProcurement && canOffer && (!hasSavedOffers || editingOffers || request?.status === "SENT_TO_RIPL");

  useEffect(() => {
    if (!request) return;
    const current = Array.isArray(request.offers) ? request.offers : [];
    form.setFieldsValue({
      offers: TIERS.map((tier) => {
        const saved = current.find((offer) => offer.tier === tier);
        return {
          ...saved,
          description: saved?.description ?? [saved?.serviceDetails, saved?.followUpDetails].filter(Boolean).join(String.fromCharCode(10) + String.fromCharCode(10)),
          tier,
          visibleToBuyer: saved ? (saved.visibleToBuyer ?? false) : tier === firstAvailableTier,
          attachments: (saved?.attachments ?? []).map((file) => ({ uid: file.id, id: file.id, name: file.displayName, displayName: file.displayName, type: file.mimeType, size: file.fileSizeBytes, status: "done" })),
          currency: saved?.currency ?? "INR",
          validUntil: saved?.validUntil ? dayjs(saved.validUntil) : null,
        };
      }),
    });
  }, [availableTiers, firstAvailableTier, request, form]);

  const sendOffers = async (values) => {
    const currentOffers = form.getFieldsValue(true).offers ?? values.offers ?? [];
    const eligibleOffers = currentOffers
      .map((offer, index) => ({
        ...offer,
        tier: offer?.tier ?? TIERS[index],
        visibleToBuyer: typeof form.getFieldValue(["offers", index, "visibleToBuyer"]) === "boolean"
          ? form.getFieldValue(["offers", index, "visibleToBuyer"])
          : typeof visibleOfferTiers[index] === "boolean" ? visibleOfferTiers[index] : Boolean(offer?.visibleToBuyer),
      }))
      .filter((offer) => availableTiers.includes(offer.tier));
    const visibleOffers = eligibleOffers.filter((offer) => offer.visibleToBuyer);
    if (!visibleOffers.length) {
      notify("warning", {
        message: "No customer-visible offer selected",
        description: "Enable Show to customer and enter a price for at least one tier.",
      });
      return;
    }
    const offers = eligibleOffers.filter((offer) => {
      if (offer.visibleToBuyer) return true;
      return Boolean(
        offer.publicName?.trim() ||
        offer.price !== null && offer.price !== undefined ||
        offer.description?.trim() ||
        offer.internalNotes?.trim() ||
        offer.validUntil ||
        offer.attachments?.length
      );
    }).map((offer) => ({
      ...offer,
      publicName: offer.tier,

      currency: offer.currency || "INR",
      validUntil: offer.validUntil ? dayjs(offer.validUntil).endOf("day").toISOString() : undefined,
      attachments: offer.visibleToBuyer ? (offer.attachments ?? []).filter((file) => file.status === "done" && file.id).map((file) => ({ id: file.id, displayName: file.displayName || file.name })) : [],
    }));
    try {
      await saveOffers({ id, offers }).unwrap();
      setEditingOffers(false);
      notify("success", { message: "Offers synced with Bidmi", description: "Customer-visible tiers are ready for review. Private RIPL notes remain in Racca." });
    } catch (saveError) {
      notify("error", { message: "Could not sync offers", description: Helpers.errorHandler(saveError) });
    }
  };
  const postMessage = async () => {
    const clean = message.trim();
    if (!clean) return;
    try {
      await sendMessage({ id, message: clean }).unwrap();
      setMessage("");
      notify("success", { message: "Clarification sent to the buyer" });
    } catch (sendError) {
      notify("error", { message: "Could not send clarification", description: Helpers.errorHandler(sendError) });
    }
  };

  const changeStatus = async (status) => {
    try {
      await updateStatus({ id, status }).unwrap();
      notify("success", { message: status === "COMPLETED" ? "Request marked completed" : "Request moved to in progress" });
    } catch (statusError) {
      notify("error", { message: "Could not update request status", description: Helpers.errorHandler(statusError) });
    }
  };

  const downloadFile = async (file, index) => {
    try {
      const blob = await downloadAttachment({ id, index }).unwrap();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = file.displayName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (downloadError) {
      notify("error", { message: "Could not download attachment", description: Helpers.errorHandler(downloadError) });
    }
  };

  const pageTitle = request ? `Request ${request.requestCode}` : "Iravya Procurement request";
  const pageBody = isLoading
    ? <Flex justify="center" style={{ padding: 40 }}><Spin /></Flex>
    : isError || !request
      ? <Alert type="error" showIcon message="Could not load this Iravya request" description={Helpers.errorHandler(error)} />
      : (
        <Flex vertical gap={16}>
          <Card>
            <Flex justify="space-between" align="center" gap={12} wrap style={{ marginBottom: 16 }}>
              <div>
                <Title level={4} style={{ margin: 0 }}>{request.title}</Title>
                <Text type="secondary">{request.customerName} · {request.industry}</Text>
              </div>
              <Tag>{(request.statusLabel || request.status).replaceAll("_", " ")}</Tag>
            </Flex>
            {request.lastCallbackError && <Alert type="error" showIcon style={{ marginBottom: 16 }} message="Bidmi callback failed" description={request.lastCallbackError} />}
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Bidmi request">{request.requestCode}</Descriptions.Item>
              <Descriptions.Item label="Requested by">{payload.requester?.name || "—"}</Descriptions.Item>
              <Descriptions.Item label="Email">{payload.requester?.email || "—"}</Descriptions.Item>
              <Descriptions.Item label="Phone">{payload.requester?.phone || "—"}</Descriptions.Item>
              <Descriptions.Item label="Needed by">{details.requiredBy ? dayjs(details.requiredBy).format("DD MMM YYYY") : "Not specified"}</Descriptions.Item>
              <Descriptions.Item label="Urgency">{details.urgency || "Standard"}</Descriptions.Item>
              <Descriptions.Item label="Delivery address" span={2}><Text style={{ whiteSpace: "pre-line" }}>{details.deliveryLocation || "—"}</Text></Descriptions.Item>
              <Descriptions.Item label="Request details" span={2}>{details.description || "—"}</Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title="Requested items" styles={{ body: { padding: 0 } }}>
            <DataTable
              rowKey={(item) => `${item.category}-${item.item}`}
              size="small"
              pagination={false}
              dataSource={details.items ?? []}
              columns={[
                { title: "Category", dataIndex: "category", key: "category" },
                { title: "Item", dataIndex: "item", key: "item" },
                { title: "Quantity", dataIndex: "quantity", key: "quantity", width: 100 },
                { title: "Unit", dataIndex: "unit", key: "unit", width: 100 },
                { title: "Specifications", dataIndex: "specification", key: "specification", render: (value) => value || "—" },
              ]}
            />
          </Card>

          <Card title="Request supporting files">
            {details.attachments?.length ? (
              <Flex vertical gap={8}>
                {details.attachments.map((file, index) => <Button key={`${file.displayName}-${index}`} type="link" style={{ alignSelf: "flex-start", paddingInline: 0 }} onClick={() => downloadFile(file, index)}>{file.displayName}</Button>)}
              </Flex>
            ) : <Text type="secondary">No request files attached.</Text>}
            <Text type="secondary" style={{ display: "block", marginTop: 8 }}>
              Files uploaded for an offer are listed in that tier's offer below; they are separate from request supporting files.
            </Text>
          </Card>

          {canOffer && hasSavedOffers && !editingOffers && request.status === "RESPONSE_RECEIVED" && (
            <Card
              title="Offers sent to Bidmi"
              extra={<Tag color="green" icon={<CheckCircleOutlined />}>Synced</Tag>}
            >
              <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>Bidmi can now review the customer-visible offers and choose one.</Text>
              <Row gutter={[12, 12]}>
                {visibleSavedOffers.map((offer) => (
                  <Col xs={24} md={12} xl={8} key={offer.tier}>
                    <Card size="small" title={<Flex align="center" gap={8}><Tag color="blue">{offer.tier}</Tag><Text strong>{offer.publicName || `${offer.tier} service offer`}</Text></Flex>}>
                      <Title level={4} style={{ margin: "4px 0 10px" }}>{offer.currency || "INR"} {Number(offer.price || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Title>
                      {offer.description && <Text style={{ whiteSpace: "pre-wrap", display: "block" }}>{offer.description}</Text>}
                      {offer.validUntil && <Text type="secondary" style={{ display: "block", marginTop: 10 }}>Valid until {dayjs(offer.validUntil).format("DD MMM YYYY")}</Text>}
                      {!!offer.attachments?.length && (
                        <Flex vertical gap={6} style={{ marginTop: 12 }}>
                          <Text type="secondary">Customer files ({offer.attachments.length})</Text>
                          {offer.attachments.map((file) => (
                            <Flex key={file.id} align="center" gap={8} style={{ minWidth: 0 }}>
                              <PaperClipOutlined aria-hidden="true" />
                              <Text ellipsis={{ tooltip: file.displayName }} style={{ minWidth: 0 }}>{file.displayName}</Text>
                            </Flex>
                          ))}
                        </Flex>
                      )}
                    </Card>
                  </Col>
                ))}
              </Row>
              {!!privateSavedOffers.length && (
                <Flex wrap gap={8} align="center" style={{ marginTop: 16 }}>
                  <Text type="secondary">Private RIPL tiers:</Text>
                  {privateSavedOffers.map((offer) => <Tag key={offer.tier}>{offer.tier} · RIPL only</Tag>)}
                </Flex>
              )}
              <Alert type="info" showIcon style={{ marginTop: 16 }} message="Offer files appear under their tier in Bidmi after a successful sync. To remove one, choose Edit offers, remove it from that tier, and save and sync. A failed sync keeps the previous file list so you can safely retry." />
              <Flex justify="end" style={{ marginTop: 16 }}>
                {canEditProcurement && <Button icon={<EditOutlined />} onClick={() => setEditingOffers(true)}>{request.lastCallbackError ? "Review and retry sync" : "Edit offers"}</Button>}
              </Flex>
            </Card>
          )}

          {showOfferForm && (
            <Card title="Service offer tiers" extra={<Text type="secondary">Choose which tiers the customer sees in Bidmi.</Text>}>
              <Form form={form} layout="vertical" onFinish={sendOffers} initialValues={{ offers: TIERS.map((tier) => ({ tier, visibleToBuyer: tier === firstAvailableTier, attachments: [], currency: "INR" })) }}>
                <Text type="secondary" style={{ display: "block", marginBottom: 10 }}>Available tiers for this subscription: {availableTiers.join(", ")}. Open a tier to edit it. Hidden completed tiers stay in Racca and are not sent to Bidmi.</Text>
                <Collapse
                  accordion
                  defaultActiveKey={[firstAvailableTier]}
                  items={availableTiers.map((tier) => {
                    const index = TIERS.indexOf(tier);
                    return {
                      key: tier,
                      label: <TierOfferLabel index={index} tier={tier} form={form} />,
                      extra: <Form.Item name={["offers", index, "visibleToBuyer"]} valuePropName="checked" noStyle><Checkbox onClick={(event) => event.stopPropagation()}>Show to customer</Checkbox></Form.Item>,
                      children: <TierOfferFields index={index} form={form} requestId={id} uploadAttachment={uploadAttachment} notify={notify} isTrial={isTrial} subscriptionActive={subscriptionActive} />,
                    };
                  })}
                />
                {!hasVisibleEligibleOffer && (
                  <Alert
                    type="warning"
                    showIcon
                    style={{ marginTop: 14 }}
                    message="No customer-visible offer selected"
                    description="Enable Show to customer and enter a price for at least one tier."
                  />
                )}
                <Alert type="info" showIcon style={{ marginTop: 14 }} message={`Only visible tiers and their listed files are sent to Bidmi. Hidden tiers and private notes stay in Racca. Remove a file from its tier and save and sync to delete it upstream. Available tiers: ${availableTiers.join(", ")}.`} />
                <Flex justify="end" gap={8} style={{ marginTop: 18 }}>
                  {hasSavedOffers && editingOffers && <Button onClick={() => setEditingOffers(false)} disabled={offerState.isLoading}>Cancel</Button>}
                  <Button type="primary" icon={<SaveOutlined />} loading={offerState.isLoading} onClick={() => form.submit()}>{hasSavedOffers ? "Save changes and sync" : "Save and sync offers"}</Button>
                </Flex>
              </Form>
            </Card>
          )}

          {request.status === "OFFER_SELECTED" && (
            <Card title="Customer selected this offer" extra={<Tag color="green">{request.selectedTier} selected</Tag>}>
              <Flex justify="space-between" align="center" wrap gap={16}>
                <div>
                  <Title level={4} style={{ margin: "0 0 6px" }}>{selectedOffer?.publicName || request.selectedTier}</Title>
                  <Text strong>{selectedOffer?.currency || "INR"} {Number(selectedOffer?.price || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</Text>
                  {selectedOffer?.description && <Text style={{ display: "block", whiteSpace: "pre-wrap", marginTop: 8 }}>{selectedOffer.description}</Text>}
                </div>
                {canEditProcurement && <Button type="primary" loading={statusState.isLoading} onClick={() => changeStatus("IN_PROGRESS")}>Start work</Button>}
              </Flex>
            </Card>
          )}
          {request.status === "IN_PROGRESS" && (
            <Card title="Delivery progress">
              <Flex justify="space-between" align="center" wrap gap={12}>
                <Text>Mark the request completed when the agreed service is finished.</Text>
                {canEditProcurement && <Button type="primary" loading={statusState.isLoading} onClick={() => changeStatus("COMPLETED")}>Mark completed</Button>}
              </Flex>
            </Card>
          )}
          {["SENT_TO_RIPL", "RESPONSE_RECEIVED", "OFFER_SELECTED", "IN_PROGRESS"].includes(request.status) && (
            <Card title="Clarifications with the buyer" extra={<Text type="secondary">Messages here are shared with the Bidmi requester.</Text>}>
              <Flex vertical gap={10} style={{ marginBottom: 14 }}>
                {messagesLoading ? <Spin size="small" /> : messages.length ? messages.map((entry) => (
                  <div key={entry.id} style={{ padding: 12, borderRadius: 8, background: entry.senderRole === "RIPL" ? "#f0f7ff" : "#f6f6f6" }}>
                    <Flex justify="space-between" gap={8} wrap><Text strong>{entry.senderRole === "RIPL" ? "RIPL Procurement" : "Bidmi buyer"}</Text><Text type="secondary">{dayjs(entry.createdAt).format("DD MMM YYYY, h:mm A")}</Text></Flex>
                    <Text style={{ whiteSpace: "pre-wrap" }}>{entry.message}</Text>
                  </div>
                )) : <Text type="secondary">Send a question or clarification to the buyer.</Text>}
              </Flex>
              {canEditProcurement ? (
                <Flex gap={8} align="end">
                  <Input.TextArea aria-label="Clarification for the buyer" value={message} onChange={(event) => setMessage(event.target.value)} maxLength={4000} autoSize={{ minRows: 2, maxRows: 5 }} placeholder="Type a clarification for the buyer" />
                  <Button type="primary" icon={<SendOutlined />} loading={messageState.isLoading} disabled={!message.trim()} onClick={postMessage}>Send</Button>
                </Flex>
              ) : <Text type="secondary">You have view-only access. Ask an administrator for edit permission to reply.</Text>}
            </Card>
          )}
        </Flex>
      );

  return (
    <AppLayout>
      <PageShell title={pageTitle} subtitle={request?.title || "Review the request and prepare RIPL service offers."} backPath="/super-admin/iravya-procurement" roleTag="RIPL">
        {pageBody}
      </PageShell>
    </AppLayout>
  );
}
