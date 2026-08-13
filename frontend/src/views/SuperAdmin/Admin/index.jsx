import React, { useState, useMemo } from "react";
import {
  Input,
  Space,
  Button,
  Card,
  Tag,
  Switch,
  Typography,
  Row,
  Col,
} from "antd";
import { PlusOutlined, EditOutlined, SearchOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useListAdminsQuery,
  useToggleAdminStatusMutation,
} from "@redux/api/adminApi";

const { Text } = Typography;

const LEVEL_COLORS = {
  LEVEL_1: "blue",
  LEVEL_2: "cyan",
  LEVEL_3: "purple",
};

export default function AllAdmins({ embedded = false }) {
  const navigate = useNavigate();
  const notify = useNotifier();

  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const { data, isFetching } = useListAdminsQuery({
    search: debouncedSearch || undefined,
    page,
    limit,
  });

  const [toggleStatus] = useToggleAdminStatusMutation();

  const columns = useMemo(
    () => [
      {
        title: "Admin",
        render: (_, r) => (
          <Space direction="vertical" size={0}>
            <Text strong>{r.name}</Text>
            {r.isSystemAdmin && <Tag color="gold">SYSTEM ADMIN</Tag>}
          </Space>
        ),
      },
      {
        title: "Contact",
        render: (_, r) => (
          <>
            <div>{r.email}</div>
            <div>{r.phone}</div>
          </>
        ),
      },
      {
        title: "Level",
        dataIndex: "superAdminLevel",
        render: (lvl) => (
          <Tag color={LEVEL_COLORS[lvl]}>{lvl?.replace("_", " ")}</Tag>
        ),
      },
      {
        title: "Status",
        dataIndex: "isActive",
        render: (isActive, { id }) => (
          <Switch
            checked={isActive}
            onChange={async () => {
              try {
                await toggleStatus(id).unwrap();
                notify("success", {
                  message: "Status updated successfully",
                  description: `Admin has been ${isActive ? "deactivated" : "activated"}`,
                });
              } catch (error) {
                notify("error", {
                  message: "Failed to update status",
                  description: Helpers.errorHandler(error),
                });
              }
            }}
          />
        ),
      },
      {
        title: "Action",
        render: (_, { id }) => (
          <Button
            icon={<EditOutlined />}
            aria-label="Edit administrator"
            onClick={() => navigate(`/super-admin/admins/edit/${id}`)}
          />
        ),
      },
    ],
    [navigate, toggleStatus, notify],
  );

  const body = (
    <>

      <PageShell
        embedded={embedded}
        title="Super Admin"
        subtitle="Manage system administrators"
        backPath="/super-admin/home"
      >
        <Card style={{ marginBottom: 16 }}>
          <Row justify="space-between">
            <Col>
              <Input
                prefix={<SearchOutlined />}
                placeholder="Search by name, email, or phone"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                allowClear
                style={{ width: 320 }}
              />
            </Col>

            <Col>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate("/super-admin/admins/create")}
              >
                Create
              </Button>
            </Col>
          </Row>
        </Card>

        <DataTable
          dataSource={data?.data?.data}
          columns={columns}
          meta={data?.data?.meta}
          loading={isFetching}
          onChange={(p, l) => {
            setPage(p);
            setLimit(l);
          }}
        />
      </PageShell>
        </>
  );

  if (embedded) return body;

  return <AppLayout>{body}</AppLayout>;
}
