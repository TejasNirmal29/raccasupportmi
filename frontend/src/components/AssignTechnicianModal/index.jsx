// src/components/AssignTechnicianModal/index.jsx
// Modal for assigning technicians and Super Admins to a ticket
import React, { useMemo, useState } from "react";
import {
  Avatar,
  Button,
  Divider,
  Empty,
  Flex,
  Form,
  Modal,
  Table,
  Typography,
} from "antd";
import { UserAddOutlined, DeleteOutlined } from "@ant-design/icons";
import {
  useAssignTechnicianMutation,
  useRemoveTechnicianMutation,
} from "@redux/api/ticketApi";
import TechnicianOptionsSelect from "@components/TechnicianOptionsSelect";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  assignmentPerson,
  assignmentToValue,
  parseAssigneeValues,
} from "@helpers/ticketAssignees";

const { Text } = Typography;
const BRAND = "#701a40";

export default function AssignTechnicianModal({ ticket, onClose }) {
  const notify = useNotifier();
  const [form] = Form.useForm();
  const [selectedIds, setSelectedIds] = useState([]);
  const currentAssignments = ticket?.ticketAssignments ?? [];
  const assignedIds = useMemo(
    () => currentAssignments.map(assignmentToValue).filter(Boolean),
    [currentAssignments],
  );
  const ticketBranchId = ticket?.branchId ?? ticket?.branch?.id ?? undefined;

  const [assignTechnician, { isLoading }] = useAssignTechnicianMutation();
  const [removeTechnician, { isLoading: isRemoving }] =
    useRemoveTechnicianMutation();

  const columns = [
    {
      title: "Assignee",
      key: "name",
      render: (_, record) => {
        const person = assignmentPerson(record);
        return (
          <Flex align="center" gap={8}>
            <Avatar
              size={28}
              style={{ background: BRAND, fontSize: 12, fontWeight: 700 }}
            >
              {person.name?.[0]?.toUpperCase()}
            </Avatar>
            <div>
              <Text strong style={{ display: "block" }}>
                {person.name}
              </Text>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {person.subtitle}
              </Text>
            </div>
          </Flex>
        );
      },
    },
    {
      title: "Email",
      key: "email",
      render: (_, record) => (
        <Text style={{ fontSize: 12 }}>{assignmentPerson(record).email}</Text>
      ),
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
          aria-label="Remove assignee"
          onClick={() => handleRemoveAssignee(record)}
          loading={isRemoving}
        />
      ),
    },
  ];

  const handleRemoveAssignee = async (record) => {
    try {
      await removeTechnician({
        id: ticket.id,
        ...(record.userId
          ? { userId: record.userId }
          : { technicianId: record.technicianId }),
      }).unwrap();

      notify("success", { message: "Assignee removed successfully" });
      onClose();
    } catch (err) {
      notify("error", {
        message: "Failed to remove assignee",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleAddAssignee = async () => {
    if (!ticketBranchId) {
      notify("error", {
        message: "Ticket has no branch; cannot assign people",
      });
      return;
    }

    const { technicianIds, userIds } = parseAssigneeValues(selectedIds);
    if (technicianIds.length === 0 && userIds.length === 0) {
      notify("warning", { message: "Please select at least one person" });
      return;
    }

    try {
      await assignTechnician({
        id: ticket.id,
        technicianIds,
        userIds,
      }).unwrap();

      notify("success", { message: "People assigned successfully" });
      onClose();
    } catch (err) {
      notify("error", {
        message: "Failed to assign",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Modal
      title={
        <Flex align="center" gap={8}>
          <UserAddOutlined style={{ fontSize: 18, color: BRAND }} />
          <span>Assign Technician / Super Admin</span>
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
            <Form.Item label="Add assignee">
              <TechnicianOptionsSelect
                includeSuperAdmins
                branchId={ticketBranchId}
                excludeIds={assignedIds}
                placeholder={
                  ticketBranchId
                    ? "Search technicians or Super Admins"
                    : "Ticket has no branch"
                }
                disabled={!ticketBranchId}
                value={selectedIds}
                onChange={setSelectedIds}
              />
            </Form.Item>
            <Button
              type="primary"
              icon={<UserAddOutlined />}
              onClick={handleAddAssignee}
              loading={isLoading}
              disabled={!ticketBranchId}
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
              description="No one assigned"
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
