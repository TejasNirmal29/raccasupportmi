import React from "react";
import {
  Modal,
  Form,
  Select,
  Typography,
  Space,
  Divider,
  Tag,
  Avatar,
  Flex,
} from "antd";
import {
  UserAddOutlined,
  EnvironmentOutlined,
  InfoCircleOutlined,
} from "@ant-design/icons";
import { useAssignTechnicianMutation } from "@redux/api/ticketApi";
import { useGetTechnicianOptionsQuery } from "@redux/api/technicianApi";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text } = Typography;
const BRAND = "#701a40";

export default function AssignTechnicianModal({ ticket, onClose }) {
  const notify = useNotifier();
  const [form] = Form.useForm();

  const { data: techRes, isLoading: loadingTechs } =
    useGetTechnicianOptionsQuery();
  const [assignTech, { isLoading }] = useAssignTechnicianMutation();

  const onFinish = async (values) => {
    try {
      await assignTech({ id: ticket.id, ...values }).unwrap();
      notify("success", { message: "Technician assigned successfully" });
      onClose();
    } catch (err) {
      notify("error", {
        message: "Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Modal
      open
      title={
        <Flex align="center" gap={12}>
          <Avatar
            icon={<UserAddOutlined />}
            style={{ backgroundColor: "#fdf2f2", color: BRAND }}
          />
          <div>
            <div style={{ fontWeight: 600 }}>Assign Technician</div>
            <div style={{ fontSize: 12, color: "#8c8c8c" }}>
              {ticket.ticketNo}
            </div>
          </div>
        </Flex>
      }
      onOk={() => form.submit()}
      okText="Confirm Assignment"
      confirmLoading={isLoading}
      onCancel={onClose}
      width={450}
      centered
    >
      <Divider style={{ margin: "12px 0" }} />

      <Form form={form} layout="vertical" onFinish={onFinish}>
        <Form.Item
          name="technicianId"
          label="Select Technician"
          rules={[{ required: true, message: "Required" }]}
          initialValue={ticket.technician?.id}
        >
          <Select
            showSearch
            size="large"
            placeholder="Search by name..."
            loading={loadingTechs}
            options={techRes?.data?.map((t) => ({
              value: t.id,
              label: t.fullName,
              content: (
                <Flex justify="space-between">
                  <Text strong>{t.fullName}</Text>
                  <Tag icon={<EnvironmentOutlined />}>{t.city || "Field"}</Tag>
                </Flex>
              ),
            }))}
            optionRender={(opt) => opt.data.content}
          />
        </Form.Item>
      </Form>

      <Flex
        gap={8}
        style={{ background: "#f0f5ff", padding: 12, borderRadius: 8 }}
      >
        <InfoCircleOutlined style={{ color: "#1890ff" }} />
        <Text type="secondary" style={{ fontSize: 11 }}>
          The technician will receive an app notification and the ticket status
          will be updated to "In Progress".
        </Text>
      </Flex>
    </Modal>
  );
}
