import React, { useEffect } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Space,
  Spin,
  Row,
  Col,
  Typography,
  InputNumber,
  Switch,
} from "antd";
import { useParams, useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useGetServiceQuery,
} from "@redux/api/serviceApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Title } = Typography;

export default function CreateEditService() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const notify = useNotifier();
  const isEditMode = !!id;

  const { data: serviceData, isLoading: isFetching } = useGetServiceQuery(id, {
    skip: !isEditMode,
  });
  const [createService, { isLoading: isCreating }] = useCreateServiceMutation();
  const [updateService, { isLoading: isUpdating }] = useUpdateServiceMutation();

  // Sync Form with Backend Data
  useEffect(() => {
    if (isEditMode && serviceData) {
      form.setFieldsValue({
        name: serviceData.name,
        sortOrder: serviceData.sortOrder,
        isActive: serviceData.isActive,
      });
    }
  }, [serviceData, isEditMode, form]);

  const onFinish = async (values) => {
    try {
      if (isEditMode) {
        await updateService({ id, ...values }).unwrap();
        notify("success", {
          message: "Service Updated Successfully",
          description: "Changes saved and reflected in catalog",
        });
      } else {
        await createService(values).unwrap();
        notify("success", {
          message: "Service Created Successfully",
          description: "Service created and added to catalog",
        });
      }
      navigate("/super-admin/product-categories");
    } catch (err) {
      if (err.data?.errors) {
        const { field, message: msg } = err.data.errors;
        form.setFields([{ name: field, errors: [msg] }]);
      } else {
        notify("error", {
          message: "Operation Failed",
          description: Helpers.errorHandler(err),
        });
      }
    }
  };

  if (isFetching) {
    return (
      <div style={{ padding: "100px 0", textAlign: "center" }}>
        <Spin size="large" tip="Loading service details..." />
      </div>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title={isEditMode ? "Edit Service" : "New Service"}
        subtitle="Manage service properties and visibility"
        backPath="/super-admin/product-categories"
      >
        <Card
          bordered={false}
          style={{
            maxWidth: 700,
            margin: "0 auto",
            borderRadius: 12,
            boxShadow: "0 4px 12px rgba(0,0,0,0.05)",
          }}
        >
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            size="large"
            requiredMark={false}
            initialValues={{ sortOrder: 0, isActive: true }}
          >
            <Title level={5} style={{ marginBottom: 24 }}>
              General Details
            </Title>

            <Form.Item
              name="name"
              label="Service Name"
              rules={[
                { required: true, message: "Name is required" },
                { min: 2, message: "At least 2 characters" },
                { max: 100, message: "Maximum 100 characters" },
              ]}
            >
              <Input placeholder="e.g., HVAC Maintenance" />
            </Form.Item>

            <Row gutter={24}>
              <Col span={12}>
                <Form.Item
                  name="sortOrder"
                  label="Display Priority"
                  tooltip="Higher numbers appear later in the list"
                >
                  <InputNumber
                    min={0}
                    style={{ width: "100%" }}
                    placeholder="0"
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="isActive"
                  label="Visible in Catalog"
                  valuePropName="checked"
                >
                  <Switch
                    checkedChildren="Active"
                    unCheckedChildren="Inactive"
                  />
                </Form.Item>
              </Col>
            </Row>

            <div
              style={{
                marginTop: 32,
                borderTop: "1px solid #f0f0f0",
                paddingTop: 24,
              }}
            >
              <Space size="middle">
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={isCreating || isUpdating}
                  style={{ minWidth: 140, height: 45, borderRadius: 8 }}
                >
                  {isEditMode ? "Save Changes" : "Create Service"}
                </Button>
                <Button
                  size="large"
                  onClick={() => navigate("/super-admin/product-categories")}
                  style={{ height: 45, borderRadius: 8 }}
                >
                  Cancel
                </Button>
              </Space>
            </div>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
