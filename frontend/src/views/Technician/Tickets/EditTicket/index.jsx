import React, { useEffect } from "react";
import {
  Form,
  Input,
  Select,
  Button,
  Card,
  Row,
  Col,
  Typography,
  Space,
  Spin,
  Result,
  Flex,
  Tag,
  Divider,
} from "antd";
import { useNavigate, useParams } from "react-router-dom";
import {
  EditOutlined,
  ArrowLeftOutlined,
  SaveOutlined,
  LockOutlined,
  SafetyCertificateOutlined,
} from "@ant-design/icons";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import {
  useGetTicketQuery,
  useUpdateTicketMutation,
} from "@redux/api/ticketApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Title, Text } = Typography;
const { TextArea } = Input;

const BRAND = "#701a40";
const BG_SOFT = "#fcfcfc";

export default function ManagerEditTicket() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();

  // Manager-specific base path
  const BASE_PATH = "/manager/all-calls";

  const { data: res, isLoading, isError } = useGetTicketQuery(id);
  const [updateTicket, { isLoading: isSaving }] = useUpdateTicketMutation();

  const ticket = res?.data;

  useEffect(() => {
    if (ticket) {
      form.setFieldsValue({
        priority: ticket.priority,
        issueBrief: ticket.issueBrief,
        description: ticket.description,
      });
    }
  }, [ticket, form]);

  // Loading State
  if (isLoading) {
    return (
      <AppLayout>
        <PageShell title="Edit Ticket" backPath={BASE_PATH}>
          <Flex justify="center" align="center" style={{ minHeight: "60vh" }}>
            <Spin size="large" tip="Loading ticket details..." />
          </Flex>
        </PageShell>
      </AppLayout>
    );
  }

  // Error/Not Found State
  if (isError || !ticket) {
    return (
      <AppLayout>
        <PageShell title="Edit Ticket" backPath={BASE_PATH}>
          <Result
            status="404"
            title="Ticket Not Found"
            subTitle="The ticket you are looking for might have been moved or you don't have access."
            extra={
              <Button type="primary" onClick={() => navigate(BASE_PATH)}>
                Return to My Tickets
              </Button>
            }
          />
        </PageShell>
      </AppLayout>
    );
  }

  // Guard Logic (Closed or Vendor Assigned)
  const isLocked = ticket.status === "CLOSED" || ticket.vendorId;
  if (isLocked) {
    return (
      <AppLayout>
        <PageShell title={`Ticket ${ticket.ticketNo}`} backPath={BASE_PATH}>
          <Card
            style={{
              maxWidth: 600,
              margin: "40px auto",
              borderRadius: 20,
              textAlign: "center",
              boxShadow: "0 4px 20px rgba(0,0,0,0.05)",
            }}
          >
            <Flex vertical align="center" gap={16}>
              <div
                style={{
                  background:
                    ticket.status === "CLOSED" ? "#fff2f0" : "#fffbe6",
                  padding: 20,
                  borderRadius: "50%",
                }}
              >
                {ticket.status === "CLOSED" ? (
                  <LockOutlined style={{ fontSize: 40, color: "#ff4d4f" }} />
                ) : (
                  <SafetyCertificateOutlined
                    style={{ fontSize: 40, color: "#faad14" }}
                  />
                )}
              </div>
              <Title level={4} style={{ margin: 0 }}>
                {ticket.status === "CLOSED"
                  ? "Ticket Closed"
                  : "Update Restricted"}
              </Title>
              <Text type="secondary" style={{ fontSize: 15 }}>
                {ticket.status === "CLOSED"
                  ? "This ticket is closed. Please raise a new ticket if the issue persists."
                  : "Changes are disabled because our team has already assigned a vendor to this request."}
              </Text>
              <Button
                block
                size="large"
                icon={<ArrowLeftOutlined />}
                onClick={() => navigate(BASE_PATH)}
                style={{ marginTop: 8, borderRadius: 8 }}
              >
                Back to My Tickets
              </Button>
            </Flex>
          </Card>
        </PageShell>
      </AppLayout>
    );
  }

  const onFinish = async (values) => {
    try {
      await updateTicket({ id, ...values }).unwrap();
      notify("success", {
        message: "Ticket Updated",
        description: "Your changes have been successfully saved.",
      });
      navigate(`${BASE_PATH}`);
    } catch (err) {
      notify("error", {
        message: "Update Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title={`Edit Ticket #${ticket.ticketNo}`}
        subtitle="Update the urgency or description of your request"
        backPath={BASE_PATH}
      >
        <div style={{ maxWidth: 850, margin: "0 auto", paddingBottom: 40 }}>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            size="large"
            requiredMark="optional"
          >
            <Card
              bordered={false}
              style={{
                borderRadius: 20,
                boxShadow: "0 4px 20px rgba(0,0,0,0.05)",
              }}
            >
              <div style={{ padding: "8px 12px" }}>
                <Space style={{ marginBottom: 20 }}>
                  <div
                    style={{
                      background: BRAND,
                      padding: "8px",
                      borderRadius: 8,
                      display: "flex",
                    }}
                  >
                    <EditOutlined style={{ color: "#fff" }} />
                  </div>
                  <Title level={4} style={{ margin: 0 }}>
                    Request Details
                  </Title>
                </Space>

                <Row gutter={[24, 0]}>
                  <Col xs={24} md={12}>
                    <Form.Item
                      name="priority"
                      label={<Text strong>Update Urgency</Text>}
                    >
                      <Select
                        style={{ borderRadius: 8 }}
                        options={[
                          {
                            label: <Tag color="success">Low Priority</Tag>,
                            value: "LOW",
                          },
                          {
                            label: <Tag color="warning">Medium Priority</Tag>,
                            value: "MEDIUM",
                          },
                          {
                            label: <Tag color="error">High Priority</Tag>,
                            value: "HIGH",
                          },
                        ]}
                      />
                    </Form.Item>
                  </Col>

                  <Col span={24}>
                    <Form.Item
                      name="issueBrief"
                      label={<Text strong>Summary of Issue</Text>}
                      rules={[
                        { required: true, message: "Please provide a summary" },
                      ]}
                    >
                      <Input
                        placeholder="What is the problem?"
                        style={{ borderRadius: 8 }}
                      />
                    </Form.Item>
                  </Col>

                  <Col span={24}>
                    <Form.Item
                      name="description"
                      label={<Text strong>Detailed Description</Text>}
                      rules={[
                        {
                          required: true,
                          min: 10,
                          message: "Please provide more detail",
                        },
                      ]}
                    >
                      <TextArea
                        rows={5}
                        showCount
                        maxLength={2000}
                        style={{ borderRadius: 12, background: BG_SOFT }}
                        placeholder="Provide any additional details for the technician..."
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </div>

              <Divider style={{ margin: "24px 0" }} />

              <div
                style={{
                  padding: "12px",
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 12,
                }}
              >
                <Button
                  size="large"
                  type="text"
                  onClick={() => navigate(BASE_PATH)}
                  style={{ fontWeight: 500 }}
                >
                  Cancel
                </Button>
                <Button
                  type="primary"
                  htmlType="submit"
                  size="large"
                  loading={isSaving}
                  icon={<SaveOutlined />}
                  style={{
                    background: BRAND,
                    borderColor: BRAND,
                    minWidth: 160,
                    borderRadius: 8,
                  }}
                >
                  Save Changes
                </Button>
              </div>
            </Card>
          </Form>
        </div>
      </PageShell>
    </AppLayout>
  );
}
