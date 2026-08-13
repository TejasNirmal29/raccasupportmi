import React, { useEffect } from "react";
import {
  Form,
  Input,
  InputNumber,
  DatePicker,
  Row,
  Col,
  Button,
  Space,
  Card,
  Typography,
  Divider,
  Select,
  Alert,
} from "antd";
import { PlusOutlined, DeleteOutlined } from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading, PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import BranchCreateBanner from "@components/BranchCreateBanner";
import {
  useGetPurchaseOrderByIdQuery,
  useCreatePurchaseOrderMutation,
  useUpdatePurchaseOrderMutation,
} from "@redux/api/purchaseOrderApi";
import { useGetQuotationSettingsQuery } from "@redux/api/quotationApi";
import VendorSelect from "../VendorSelect";
import {
  computeLineTaxable,
  computeLineTotal,
  EMPTY_PO_LINE_ITEM,
  mapPoLineItemsPayload,
  formatPoCurrency,
  toPoDatePayload,
  isPoEditable,
} from "../purchaseOrderUtils";

const { TextArea } = Input;
const { Text, Title } = Typography;
const BRAND = "var(--brand, #701a40)";
const PO_DRAFT_KEY = "raccasupportmi:po-form-draft";

function serializePoDraft(values) {
  return JSON.stringify({
    ...values,
    issueDate: values.issueDate
      ? dayjs(values.issueDate).format("YYYY-MM-DD")
      : undefined,
    validUntil: values.validUntil
      ? dayjs(values.validUntil).format("YYYY-MM-DD")
      : undefined,
  });
}

function parsePoDraft(raw) {
  const values = JSON.parse(raw);
  return {
    ...values,
    issueDate: values.issueDate ? dayjs(values.issueDate) : undefined,
    validUntil: values.validUntil ? dayjs(values.validUntil) : undefined,
  };
}

export default function PurchaseOrderCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const { branches, createBranchId } = useBranch();

  const {
    data: response,
    isLoading: loadingPo,
    isError: poLoadError,
    error: poError,
  } = useGetPurchaseOrderByIdQuery(id, { skip: !isEdit });
  const [createPurchaseOrder, { isLoading: creating }] =
    useCreatePurchaseOrderMutation();
  const [updatePurchaseOrder, { isLoading: updating }] =
    useUpdatePurchaseOrderMutation();

  const po = response?.data;
  const poLocked = isEdit && po?.status && !isPoEditable(po.status);
  const lineItems = Form.useWatch("lineItems", form) ?? [];
  const { data: settingsRes } = useGetQuotationSettingsQuery(undefined, {
    skip: isEdit,
  });
  const settings = settingsRes?.data;

  useEffect(() => {
    if (po) {
      form.setFieldsValue({
        vendorId: po.vendorId,
        branchId: po.branchId,
        issueDate: po.issueDate ? dayjs(po.issueDate) : undefined,
        validUntil: po.validUntil ? dayjs(po.validUntil) : undefined,
        placeOfSupply: po.placeOfSupply,
        terms: po.terms,
        notes: po.notes,
        billingCompanyName: po.billingCompanyName,
        billingContactName: po.billingContactName,
        billingPhone: po.billingPhone,
        billingAddress: po.billingAddress,
        billingCity: po.billingCity,
        billingState: po.billingState,
        billingPincode: po.billingPincode,
        billingGstNumber: po.billingGstNumber,
        lineItems: po.lineItems?.length
          ? po.lineItems.map((li) => ({
              description: li.description,
              sku: li.sku,
              uom: li.uom,
              hsnSac: li.hsnSac,
              quantity: Number(li.quantity),
              unitPrice: Number(li.unitPrice),
              discountPercent: Number(li.discountPercent) || 0,
              gstRate: Number(li.gstRate) || 0,
            }))
          : [{ ...EMPTY_PO_LINE_ITEM }],
      });
    }
  }, [po, form]);

  // Prefill company address from quotation settings on create
  useEffect(() => {
    if (isEdit || !settings) return;
    const current = form.getFieldValue("billingCompanyName");
    if (current) return;
    form.setFieldsValue({
      billingCompanyName: settings.companyName || undefined,
      billingContactName: settings.signatoryName || undefined,
      billingPhone: settings.companyPhone || undefined,
      billingAddress: settings.companyAddress || undefined,
      billingCity: settings.companyCity || undefined,
      billingState: settings.companyState || undefined,
      billingPincode: settings.companyPincode || undefined,
      billingGstNumber: settings.companyGstin || undefined,
    });
  }, [isEdit, settings, form]);

  // Restore draft + vendor selected after creating a vendor on another page
  useEffect(() => {
    if (isEdit) return;

    const draftRaw = sessionStorage.getItem(PO_DRAFT_KEY);
    if (draftRaw) {
      try {
        form.setFieldsValue(parsePoDraft(draftRaw));
      } catch {
        /* ignore bad draft */
      }
      sessionStorage.removeItem(PO_DRAFT_KEY);
    }

    const vendorId = searchParams.get("vendorId");
    if (vendorId) {
      form.setFieldsValue({ vendorId });
      const next = new URLSearchParams(searchParams);
      next.delete("vendorId");
      setSearchParams(next, { replace: true });
    }
    // Only on mount / when return query changes — not when editing an existing PO
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  const saveDraftBeforeVendorCreate = () => {
    try {
      sessionStorage.setItem(
        PO_DRAFT_KEY,
        serializePoDraft(form.getFieldsValue(true)),
      );
    } catch {
      /* ignore quota errors */
    }
  };

  const totals = (lineItems ?? []).reduce(
    (acc, item) => {
      const taxable = computeLineTaxable(
        item?.quantity,
        item?.unitPrice,
        item?.discountPercent,
      );
      const total = computeLineTotal(
        item?.quantity,
        item?.unitPrice,
        item?.discountPercent,
        item?.gstRate,
      );
      acc.subtotal += taxable;
      acc.grandTotal += total;
      return acc;
    },
    { subtotal: 0, grandTotal: 0 },
  );

  const onFinish = async (values) => {
    try {
      const payload = {
        vendorId: values.vendorId,
        branchId: values.branchId || createBranchId || undefined,
        issueDate: toPoDatePayload(values.issueDate),
        validUntil: toPoDatePayload(values.validUntil),
        placeOfSupply: values.placeOfSupply?.trim() || null,
        terms: values.terms?.trim() || null,
        notes: values.notes?.trim() || null,
        billingCompanyName: values.billingCompanyName?.trim() || null,
        billingContactName: values.billingContactName?.trim() || null,
        billingPhone: values.billingPhone?.trim() || null,
        billingAddress: values.billingAddress?.trim() || null,
        billingCity: values.billingCity?.trim() || null,
        billingState: values.billingState?.trim() || null,
        billingPincode: values.billingPincode?.trim() || null,
        billingGstNumber: values.billingGstNumber?.trim() || null,
        lineItems: mapPoLineItemsPayload(values.lineItems),
      };

      if (isEdit) {
        await updatePurchaseOrder({ id, ...payload }).unwrap();
        notify("success", { message: "Purchase order updated" });
        navigate(`/super-admin/purchase-orders/${id}`);
      } else {
        const created = await createPurchaseOrder(payload).unwrap();
        notify("success", { message: "Purchase order created" });
        navigate(`/super-admin/purchase-orders/${created.data.id}`);
      }
    } catch (err) {
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isEdit && loadingPo) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Purchase Order"
          subtitle="Loading..."
          roleTag="Purchase Orders"
          backPath="/super-admin/purchase-orders?tab=vendor"
        >
          <PageLoading tip="Loading purchase order…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isEdit && (poLoadError || !po)) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Purchase Order"
          subtitle="Not found"
          roleTag="Purchase Orders"
          backPath="/super-admin/purchase-orders?tab=vendor"
        >
          <PageEmpty
            title="Not found"
            description={
              Helpers.errorHandler(poError) ||
              "This purchase order could not be loaded."
            }
            actionLabel="Back to list"
            onAction={() => navigate("/super-admin/purchase-orders?tab=vendor")}
          />
        </PageShell>
      </AppLayout>
    );
  }

  if (poLocked) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Purchase Order"
          subtitle={po?.poNo}
          roleTag="Purchase Orders"
          backPath={`/super-admin/purchase-orders/${id}`}
        >
          <Alert
            type="warning"
            showIcon
            message={`This purchase order is ${po.status} and cannot be edited.`}
            action={
              <Button
                type="primary"
                style={{ background: BRAND, borderColor: BRAND }}
                onClick={() => navigate(`/super-admin/purchase-orders/${id}`)}
              >
                View purchase order
              </Button>
            }
          />
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={isEdit ? "Edit Purchase Order" : "New Purchase Order"}
        subtitle={
          isEdit
            ? po?.status === "SENT"
              ? `${po?.poNo} · Submitted — changes update the open PO`
              : po?.poNo
            : "Raise a purchase order to a vendor"
        }
        roleTag="Purchase Orders"
        backPath={
          isEdit
            ? `/super-admin/purchase-orders/${id}`
            : "/super-admin/purchase-orders?tab=vendor"
        }
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          disabled={poLocked}
          initialValues={{
            issueDate: dayjs(),
            validUntil: dayjs().add(15, "day"),
            branchId: createBranchId || undefined,
            lineItems: [{ ...EMPTY_PO_LINE_ITEM }],
          }}
        >
          {!isEdit && <BranchCreateBanner />}
          {isEdit && po?.status === "SENT" && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="This PO is already submitted. Saving updates the vendor order before it is approved."
            />
          )}
          <Card title="Vendor & Dates" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="vendorId"
                  label="Vendor"
                  rules={[{ required: true, message: "Select a vendor" }]}
                  extra="Need a new supplier? Use New to open the Vendors page."
                >
                  <VendorSelect onBeforeNavigate={saveDraftBeforeVendorCreate} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="branchId"
                  label="Branch"
                  rules={
                    isEdit
                      ? [{ required: true, message: "Branch is required" }]
                      : undefined
                  }
                >
                  <Select
                    allowClear={!isEdit}
                    placeholder="Default branch"
                    options={branches.map((b) => ({
                      value: b.id,
                      label: b.code ? `${b.name} (${b.code})` : b.name,
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item
                  name="issueDate"
                  label="Issue Date"
                  rules={[{ required: true, message: "Select issue date" }]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item
                  name="validUntil"
                  label="Valid Until"
                  dependencies={["issueDate"]}
                  rules={[
                    { required: true, message: "Select validity date" },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        const issue = getFieldValue("issueDate");
                        if (
                          value &&
                          issue &&
                          dayjs(value).isBefore(dayjs(issue), "day")
                        ) {
                          return Promise.reject(
                            new Error("Valid until must be on or after issue date"),
                          );
                        }
                        return Promise.resolve();
                      },
                    }),
                  ]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="placeOfSupply" label="Place of Supply">
                  <Input placeholder="State" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card title="Company Address" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item name="billingCompanyName" label="Company Name">
                  <Input />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="billingContactName" label="Contact Name">
                  <Input />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="billingPhone" label="Phone">
                  <Input />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="billingGstNumber" label="GST Number">
                  <Input />
                </Form.Item>
              </Col>
              <Col xs={24}>
                <Form.Item name="billingAddress" label="Address">
                  <TextArea rows={2} />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="billingCity" label="City">
                  <Input />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="billingState" label="State">
                  <Input />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="billingPincode" label="Pincode">
                  <Input />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card title="Line Items" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Form.List name="lineItems">
              {(fields, { add, remove }) => (
                <>
                  {fields.map((field, index) => (
                    <Row gutter={8} key={field.key} align="middle" style={{ marginBottom: 8 }}>
                      <Col xs={24} md={5}>
                        <Form.Item
                          name={[field.name, "description"]}
                          label={index === 0 ? "Description" : undefined}
                          rules={[{ required: true, message: "Required" }]}
                          style={{ marginBottom: 8 }}
                        >
                          <Input placeholder="Item / service description" />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={2}>
                        <Form.Item
                          name={[field.name, "sku"]}
                          label={index === 0 ? "SKU" : undefined}
                          style={{ marginBottom: 8 }}
                        >
                          <Input placeholder="SKU" />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={2}>
                        <Form.Item
                          name={[field.name, "hsnSac"]}
                          label={index === 0 ? "HSN/SAC" : undefined}
                          style={{ marginBottom: 8 }}
                        >
                          <Input />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={2}>
                        <Form.Item
                          name={[field.name, "quantity"]}
                          label={index === 0 ? "Qty" : undefined}
                          rules={[{ required: true, message: "Required" }]}
                          style={{ marginBottom: 8 }}
                        >
                          <InputNumber min={0.01} style={{ width: "100%" }} />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={2}>
                        <Form.Item
                          name={[field.name, "uom"]}
                          label={index === 0 ? "UOM" : undefined}
                          style={{ marginBottom: 8 }}
                        >
                          <Input placeholder="pcs" />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={3}>
                        <Form.Item
                          name={[field.name, "unitPrice"]}
                          label={index === 0 ? "Unit Price" : undefined}
                          rules={[{ required: true, message: "Required" }]}
                          style={{ marginBottom: 8 }}
                        >
                          <InputNumber min={0} style={{ width: "100%" }} />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={2}>
                        <Form.Item
                          name={[field.name, "discountPercent"]}
                          label={index === 0 ? "Disc %" : undefined}
                          style={{ marginBottom: 8 }}
                        >
                          <InputNumber min={0} max={100} style={{ width: "100%" }} />
                        </Form.Item>
                      </Col>
                      <Col xs={12} md={2}>
                        <Form.Item
                          name={[field.name, "gstRate"]}
                          label={index === 0 ? "GST %" : undefined}
                          style={{ marginBottom: 8 }}
                        >
                          <InputNumber min={0} max={100} style={{ width: "100%" }} />
                        </Form.Item>
                      </Col>
                      <Col xs={20} md={3}>
                        <Text strong style={{ fontSize: 13 }}>
                          {formatPoCurrency(
                            computeLineTotal(
                              lineItems?.[index]?.quantity,
                              lineItems?.[index]?.unitPrice,
                              lineItems?.[index]?.discountPercent,
                              lineItems?.[index]?.gstRate,
                            ),
                          )}
                        </Text>
                      </Col>
                      <Col xs={4} md={1}>
                        {fields.length > 1 && (
                          <Button
                            type="text"
                            danger
                            icon={<DeleteOutlined />}
                            aria-label="Remove line item"
                            onClick={() => remove(field.name)}
                          />
                        )}
                      </Col>
                    </Row>
                  ))}
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() => add({ ...EMPTY_PO_LINE_ITEM })}
                    block
                  >
                    Add Line Item
                  </Button>
                </>
              )}
            </Form.List>

            <Divider />
            <Row justify="end">
              <Col xs={24} md={8}>
                <Space direction="vertical" style={{ width: "100%" }} size={4}>
                  <Row justify="space-between">
                    <Text type="secondary">Taxable amount</Text>
                    <Text>{formatPoCurrency(totals.subtotal)}</Text>
                  </Row>
                  <Row justify="space-between">
                    <Title level={5} style={{ margin: 0 }}>
                      Grand Total
                    </Title>
                    <Title level={5} style={{ margin: 0, color: BRAND }}>
                      {formatPoCurrency(totals.grandTotal)}
                    </Title>
                  </Row>
                </Space>
              </Col>
            </Row>
          </Card>

          <Card title="Terms & Notes" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Form.Item name="terms" label="Terms & Conditions">
              <TextArea rows={4} />
            </Form.Item>
            <Form.Item name="notes" label="Internal Notes">
              <TextArea rows={2} />
            </Form.Item>
          </Card>

          <Space>
            <Button
              type="primary"
              htmlType="submit"
              loading={creating || updating}
              style={{ background: BRAND, borderColor: BRAND }}
            >
              {isEdit ? "Save Changes" : "Create Purchase Order"}
            </Button>
            <Button onClick={() => navigate(-1)}>Cancel</Button>
          </Space>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
