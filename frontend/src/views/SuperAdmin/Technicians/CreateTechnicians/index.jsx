import React from "react";
import { Form, Input, Button, Card, Row, Col, Typography, Divider, Space } from "antd";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useCreateTechnicianMutation } from "@redux/api/technicianApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Title } = Typography;

export default function CreateTechnician() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [createTechnician, { isLoading }] = useCreateTechnicianMutation();

  const onFinish = async (values) => {
    try {
      await createTechnician(values).unwrap();
      notify("success", { message: "Technician Created Successfully" });
      navigate("/super-admin/technicians");
    } catch (err) {
      notify("error", {
        message: "Creation Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Add Technician"
        subtitle="Register a new technician to the platform"
        backPath="/super-admin/technicians"
      >
        <Card style={{ maxWidth: 850, margin: "0 auto", borderRadius: 16 }}>
          <Form form={form} layout="vertical" onFinish={onFinish} size="large">
            <Title level={5}>Personal Profile</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}>
                  <Input placeholder="John Doe" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="city" label="City" rules={[{ required: true }]}>
                  <Input placeholder="Pune" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="phone" label="Phone Number" rules={[{ required: true }]}>
                  <Input addonBefore="+91" maxLength={10} placeholder="9876543210" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="email" label="Email Address" rules={[{ required: true, type: "email" }]}>
                  <Input placeholder="john@example.com" />
                </Form.Item>
              </Col>
            </Row>

            <Divider />
            <Title level={5}>Professional & Security</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="panNumber" label="PAN Number">
                  <Input placeholder="ABCDE1234F" style={{ textTransform: "uppercase" }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="password" label="Portal Password" rules={[{ required: true, min: 8 }]}>
                  <Input.Password placeholder="Min 8 characters" />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="address" label="Full Address">
                  <Input.TextArea rows={2} placeholder="Building, Street, Area..." />
                </Form.Item>
              </Col>
            </Row>

            <Space style={{ width: "100%", justifyContent: "flex-end", marginTop: 24 }}>
              <Button onClick={() => navigate("/super-admin/technicians")}>Cancel</Button>
              <Button type="primary" htmlType="submit" loading={isLoading} style={{ background: "#701a40" }}>
                Save Technician
              </Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}