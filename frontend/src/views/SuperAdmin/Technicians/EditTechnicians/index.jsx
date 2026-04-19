import React, { useEffect } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Row,
  Col,
  Typography,
  Divider,
  Space,
  Spin,
  Flex,
} from "antd";
import { SaveOutlined } from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetTechnicianQuery,
  useUpdateTechnicianMutation,
} from "@redux/api/technicianApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Title } = Typography;

export default function EditTechnician() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const PRIMARY_COLOR = "#701a40";

  const { data: technician, isFetching } = useGetTechnicianQuery(id);
  const [updateTechnician, { isLoading: isUpdating }] =
    useUpdateTechnicianMutation();

  useEffect(() => {
    if (technician) {
      form.setFieldsValue({
        fullName: technician.fullName,
        city: technician.city,
        phone: technician.phone,
        email: technician.email,
        panNumber: technician.panNumber,
        address: technician.address,
      });
    }
  }, [technician, form]);

  const onFinish = async (values) => {
    // Clean values: if password is empty, don't send it
    const payload = { ...values };
    if (!payload.password) delete payload.password;

    try {
      await updateTechnician({ id, ...payload }).unwrap();
      notify("success", { message: "Technician Updated Successfully" });
      navigate("/super-admin/technicians");
    } catch (err) {
      notify("error", {
        message: "Update Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  if (isFetching)
    return (
      <AppLayout>
        <Flex align="center" justify="center" style={{ minHeight: "60vh" }}>
          <Spin size="large" tip="Loading technician profile..." />
        </Flex>
      </AppLayout>
    );

  return (
    <AppLayout>
      <PageShell
        title="Edit Technician"
        subtitle="Update profile details and account access"
        backPath="/super-admin/technicians"
      >
        <Card style={{ maxWidth: 850, margin: "0 auto", borderRadius: 16 }}>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            size="large"
            requiredMark={false}
          >
            <Title level={5}>Personal Profile</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="fullName" label="Full Name">
                  <Input />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="city" label="City">
                  <Input />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="phone" label="Phone">
                  <Input addonBefore="+91" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="email" label="Email Address">
                  <Input />
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Title level={5}>Access & Security</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="panNumber" label="PAN Number">
                  <Input style={{ textTransform: "uppercase" }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="password" label="Reset Password">
                  <Input.Password placeholder="Leave blank to keep current" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="address" label="Full Address">
                  <Input.TextArea rows={2} />
                </Form.Item>
              </Col>
            </Row>

            <Space
              style={{
                width: "100%",
                justifyContent: "flex-end",
                marginTop: 20,
              }}
            >
              <Button onClick={() => navigate("/super-admin/technicians")}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isUpdating}
                icon={<SaveOutlined />}
                style={{ background: PRIMARY_COLOR }}
              >
                Update Profile
              </Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
