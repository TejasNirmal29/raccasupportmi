import React, { useEffect } from "react";
import { Form, Input, Select, Button, Card, Row, Col, Typography } from "antd";
import { useNavigate, useParams } from "react-router-dom";
import { SaveOutlined, ArrowLeftOutlined } from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetTicketQuery,
  useUpdateTicketMutation,
} from "@redux/api/ticketApi";
import { useNotifier } from "@components/NotificationProvider";

const { Text } = Typography;

export default function EditTicketDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  const { data: res, isLoading } = useGetTicketQuery(id);
  const [updateTicket, { isLoading: isSaving }] = useUpdateTicketMutation();

  useEffect(() => {
    if (res?.data) form.setFieldsValue(res.data);
  }, [res, form]);

  const onFinish = async (values) => {
    try {
      await updateTicket({ id, body: values }).unwrap();
      notify("success", { message: "Ticket details updated successfully" });
      navigate("/super-admin/all-calls");
    } catch (err) {
      notify("error", { message: err?.data?.message || "Update failed" });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Edit Ticket Details"
        backPath="/super-admin/all-calls"
        loading={isLoading}
      >
        <Card>
          <Form form={form} layout="vertical" onFinish={onFinish} size="large">
            <Row gutter={16}>
              <Col span={12}>
                <Form.Item name="priority" label={<Text strong>Priority</Text>}>
                  <Select
                    options={[
                      { value: "LOW", label: "Low" },
                      { value: "NORMAL", label: "Normal" },
                      { value: "HIGH", label: "High" },
                      { value: "URGENT", label: "Urgent" },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="secondaryPhone"
                  label={<Text strong>Secondary Phone</Text>}
                >
                  <Input placeholder="10-digit mobile" maxLength={10} />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="issueBrief"
                  label={<Text strong>Issue Brief</Text>}
                  rules={[{ required: true, min: 5 }]}
                >
                  <Input />
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item
                  name="serviceLocation"
                  label={<Text strong>Service Location</Text>}
                >
                  <Input.TextArea rows={2} />
                </Form.Item>
              </Col>
            </Row>
            <div style={{ textAlign: "right", marginTop: 20 }}>
              <Button
                onClick={() => navigate("/super-admin/all-calls")}
                style={{ marginRight: 8 }}
                icon={<ArrowLeftOutlined />}
              >
                Back
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={isSaving}
                icon={<SaveOutlined />}
                style={{ background: "#701a40", borderColor: "#701a40" }}
              >
                Update Details
              </Button>
            </div>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
