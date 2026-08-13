// src/views/SuperAdmin/Vendors/Create.jsx
import React from "react";
import { Button, Card, Form, Space } from "antd";
import { SaveOutlined } from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useCreateVendorMutation } from "@redux/api/purchaseOrderApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import VendorFormFields, { vendorPayloadFromValues } from "./VendorFormFields";

const BRAND = "#0f766e";

function buildReturnUrl(returnTo, vendorId) {
  if (!returnTo) return `/super-admin/vendors`;
  try {
    const url = new URL(returnTo, window.location.origin);
    if (vendorId) url.searchParams.set("vendorId", vendorId);
    return `${url.pathname}${url.search}`;
  } catch {
    const sep = returnTo.includes("?") ? "&" : "?";
    return vendorId ? `${returnTo}${sep}vendorId=${vendorId}` : returnTo;
  }
}

export default function VendorCreate() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [searchParams] = useSearchParams();
  const returnTo = searchParams.get("returnTo");
  const [form] = Form.useForm();
  const [createVendor, { isLoading }] = useCreateVendorMutation();

  const handleCancel = () => {
    navigate(returnTo ? buildReturnUrl(returnTo) : "/super-admin/vendors");
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      const created = await createVendor(vendorPayloadFromValues(values)).unwrap();
      const vendorId = created?.data?.id;
      const vendorCode = created?.data?.code;
      notify("success", {
        message: "Vendor created",
        description: created?.data?.name
          ? `${created.data.name}${vendorCode ? ` (${vendorCode})` : ""} is ready for purchase orders`
          : undefined,
      });
      navigate(buildReturnUrl(returnTo || "/super-admin/vendors", vendorId));
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Failed to create vendor",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="New Vendor"
        subtitle="Add a supplier for purchase orders"
        roleTag="Procurement"
        backPath={returnTo ? buildReturnUrl(returnTo) : "/super-admin/vendors"}
        extra={
          <Space wrap>
            <Button onClick={handleCancel}>Cancel</Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={isLoading}
              style={{ background: BRAND, borderColor: BRAND }}
              onClick={handleSubmit}
            >
              Create Vendor
            </Button>
          </Space>
        }
      >
        <Card style={{ borderRadius: 12, maxWidth: 880 }}>
          <Form
            form={form}
            layout="vertical"
            requiredMark="optional"
            initialValues={{ services: [""], brands: [""] }}
          >
            <VendorFormFields />
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
