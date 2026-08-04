// src/views/SuperAdmin/Vendors/Edit.jsx
import React, { useEffect } from "react";
import { Alert, Button, Card, Form, Skeleton, Space, Tag, Typography } from "antd";
import { SaveOutlined } from "@ant-design/icons";
import { useNavigate, useParams } from "react-router-dom";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetVendorByIdQuery,
  useUpdateVendorMutation,
} from "@redux/api/purchaseOrderApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import VendorFormFields, { vendorPayloadFromValues } from "./VendorFormFields";

const { Text } = Typography;
const BRAND = "#0f766e";

export default function VendorEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  const { data: response, isLoading, isError, error } = useGetVendorByIdQuery(id, {
    skip: !id,
  });
  const vendor = response?.data;
  const [updateVendor, { isLoading: isSaving }] = useUpdateVendorMutation();

  useEffect(() => {
    if (!vendor) return;
    form.setFieldsValue({
      name: vendor.name,
      contactName: vendor.contactName,
      phone: vendor.phone,
      email: vendor.email,
      gstNumber: vendor.gstNumber,
      address: vendor.address,
      city: vendor.city,
      state: vendor.state,
      pincode: vendor.pincode,
      isActive: vendor.isActive !== false,
    });
  }, [vendor, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      await updateVendor({ id, ...vendorPayloadFromValues(values) }).unwrap();
      notify("success", {
        message: "Vendor updated",
        description: values.name?.trim()
          ? `${values.name.trim()} saved successfully`
          : undefined,
      });
      navigate("/super-admin/vendors");
    } catch (err) {
      if (err?.errorFields) return;
      notify("error", {
        message: "Failed to update vendor",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Edit Vendor"
        subtitle={
          vendor ? (
            <Space size={8} wrap>
              <Text type="secondary">{vendor.name}</Text>
              {vendor.code ? (
                <Tag color="cyan">{vendor.code}</Tag>
              ) : null}
            </Space>
          ) : (
            "Update supplier details"
          )
        }
        roleTag="Procurement"
        backPath="/super-admin/vendors"
        extra={
          <Space wrap>
            <Button onClick={() => navigate("/super-admin/vendors")}>Cancel</Button>
            <Button
              type="primary"
              icon={<SaveOutlined />}
              loading={isSaving}
              disabled={isLoading || isError || !vendor}
              style={{ background: BRAND, borderColor: BRAND }}
              onClick={handleSubmit}
            >
              Save Changes
            </Button>
          </Space>
        }
      >
        {isError ? (
          <Alert
            type="error"
            showIcon
            message="Vendor not found"
            description={Helpers.errorHandler(error)}
            action={
              <Button onClick={() => navigate("/super-admin/vendors")}>
                Back to list
              </Button>
            }
          />
        ) : (
          <Card style={{ borderRadius: 12, maxWidth: 880 }}>
            {isLoading || !vendor ? (
              <Skeleton active paragraph={{ rows: 8 }} />
            ) : (
              <Form form={form} layout="vertical" requiredMark="optional">
                <VendorFormFields showActiveToggle />
              </Form>
            )}
          </Card>
        )}
      </PageShell>
    </AppLayout>
  );
}
