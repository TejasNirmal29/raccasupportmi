import React from "react";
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
  DatePicker,
} from "antd";
import { useNavigate } from "react-router-dom";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useCreateTechnicianMutation } from "@redux/api/technicianApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import dayjs from "dayjs";

const { Title } = Typography;

export default function CreateTechnician() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [createTechnician, { isLoading }] = useCreateTechnicianMutation();

  const onFinish = async (values) => {
    try {
      // Data transformation to align with Zod DTO logic
      const payload = {
        ...values,
        fullName: values.fullName?.trim(),
        city: values.city?.trim(),
        phone: values.phone?.trim(),
        email: values.email?.trim().toLowerCase(),
        // panField uses .toUpperCase() and .transform for nullables
        panNumber: values.panNumber?.trim().toUpperCase() || undefined,
        address: values.address?.trim() || undefined,
        // joinDate uses z.coerce.date()
        joinDate: values.joinDate ? dayjs(values.joinDate) : undefined,
        // dob uses z.coerce.date()
        dob: values.dob ? dayjs(values.dob) : undefined,
      };

      await createTechnician(payload).unwrap();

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
        <Card>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            size="large"
            initialValues={{
              joinDate: dayjs(),
            }}
          >
            <Title level={5}>Personal Profile</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="fullName"
                  label="Full Name"
                  rules={[
                    { required: true, message: "Please enter full name" },
                    { min: 2, message: "Name must be at least 2 characters" },
                  ]}
                >
                  <Input placeholder="John Doe" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="city"
                  label="City"
                  rules={[{ required: true, message: "City is required" }]}
                >
                  <Input placeholder="Pune" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="phone"
                  label="Phone Number"
                  rules={[
                    { required: true, message: "Mobile number is required" },
                    {
                      pattern: /^[6-9]\d{9}$/,
                      message: "Invalid Indian mobile number",
                    },
                  ]}
                >
                  <Input
                    addonBefore="+91"
                    maxLength={10}
                    placeholder="9876543210"
                  />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="email"
                  label="Email Address"
                  rules={[
                    { required: true, message: "Email is required" },
                    { type: "email", message: "Invalid email format" },
                  ]}
                >
                  <Input placeholder="john@example.com" />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item name="joinDate" label="Joining Date">
                  <DatePicker style={{ width: "100%" }} format="DD-MM-YYYY" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="dob" label="Date of Birth">
                  <DatePicker style={{ width: "100%" }} format="DD-MM-YYYY" />
                </Form.Item>
              </Col>
            </Row>

            <Divider />

            <Title level={5}>Professional & Security</Title>
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item
                  name="panNumber"
                  label="PAN Number"
                  rules={[
                    {
                      pattern: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i,
                      message: "Invalid PAN format (e.g. ABCDE1234F)",
                    },
                  ]}
                >
                  <Input
                    placeholder="ABCDE1234F"
                    style={{ textTransform: "uppercase" }}
                    maxLength={10}
                  />
                </Form.Item>
              </Col>

              <Col span={12}>
                <Form.Item
                  name="password"
                  label="Portal Password"
                  rules={[
                    { required: true, message: "Password is required" },
                    {
                      min: 8,
                      message: "Password must be at least 8 characters",
                    },
                    { max: 72, message: "Password too long" },
                  ]}
                >
                  <Input.Password placeholder="Min 8 characters" />
                </Form.Item>
              </Col>

              <Col span={24}>
                <Form.Item name="address" label="Full Address">
                  <Input.TextArea
                    rows={3}
                    placeholder="Full residential address..."
                  />
                </Form.Item>
              </Col>
            </Row>

            <Space
              style={{
                width: "100%",
                justifyContent: "flex-end",
                marginTop: 24,
              }}
            >
              <Button onClick={() => navigate("/super-admin/technicians")}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                style={{ background: "#701a40", border: "none", minWidth: 120 }}
              >
                Save Technician
              </Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
