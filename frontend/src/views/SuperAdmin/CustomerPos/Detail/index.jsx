import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Col,
  Descriptions,
  Modal,
  Row,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from "antd";
import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  ExportOutlined,
  FilePdfOutlined,
  PictureOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import PageActionBar from "@components/PageActionBar";
import { PageEmpty, PageLoading } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import { downloadFile } from "@utils/exportUtils";
import {
  useDeleteCustomerPoMutation,
  useGetCustomerPoByIdQuery,
  useLazyDownloadCustomerPoFileQuery,
  useReviseCustomerPoMutation,
} from "@redux/api/customerPoApi";
import useQuotationBasePath from "@hooks/useQuotationBasePath";
import {
  customerPoBasePath,
  purchaseOrderBasePath,
} from "@helpers/portalPaths";

const { Text, Paragraph } = Typography;
const BRAND = "var(--brand, #9333ea)";

const STATUS_COLORS = {
  RECEIVED: "processing",
  LINKED: "success",
  ARCHIVED: "default",
};

function isPdfAttachment(fileName, contentType) {
  const name = (fileName || "").toLowerCase();
  if (name.endsWith(".pdf")) return true;
  return contentType === "application/pdf";
}

function isImageAttachment(fileName, contentType) {
  const name = (fileName || "").toLowerCase();
  if (/\.(jpe?g|png|webp)$/i.test(name)) return true;
  return Boolean(contentType?.startsWith("image/"));
}

export default function CustomerPoDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const customerPoBase = customerPoBasePath(pathname);
  const poHubPath = `${purchaseOrderBasePath(pathname)}?tab=customer`;
  const quotationBase = useQuotationBasePath();
  const notify = useNotifier();
  const { can, isSystemAdmin } = useModulePermission();
  const canView = can(MODULE.CUSTOMER_POS, "view");
  const canEdit = can(MODULE.CUSTOMER_POS, "edit");
  const canViewDc = can(MODULE.DELIVERY_CHALLANS, "view");
  const canCreateDc = can(MODULE.DELIVERY_CHALLANS, "create");
  const dcBase = pathname.startsWith("/technician")
    ? "/technician/delivery-challans"
    : "/super-admin/delivery-challans";

  const {
    data: response,
    isLoading,
    isError,
    error,
  } = useGetCustomerPoByIdQuery(id, { skip: !id });
  const [deletePo, { isLoading: deleting }] = useDeleteCustomerPoMutation();
  const [revisePo, { isLoading: revising }] = useReviseCustomerPoMutation();
  const [fetchFile, { isFetching: fileLoading }] =
    useLazyDownloadCustomerPoFileQuery();

  const po = response?.data;
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewType, setPreviewType] = useState(null);
  const [previewError, setPreviewError] = useState(null);

  const hasFile = Boolean(po?.filePath);

  useEffect(() => {
    if (!id || !hasFile || !canView) {
      setPreviewUrl(null);
      setPreviewType(null);
      setPreviewError(null);
      return undefined;
    }

    let objectUrl;
    let cancelled = false;

    (async () => {
      try {
        setPreviewError(null);
        const result = await fetchFile(id);
        if (cancelled) return;
        if (result.error) throw result.error;

        const blob = result.data;
        if (!blob || !(blob instanceof Blob) || blob.size === 0) {
          throw new Error("Empty file response");
        }
        if (
          blob.type?.includes("application/json") ||
          blob.type?.includes("text/plain")
        ) {
          const text = await blob.text();
          throw new Error(text || "Failed to load file");
        }

        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
        setPreviewType(blob.type || "");
      } catch (err) {
        if (!cancelled) {
          setPreviewUrl(null);
          setPreviewType(null);
          setPreviewError(Helpers.errorHandler(err) || "Could not load file");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, hasFile, canView, fetchFile]);

  const previewKind = useMemo(() => {
    if (!hasFile) return "none";
    if (isPdfAttachment(po?.fileName, previewType)) return "pdf";
    if (isImageAttachment(po?.fileName, previewType)) return "image";
    return "other";
  }, [hasFile, po?.fileName, previewType]);

  const handleDownload = async () => {
    try {
      const result = await fetchFile(id);
      if (result.error) throw result.error;
      const blob = result.data;
      if (!blob || !(blob instanceof Blob)) throw new Error("Invalid file");
      downloadFile(blob, po?.fileName || `${po?.poNumber || "customer-po"}.pdf`);
      notify("success", { message: "Download started" });
    } catch (err) {
      notify("error", {
        message: "Download failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleOpenTab = () => {
    if (!previewUrl) return;
    window.open(previewUrl, "_blank", "noopener,noreferrer");
  };

  const handleDelete = () => {
    Modal.confirm({
      title: "Delete this customer PO?",
      content: `This will soft-delete ${po?.poNumber ?? "this customer PO"}.`,
      okText: "Delete",
      okButtonProps: { danger: true, loading: deleting },
      onOk: async () => {
        try {
          await deletePo(id).unwrap();
          notify("success", { message: "Customer PO deleted" });
          navigate(poHubPath);
        } catch (err) {
          notify("error", {
            message: "Delete failed",
            description: Helpers.errorHandler(err),
          });
        }
      },
    });
  };

  if (isLoading) {
    return (
      <AppLayout>
        <PageShell
          title="Customer PO"
          subtitle="Loading…"
          roleTag="Sales"
          backPath={poHubPath}
        >
          <PageLoading tip="Loading customer PO…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isError || !po) {
    return (
      <AppLayout>
        <PageShell
          title="Customer PO"
          subtitle="Not found"
          roleTag="Sales"
          backPath={poHubPath}
        >
          <PageEmpty
            title="Customer PO not found"
            description={
              Helpers.errorHandler(error) ||
              "This customer purchase order could not be loaded."
            }
            actionLabel="Back to list"
            onAction={() => navigate(poHubPath)}
          />
        </PageShell>
      </AppLayout>
    );
  }

  const customerLabel =
    po.customer?.companyName || po.customer?.pocName || "—";

  return (
    <AppLayout>
      <PageShell
        title={po.poNumber}
        subtitle={customerLabel}
        roleTag="Sales"
        backPath={poHubPath}
        extra={
          <PageActionBar>
            {canCreateDc && (
              <Button
                aria-label="Create delivery challan"
                onClick={() => navigate(`${dcBase}/new?poId=${id}`)}
              >
                Create Delivery Challan
              </Button>
            )}
            {canEdit && po.status !== "ARCHIVED" && (
              <Button
                aria-label="Revise customer PO"
                loading={revising}
                onClick={() => {
                  Modal.confirm({
                    title: "Revise Customer PO",
                    content:
                      "This will archive the current PO snapshot and create a new editable revision.",
                    okText: "Revise PO",
                    onOk: async () => {
                      try {
                        const res = await revisePo({ id: po.id }).unwrap();
                        notify.success("Customer PO revised");
                        if (res?.data?.id) {
                          navigate(`${customerPoBase}/${res.data.id}`);
                        }
                      } catch (err) {
                        notify.error(
                          err?.data?.message || "Failed to revise Customer PO",
                        );
                      }
                    },
                  });
                }}
              >
                Revise PO
              </Button>
            )}
            {canEdit && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                style={{ background: BRAND, borderColor: BRAND }}
                aria-label="Edit customer PO"
                onClick={() => navigate(`${customerPoBase}/${id}/edit`)}
              >
                Edit
              </Button>
            )}
            {hasFile && (
              <>
                <Button
                  icon={<DownloadOutlined />}
                  loading={fileLoading}
                  aria-label="Download attached file"
                  onClick={handleDownload}
                >
                  Download
                </Button>
                <Button
                  icon={<ExportOutlined />}
                  disabled={!previewUrl}
                  aria-label="Open attachment in new tab"
                  onClick={handleOpenTab}
                >
                  Open
                </Button>
              </>
            )}
            {isSystemAdmin && (
              <Button
                danger
                icon={<DeleteOutlined />}
                loading={deleting}
                aria-label="Delete customer PO"
                onClick={handleDelete}
              >
                Delete
              </Button>
            )}
          </PageActionBar>
        }
      >
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Text type="secondary" style={{ fontSize: 12 }}>
                Status
              </Text>
              <div>
                <Tag
                  color={STATUS_COLORS[po.status] ?? "default"}
                  style={{ marginTop: 4 }}
                >
                  {po.status}
                </Tag>
              </div>
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Text type="secondary" style={{ fontSize: 12 }}>
                Received
              </Text>
              <div>
                <Text strong>
                  {po.receivedDate
                    ? dayjs(po.receivedDate).format("DD-MMM-YYYY")
                    : "—"}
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

        <Card
          title="PO Details"
          bordered={false}
          style={{ borderRadius: 12, marginBottom: 16 }}
        >
          <Descriptions column={{ xs: 1, sm: 2, md: 3 }} bordered size="small">
            <Descriptions.Item label="PO Number">{po.poNumber}</Descriptions.Item>
            <Descriptions.Item label="Customer">{customerLabel}</Descriptions.Item>
            <Descriptions.Item label="Quotation">
              {po.quotation?.quoteNo ? (
                <Button
                  type="link"
                  style={{ padding: 0, height: "auto", color: BRAND }}
                  onClick={() =>
                    navigate(`${quotationBase}/${po.quotationId}`)
                  }
                >
                  {po.quotation.quoteNo}
                </Button>
              ) : (
                "—"
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Branch">
              {po.branch?.name
                ? `${po.branch.name}${po.branch.code ? ` (${po.branch.code})` : ""}`
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Received Date">
              {po.receivedDate
                ? dayjs(po.receivedDate).format("DD-MMM-YYYY")
                : "—"}
            </Descriptions.Item>
            <Descriptions.Item label="Attachment">
              {po.fileName || (hasFile ? "Attached file" : "None")}
            </Descriptions.Item>
            <Descriptions.Item label="Notes" span={3}>
              {po.notes ? (
                <Paragraph style={{ marginBottom: 0, whiteSpace: "pre-wrap" }}>
                  {po.notes}
                </Paragraph>
              ) : (
                "—"
              )}
            </Descriptions.Item>
          </Descriptions>

          <Card
            size="small"
            title={`Product Lines (${po.lines?.length ?? 0})`}
            style={{ marginTop: 16 }}
          >
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={po.lines ?? []}
              locale={{ emptyText: "No product lines on this Customer PO" }}
              columns={[
                {
                  title: "Product",
                  dataIndex: "description",
                  key: "description",
                  render: (val, record) => (
                    <div>
                      <div style={{ fontWeight: 500 }}>
                        {record.product?.name || val}
                      </div>
                      {val && record.product?.name && val !== record.product.name && (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {val}
                        </Text>
                      )}
                    </div>
                  ),
                },
                {
                  title: "SKU",
                  dataIndex: "sku",
                  key: "sku",
                  width: 120,
                  render: (v) => v || "-",
                },
                {
                  title: "UOM",
                  dataIndex: "uom",
                  key: "uom",
                  width: 80,
                  render: (v) => v || "-",
                },
                {
                  title: "HSN/SAC",
                  dataIndex: "hsnSac",
                  key: "hsnSac",
                  width: 110,
                  render: (v) => v || "-",
                },
                {
                  title: "Ordered",
                  dataIndex: "orderedQty",
                  key: "orderedQty",
                  width: 100,
                  align: "right",
                },
                {
                  title: "Dispatched",
                  dataIndex: "dispatchedQty",
                  key: "dispatchedQty",
                  width: 105,
                  align: "right",
                  render: (v) => v ?? 0,
                },
                {
                  title: "Remaining",
                  dataIndex: "remainingQty",
                  key: "remainingQty",
                  width: 105,
                  align: "right",
                  render: (v, record) => {
                    const rem = v ?? record.orderedQty;
                    return <Tag color={rem > 0 ? "blue" : "green"}>{rem}</Tag>;
                  },
                },
              ]}
            />
          </Card>
        </Card>

        {canViewDc && (
          <Card
            title={`Linked Delivery Challans (${po.deliveryChallans?.length ?? 0})`}
            bordered={false}
            style={{ borderRadius: 12, marginBottom: 16 }}
          >
          <Table
            size="small"
            rowKey="id"
            loading={isLoading}
            pagination={false}
            scroll={{ x: "max-content" }}
            dataSource={po.deliveryChallans ?? []}
            locale={{
              emptyText: "No delivery challans linked to this Customer PO",
            }}
            columns={[
              {
                title: "DC No",
                dataIndex: "dcNo",
                key: "dcNo",
                render: (val, record) =>
                  canViewDc ? (
                    <Button
                      type="link"
                      style={{ padding: 0, height: "auto", color: BRAND }}
                      onClick={() => navigate(`${dcBase}/${record.id}`)}
                    >
                      {val}
                    </Button>
                  ) : (
                    <Text strong>{val}</Text>
                  ),
              },
              {
                title: "Date",
                dataIndex: "challanDate",
                key: "challanDate",
                render: (v) => (v ? dayjs(v).format("DD-MMM-YYYY") : "—"),
              },
              {
                title: "Status",
                dataIndex: "status",
                key: "status",
                render: (v) => {
                  const colorMap = {
                    DRAFT: "default",
                    DISPATCHED: "blue",
                    DELIVERED: "green",
                    CANCELLED: "red",
                  };
                  return <Tag color={colorMap[v] ?? "default"}>{v || "—"}</Tag>;
                },
              },
              {
                title: "Dispatch Date",
                dataIndex: "dispatchDate",
                key: "dispatchDate",
                render: (v) => (v ? dayjs(v).format("DD-MMM-YYYY") : "—"),
              },
              {
                title: "Courier / Docket",
                key: "courierDocket",
                render: (_, record) => {
                  const courier =
                    record.courierCompany === "OTHER"
                      ? record.courierOtherName
                      : record.courierCompany;
                  const parts = [courier, record.docketNumber].filter(Boolean);
                  return parts.length > 0 ? parts.join(" / ") : "—";
                },
              },
              {
                title: "POD State",
                dataIndex: "podStatus",
                key: "podStatus",
                render: (v) => {
                  if (!v) return "—";
                  const podColorMap = {
                    RECEIVED: "green",
                    PENDING: "orange",
                    OVERDUE: "red",
                  };
                  return <Tag color={podColorMap[v] ?? "default"}>{v}</Tag>;
                },
              },
              ...(canViewDc
                ? [
                    {
                      title: "Action",
                      key: "action",
                      width: 90,
                      render: (_, record) => (
                        <Button
                          size="small"
                          type="link"
                          style={{ padding: 0, color: BRAND }}
                          onClick={() => navigate(`${dcBase}/${record.id}`)}
                        >
                          View
                        </Button>
                      ),
                    },
                  ]
                : []),
            ]}
          />
          </Card>
        )}

        <Card
          title={
            <Space>
              {previewKind === "image" ? (
                <PictureOutlined />
              ) : (
                <FilePdfOutlined />
              )}
              <span>Document preview</span>
            </Space>
          }
          bordered={false}
          style={{ borderRadius: 12 }}
          extra={
            hasFile ? (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {po.fileName || "Attached document"}
              </Text>
            ) : null
          }
        >
          {!hasFile ? (
            <PageEmpty
              title="No document attached"
              description="This customer PO was registered without a PDF or image upload."
            />
          ) : previewError ? (
            <PageEmpty
              title="Preview unavailable"
              description={previewError}
              actionLabel="Retry download"
              onAction={handleDownload}
            />
          ) : !previewUrl || fileLoading ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: 360,
              }}
            >
              <Spin tip="Loading document…" />
            </div>
          ) : previewKind === "pdf" ? (
            <iframe
              title={`Customer PO ${po.poNumber} PDF`}
              src={previewUrl}
              style={{
                width: "100%",
                height: "min(78vh, 900px)",
                border: "1px solid #f0f0f0",
                borderRadius: 8,
                background: "#fafafa",
              }}
            />
          ) : previewKind === "image" ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                background: "#fafafa",
                borderRadius: 8,
                border: "1px solid #f0f0f0",
                padding: 16,
                maxHeight: "min(78vh, 900px)",
                overflow: "auto",
              }}
            >
              <img
                src={previewUrl}
                alt={po.fileName || "Customer PO attachment"}
                style={{
                  maxWidth: "100%",
                  height: "auto",
                  objectFit: "contain",
                }}
              />
            </div>
          ) : (
            <PageEmpty
              title="Preview not supported"
              description="This file type cannot be previewed in the browser. Use Download instead."
              actionLabel="Download"
              onAction={handleDownload}
            />
          )}
        </Card>
      </PageShell>
    </AppLayout>
  );
}
