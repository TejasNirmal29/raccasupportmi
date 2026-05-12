// src/components/AssignTechnicianModal/index.jsx
// Modal for assigning multiple technicians to a ticket
import React, { useMemo, useState } from "react";
import {
  Avatar,
  Button,
  Divider,
  Empty,
  Flex,
  Form,
  Modal,
  Select,
  Table,
  Typography,
} from "antd";
import { UserAddOutlined, DeleteOutlined } from "@ant-design/icons";
import { useAssignTechnicianMutation } from "@redux/api/ticketApi";
import { useGetTechnicianOptionsQuery } from "@redux/api/technicianApi";
import { useNotifier } from "@components/NotificationProvider";

const { Text } = Typography;
const BRAND = "#701a40";

export default function AssignTechnicianModal({ ticket, onClose }) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [selectedTechIds, setSelectedTechIds] = useState([]);

  const { data: techniciansRes } = useGetTechnicianOptionsQuery();
  const technicians = Array.isArray(techniciansRes)
    ? techniciansRes
    : Array.isArray(techniciansRes?.data)
      ? techniciansRes.data
      : Array.isArray(techniciansRes?.data?.data)
        ? techniciansRes.data.data
        : [];
  const currentAssignments = ticket.ticketAssignments ?? [];

  const availableTechs = useMemo(() => {
    const assignedIds = new Set(currentAssignments.map((a) => a.technicianId));
    return technicians.filter((tech) => !assignedIds.has(tech.id));
  }, [technicians, currentAssignments]);

  const [assignTechnician, { isLoading }] = useAssignTechnicianMutation();

  const columns = [
    {
      title: "Technician",
      dataIndex: ["technician", "fullName"],
      key: "fullName",
      render: (_, record) => (
        <Flex align="center" gap={8}>
          <Avatar
            size={28}
            style={{ background: BRAND, fontSize: 12, fontWeight: 700 }}
          >
            {record.technician?.fullName?.[0]?.toUpperCase()}
          </Avatar>
          <div>
            <Text strong style={{ display: "block" }}>
              {record.technician?.fullName}
            </Text>
            <Text
              type="secondary"
              style={{ fontSize: 11, fontFamily: "monospace" }}
            >
              #{record.technician?.techId}
            </Text>
          </div>
        </Flex>
      ),
    },
    {
      title: "Email",
      dataIndex: ["technician", "email"],
      key: "email",
      render: (email) => <Text style={{ fontSize: 12 }}>{email}</Text>,
    },
    {
      title: "Assigned Date",
      dataIndex: "assignedAt",
      key: "assignedAt",
      render: (date) => (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {new Date(date).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </Text>
      ),
    },
    {
      title: "Action",
      key: "action",
      width: 60,
      align: "center",
      render: (_, record) => (
        <Button
          type="text"
          danger
          icon={<DeleteOutlined />}
          size="small"
          onClick={() => handleRemoveTechnician(record.id)}
          loading={isLoading}
        />
      ),
    },
  ];

  const handleRemoveTechnician = async (assignmentId) => {
    // Get remaining technician IDs after removing this one
    const remainingIds = currentAssignments
      .filter((a) => a.id !== assignmentId)
      .map((a) => a.technicianId);

    try {
      // Send remaining technicians (or empty array if last one)
      await assignTechnician({
        id: ticket.id,
        technicianIds: remainingIds.length > 0 ? remainingIds : [],
      }).unwrap();

      notify("success", { message: "Technician removed successfully" });
      onClose();
    } catch (err) {
      notify("error", {
        message: "Failed to remove technician",
        description: err?.data?.message || err?.message,
      });
    }
  };

  const handleAddTechnician = async () => {
    if (selectedTechIds.length === 0) {
      notify("warning", { message: "Please select at least one technician" });
      return;
    }

    try {
      // Send all selected IDs at once
      await assignTechnician({
        id: ticket.id,
        technicianIds: selectedTechIds,
      }).unwrap();

      notify("success", { message: "Technicians assigned successfully" });
      setSelectedTechIds([]);
      form.resetFields();
      // Wait for RTK Query to refetch ticket data before closing
      setTimeout(() => onClose(), 1200);
    } catch (err) {
      notify("error", {
        message: "Failed to assign technician(s)",
        description: err?.data?.message || err?.message,
      });
    }
  };

  return (
    <Modal
      title={
        <Flex align="center" gap={8}>
          <UserAddOutlined style={{ fontSize: 18, color: BRAND }} />
          <span>Assign Technician</span>
        </Flex>
      }
      open={true}
      onCancel={onClose}
      footer={null}
      width={700}
    >
      <div style={{ paddingTop: 12 }}>
        <div style={{ marginBottom: 24 }}>
          <Form form={form} layout="vertical">
            <Form.Item label="Add Technician">
              <Select
                size="large"
                showSearch
                allowClear
                mode="multiple"
                placeholder="Select one or more technicians"
                value={selectedTechIds}
                onChange={setSelectedTechIds}
                options={availableTechs.map((technician) => ({
                  value: technician.id,
                  label: (
                    <Flex align="center" gap={8}>
                      <Avatar
                        size={20}
                        style={{
                          background: BRAND,
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {technician.fullName?.[0]?.toUpperCase()}
                      </Avatar>
                      <span>{technician.fullName}</span>
                      <Text
                        type="secondary"
                        style={{ fontSize: 11, fontFamily: "monospace" }}
                      >
                        #{technician.techId}
                      </Text>
                    </Flex>
                  ),
                }))}
              />
            </Form.Item>
            <Button
              type="primary"
              icon={<UserAddOutlined />}
              onClick={handleAddTechnician}
              loading={isLoading}
              block
              style={{ borderRadius: 6 }}
            >
              Assign
            </Button>
          </Form>
        </div>

        <Divider style={{ margin: "16px 0" }} />

        <div>
          <Text
            strong
            style={{ display: "block", marginBottom: 12, fontSize: 12 }}
          >
            Currently Assigned ({currentAssignments.length})
          </Text>
          {currentAssignments.length === 0 ? (
            <Empty
              description="No technicians assigned"
              style={{ paddingBlock: 20 }}
            />
          ) : (
            <Table
              columns={columns}
              dataSource={currentAssignments.map((assignment, index) => ({
                ...assignment,
                key: assignment.id || index,
              }))}
              pagination={false}
              size="small"
              style={{ fontSize: 12 }}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
