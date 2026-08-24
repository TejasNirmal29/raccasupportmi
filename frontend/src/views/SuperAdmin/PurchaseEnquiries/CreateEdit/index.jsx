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
  Select,
  Alert,
} from "antd";
import {
  PlusOutlined,
  DeleteOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
} from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageLoading, PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import BranchCreateBanner from "@components/BranchCreateBanner";
import UomSelect from "@components/UomSelect";
import { uomFieldRules, DEFAULT_UOM } from "@constants/uom";
import {
  useCreatePurchaseEnquiryMutation,
  useUpdatePurchaseEnquiryMutation,
  useGetPurchaseEnquiryByIdQuery,
} from "@redux/api/purchaseEnquiryApi";
import { useGetQuotationSettingsQuery } from "@redux/api/quotationApi";
import VendorSelect from "../../PurchaseOrders/VendorSelect";
import ProductLinePicker from "@components/ProductLinePicker";
import { applyProductToEnquiryLine, SKU_HSN_LINE_MAX, lineSkuHsnBlank } from "@views/SuperAdmin/Inventory/productUtils";
import {
  EMPTY_ENQUIRY_LINE,
  isEnquiryEditable,
  mapEnquiryLineItemsPayload,
  toEnquiryDatePayload,
} from "../purchaseEnquiryUtils";

const { TextArea } = Input;
const BRAND = "var(--brand, #701a40)";
const ENQUIRY_DRAFT_KEY = "raccasupportmi:enquiry-form-draft";

function serializeEnquiryDraft(values) {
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

function parseEnquiryDraft(raw) {
  const values = JSON.parse(raw);
  return {
    ...values,
    issueDate: values.issueDate ? dayjs(values.issueDate) : undefined,
    validUntil: values.validUntil ? dayjs(values.validUntil) : undefined,
  };
}

export default function PurchaseEnquiryCreateEdit() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const { branches, createBranchId } = useBranch();

  const {
    data: existingRes,
    isLoading: loadingExisting,
    isError: loadError,
    error: enquiryError,
  } = useGetPurchaseEnquiryByIdQuery(id, { skip: !isEdit });
  const [createEnquiry, { isLoading: creating }] =
    useCreatePurchaseEnquiryMutation();
  const [updateEnquiry, { isLoading: updating }] =
    useUpdatePurchaseEnquiryMutation();

  const enq = existingRes?.data;
  const enquiryLocked =
    isEdit && enq?.status && !isEnquiryEditable(enq.status);

  const { data: settingsRes } = useGetQuotationSettingsQuery(undefined, {
    skip: isEdit,
  });
  const settings = settingsRes?.data;
  const defaultUom = settings?.defaultUom?.trim() || DEFAULT_UOM;

  useEffect(() => {
    if (!enq) return;
    form.setFieldsValue({
      subject: enq.subject,
      notes: enq.notes,
      vendorId: enq.vendorId ?? undefined,
      branchId: enq.branchId ?? undefined,
      issueDate: enq.issueDate ? dayjs(enq.issueDate) : undefined,
      validUntil: enq.validUntil ? dayjs(enq.validUntil) : undefined,
      lineItems:
        enq.lineItems?.length > 0
          ? enq.lineItems.map((li) => ({
              productId: li.productId ?? null,
              description: li.description,
              sku: li.sku,
              hsnSac: lineSkuHsnBlank(li),
              uom: li.uom,
              quantity: Number(li.quantity),
              notes: li.notes,
            }))
          : [{ ...EMPTY_ENQUIRY_LINE, uom: defaultUom }],
    });
  }, [enq, form, defaultUom]);

  useEffect(() => {
    if (isEdit) return;

    const draftRaw = sessionStorage.getItem(ENQUIRY_DRAFT_KEY);
    if (draftRaw) {
      try {
        form.setFieldsValue(parseEnquiryDraft(draftRaw));
      } catch {
        /* ignore bad draft */
      }
      sessionStorage.removeItem(ENQUIRY_DRAFT_KEY);
    }

    const vendorId = searchParams.get("vendorId");
    if (vendorId) {
      form.setFieldsValue({ vendorId });
      const next = new URLSearchParams(searchParams);
      next.delete("vendorId");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit]);

  const saveDraftBeforeVendorCreate = () => {
    try {
      sessionStorage.setItem(
        ENQUIRY_DRAFT_KEY,
        serializeEnquiryDraft(form.getFieldsValue(true)),
      );
    } catch {
      /* ignore quota errors */
    }
  };

  const onFinish = async (values) => {
    try {
      const lineItems = mapEnquiryLineItemsPayload(values.lineItems);
      if (!lineItems.length) {
        notify("error", { message: "Add at least one line item" });
        return;
      }

      const payload = {
        subject: values.subject?.trim() || null,
        notes: values.notes?.trim() || null,
        vendorId: values.vendorId || null,
        branchId: values.branchId || createBranchId || undefined,
        issueDate: toEnquiryDatePayload(values.issueDate),
        validUntil: values.validUntil
          ? toEnquiryDatePayload(values.validUntil)
          : null,
        lineItems,
      };

      if (isEdit) {
        await updateEnquiry({ id, ...payload }).unwrap();
        notify("success", { message: "Enquiry updated" });
        navigate(`/super-admin/purchase-enquiries/${id}`);
      } else {
        const res = await createEnquiry(payload).unwrap();
        notify("success", { message: "Enquiry created" });
        navigate(`/super-admin/purchase-enquiries/${res?.data?.id ?? ""}`);
      }
    } catch (err) {
      notify("error", {
        message: "Save failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isEdit && loadingExisting) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Enquiry"
          subtitle="Loading..."
          roleTag="Purchase Enquiries"
          backPath="/super-admin/purchase-enquiries"
        >
          <PageLoading tip="Loading enquiry…" />
        </PageShell>
      </AppLayout>
    );
  }

  if (isEdit && (loadError || !enq)) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Enquiry"
          subtitle="Not found"
          roleTag="Purchase Enquiries"
          backPath="/super-admin/purchase-enquiries"
        >
          <PageEmpty
            title="Not found"
            description={
              Helpers.errorHandler(enquiryError) ||
              "This purchase enquiry could not be loaded."
            }
            actionLabel="Back to list"
            onAction={() => navigate("/super-admin/purchase-enquiries")}
          />
        </PageShell>
      </AppLayout>
    );
  }

  if (enquiryLocked) {
    return (
      <AppLayout>
        <PageShell
          title="Edit Enquiry"
          subtitle={enq?.enqNo}
          roleTag="Purchase Enquiries"
          backPath={`/super-admin/purchase-enquiries/${id}`}
        >
          <Alert
            type="warning"
            showIcon
            message={`This enquiry is ${enq.status} and cannot be edited.`}
            action={
              <Button
                type="primary"
                style={{ background: BRAND, borderColor: BRAND }}
                onClick={() => navigate(`/super-admin/purchase-enquiries/${id}`)}
              >
                View enquiry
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
        title={isEdit ? "Edit Enquiry" : "New Purchase Enquiry"}
        subtitle={
          isEdit
            ? enq?.enqNo
            : "Request quotes from vendors (qty-only RFQ)"
        }
        roleTag="Purchase Enquiries"
        backPath={
          isEdit
            ? `/super-admin/purchase-enquiries/${id}`
            : "/super-admin/purchase-enquiries"
        }
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          disabled={enquiryLocked}
          initialValues={{
            issueDate: dayjs(),
            branchId: createBranchId || undefined,
            lineItems: [{ ...EMPTY_ENQUIRY_LINE, uom: defaultUom }],
          }}
        >
          {!isEdit && <BranchCreateBanner />}

          <Card
            title="Vendor & Dates"
            style={{ borderRadius: 12, marginBottom: 16 }}
          >
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="vendorId"
                  label="Vendor"
                  extra="Optional for RFQ. Need a new supplier? Use New to open Vendors."
                >
                  <VendorSelect
                    onBeforeNavigate={saveDraftBeforeVendorCreate}
                  />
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
              <Col xs={24} md={12}>
                <Form.Item name="subject" label="Subject">
                  <Input placeholder="e.g. Spare parts RFQ" />
                </Form.Item>
              </Col>
              <Col xs={24} md={6}>
                <Form.Item
                  name="issueDate"
                  label="Issue Date"
                  rules={[{ required: true, message: "Select issue date" }]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} md={6}>
                <Form.Item
                  name="validUntil"
                  label="Valid Until"
                  dependencies={["issueDate"]}
                  rules={[
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        const issue = getFieldValue("issueDate");
                        if (
                          value &&
                          issue &&
                          dayjs(value).isBefore(dayjs(issue), "day")
                        ) {
                          return Promise.reject(
                            new Error(
                              "Valid until must be on or after issue date",
                            ),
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
            </Row>
          </Card>

          <Card
            title="Line Items"
            style={{ borderRadius: 12, marginBottom: 16 }}
          >
            <Form.List name="lineItems">
              {(fields, { add, remove, move }) => (
                <>
                  {fields.map((field, index) => (
                    <div
                      key={field.key}
                      style={{
                        marginBottom: 12,
                        padding: 12,
                        border: "1px solid #f0f0f0",
                        borderRadius: 8,
                        background: "#fafafa",
                      }}
                    >
                      <Form.Item name={[field.name, "productId"]} hidden>
                        <Input />
                      </Form.Item>
                      <Form.Item
                        label={index === 0 ? "Product" : undefined}
                        style={{ marginBottom: 8 }}
                      >
                        <ProductLinePicker
                          fieldName={field.name}
                          applyProduct={applyProductToEnquiryLine}
                        />
                      </Form.Item>
                      <Form.Item
                        name={[field.name, "description"]}
                        label={index === 0 ? "Description" : undefined}
                        rules={[{ required: true, message: "Required" }]}
                        style={{ marginBottom: 8 }}
                      >
                        <Input placeholder="Item / part description" />
                      </Form.Item>
                      <Row gutter={[12, 8]} align="top">
                        <Col xs={24} sm={12} md={8}>
                          <Form.Item
                            name={[field.name, "hsnSac"]}
                            label={index === 0 ? "SKU / HSN" : undefined}
                            rules={[
                              {
                                required: true,
                                whitespace: true,
                                message: "Enter SKU / HSN",
                              },
                              { max: SKU_HSN_LINE_MAX },
                            ]}
                            style={{ marginBottom: 0 }}
                          >
                            <Input
                              placeholder="SKU / HSN"
                              maxLength={SKU_HSN_LINE_MAX}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6} md={4}>
                          <Form.Item
                            name={[field.name, "uom"]}
                            label={index === 0 ? "UOM" : undefined}
                            rules={uomFieldRules({ max: 20 })}
                            style={{ marginBottom: 0 }}
                          >
                            <UomSelect
                              placeholder={defaultUom || DEFAULT_UOM}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={12} sm={6} md={4}>
                          <Form.Item
                            name={[field.name, "quantity"]}
                            label={index === 0 ? "Qty" : undefined}
                            rules={[{ required: true, message: "Required" }]}
                            style={{ marginBottom: 0 }}
                          >
                            <InputNumber
                              min={0.01}
                              style={{ width: "100%" }}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={20} sm={18} md={6}>
                          <Form.Item
                            name={[field.name, "notes"]}
                            label={index === 0 ? "Notes" : undefined}
                            style={{ marginBottom: 0 }}
                          >
                            <Input placeholder="Line notes" />
                          </Form.Item>
                        </Col>
                        <Col
                          xs={4}
                          sm={6}
                          md={2}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            justifyContent: "flex-end",
                            paddingTop: index === 0 ? 30 : 4,
                          }}
                        >
                          {fields.length > 1 ? (
                            <Space size={0}>
                              <Button
                                type="text"
                                icon={<ArrowUpOutlined />}
                                disabled={index === 0}
                                aria-label="Move line up"
                                onClick={() => move(index, index - 1)}
                              />
                              <Button
                                type="text"
                                icon={<ArrowDownOutlined />}
                                disabled={index === fields.length - 1}
                                aria-label="Move line down"
                                onClick={() => move(index, index + 1)}
                              />
                              <Button
                                type="text"
                                danger
                                icon={<DeleteOutlined />}
                                aria-label="Remove line"
                                onClick={() => remove(field.name)}
                              />
                            </Space>
                          ) : null}
                        </Col>
                      </Row>
                    </div>
                  ))}
                  <Button
                    type="dashed"
                    icon={<PlusOutlined />}
                    onClick={() =>
                      add({ ...EMPTY_ENQUIRY_LINE, uom: defaultUom })
                    }
                    block
                  >
                    Add Line Item
                  </Button>
                </>
              )}
            </Form.List>
          </Card>

          <Card title="Notes" style={{ borderRadius: 12, marginBottom: 16 }}>
            <Form.Item name="notes" label="Internal Notes">
              <TextArea rows={3} placeholder="Notes for the RFQ" />
            </Form.Item>
          </Card>

          <Space>
            <Button
              type="primary"
              htmlType="submit"
              loading={creating || updating}
              style={{ background: BRAND, borderColor: BRAND }}
            >
              {isEdit ? "Save Changes" : "Create Enquiry"}
            </Button>
            <Button onClick={() => navigate(-1)}>Cancel</Button>
          </Space>
        </Form>
      </PageShell>
    </AppLayout>
  );
}
