// src/components/AssignTechnicianModal.jsx  (Admin only)
import React from "react";
import {
  Modal,
  Form,
  Select,
  Typography,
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
      // Backend: PATCH /tickets/:id/assign  { technicianId }
      await assignTech({
        id: ticket.id,
        technicianId: values.technicianId,
      }).unwrap();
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
      centered
      width={450}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Confirm Assignment"
      confirmLoading={isLoading}
      okButtonProps={{
        style: {
          background: BRAND,
          borderColor: BRAND,
          height: 38,
          borderRadius: 8,
          fontWeight: 600,
        },
      }}
      cancelButtonProps={{ style: { height: 38, borderRadius: 8 } }}
      title={
        <Flex align="center" gap={12}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 10,
              background: "#fdf2f2",
              border: `1.5px solid ${BRAND}33`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <UserAddOutlined style={{ color: BRAND, fontSize: 18 }} />
          </div>
          <Flex vertical gap={1}>
            <Text strong style={{ fontSize: 15 }}>
              Assign Technician
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {ticket?.ticketNo}
            </Text>
          </Flex>
        </Flex>
      }
    >
      <Divider style={{ margin: "12px 0 20px" }} />

      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        requiredMark={false}
      >
        <Form.Item
          name="technicianId"
          label={
            <Text strong style={{ fontSize: 13 }}>
              Select Technician
            </Text>
          }
          rules={[{ required: true, message: "Please select a technician" }]}
          initialValue={ticket?.technician?.id}
        >
          <Select
            showSearch
            size="large"
            placeholder="Search by name..."
            loading={loadingTechs}
            filterOption={(input, opt) =>
              (opt?.label ?? "").toLowerCase().includes(input.toLowerCase())
            }
            options={(techRes?.data ?? []).map((t) => ({
              value: t.id,
              label: t.fullName,
            }))}
            optionRender={(opt) => (
              <Flex justify="space-between" align="center">
                <Text strong>{opt.label}</Text>
                {opt.data.city && (
                  <Tag icon={<EnvironmentOutlined />} color="blue">
                    {opt.data.city}
                  </Tag>
                )}
              </Flex>
            )}
          />
        </Form.Item>
      </Form>

      <Flex
        gap={8}
        style={{ background: "#f0f5ff", padding: 12, borderRadius: 8 }}
      >
        <InfoCircleOutlined style={{ color: "#1890ff", marginTop: 2 }} />
        <Text type="secondary" style={{ fontSize: 12 }}>
          The technician will receive an app notification. The ticket will be
          linked to them immediately.
        </Text>
      </Flex>
    </Modal>
  );
}
