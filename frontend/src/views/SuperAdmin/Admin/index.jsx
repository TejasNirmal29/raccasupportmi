import React, { useState, useMemo, useCallback } from "react";
import {
  Input,
  Space,
  Select,
  Button,
  Card,
  Tag,
  Switch,
  Typography,
  message,
  Row,
  Col,
} from "antd";
import {
  SearchOutlined,
  PlusOutlined,
  EditOutlined,
  FilterOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useDebounce } from "use-debounce";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import DataTable from "@components/DataTable";
import {
  useListAdminsQuery,
  useToggleAdminStatusMutation,
} from "@redux/api/adminApi";

const { Text } = Typography;
// ... (imports remain similar)

const LEVEL_COLORS = { LEVEL_1: "blue", LEVEL_2: "cyan", LEVEL_3: "purple" };

export default function AllAdmins() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 500);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [level, setLevel] = useState(undefined);

  const { data: response, isFetching } = useListAdminsQuery({
    search: debouncedSearch || undefined,
    page,
    limit,
    // Note: superAdminLevel filtering usually requires backend support in AdminListQueryDto
  });

  const [toggleStatus] = useToggleAdminStatusMutation();

  const columns = useMemo(() => [
    {
      title: "Admin",
      key: "admin",
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Text strong>{record.name}</Text>
          {record.isSystemAdmin && <Tag color="gold" style={{ fontSize: '10px' }}>SYSTEM ADMIN</Tag>}
        </Space>
      ),
    },
    {
      title: "Contact",
      key: "contact",
      render: (_, record) => (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <Text type="secondary" style={{ fontSize: '12px' }}>{record.email}</Text>
          <Text type="secondary" style={{ fontSize: '11px' }}>{record.phone}</Text>
        </div>
      ),
    },
    {
      title: "Access Level",
      dataIndex: "superAdminLevel",
      key: "level",
      render: (lvl) => (
        <Tag color={LEVEL_COLORS[lvl]}>{lvl?.replace("_", " ")}</Tag>
      ),
    },
    {
      title: "Status",
      dataIndex: "isActive",
      key: "status",
      align: "center",
      render: (isActive, { id }) => (
        <Switch
          size="small"
          checked={isActive}
          onChange={async () => {
            try {
              await toggleStatus(id).unwrap();
              message.success("Status updated");
            } catch {
              message.error("Update failed");
            }
          }}
        />
      ),
    },
    {
      title: "Action",
      key: "action",
      align: "right",
      render: (_, { id }) => (
        <Button 
          icon={<EditOutlined />} 
          type="text" 
          onClick={() => navigate(`/super-admin/admins/edit/${id}`)} 
        />
      ),
    },
  ], [navigate, toggleStatus]);

  return (
    <AppLayout>
      <PageShell title="System Administrators" subtitle="Manage system administrators" backPath="/super-admin/home">
        <Card style={{ marginBottom: 16 }}>
          <Row justify="space-between" gutter={[16, 16]}>
            <Col><Input.Search placeholder="Search name/email..." onSearch={setSearch} style={{ width: 300 }} /></Col>
            <Col>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate("/super-admin/admins/create")}>
                Create Admin
              </Button>
            </Col>
          </Row>
        </Card>
        <DataTable
          dataSource={response?.data?.data}
          columns={columns}
          meta={response?.data?.meta}
          loading={isFetching}
          onChange={(p, l) => { setPage(p); setLimit(l); }}
        />
      </PageShell>
    </AppLayout>
  );
}