import React from "react";
import {
  Alert,
  Button,
  Card,
  Flex,
  Space,
  Typography,
} from "antd";
import { LockOutlined, LogoutOutlined } from "@ant-design/icons";
import useSessionLogout from "@hooks/useSessionLogout";

const { Text, Title } = Typography;

export default function SessionSettings({ embedded = false }) {
  const {
    confirmLogout,
    isLoggingOutCurrent,
    isLoggingOutAll,
    isLoggingOut,
  } = useSessionLogout();

  const body = (
    <Flex vertical gap={16} style={{ width: "100%", maxWidth: 680 }}>
      <Alert
        showIcon
        type="info"
        message="Choose which sign-in sessions to end"
        description="This device means the browser or app session you are using now. Ending all devices also signs you out here."
      />

      <Card size="small">
        <Flex
          align="center"
          justify="space-between"
          gap={16}
          wrap="wrap"
        >
          <Space align="start">
            <LockOutlined style={{ marginTop: 4, color: "#701a40" }} />
            <div>
              <Text strong>This device only</Text>
              <div>
                <Text type="secondary">
                  Keep your other signed-in devices active.
                </Text>
              </div>
            </div>
          </Space>
          <Button
            danger
            icon={<LogoutOutlined />}
            disabled={isLoggingOut}
            loading={isLoggingOutCurrent}
            onClick={() => confirmLogout(false)}
          >
            Log out this device
          </Button>
        </Flex>
      </Card>

      <Card size="small">
        <Flex
          align="center"
          justify="space-between"
          gap={16}
          wrap="wrap"
        >
          <Space align="start">
            <LogoutOutlined style={{ marginTop: 4, color: "#b42318" }} />
            <div>
              <Text strong>All devices</Text>
              <div>
                <Text type="secondary">
                  End every session, including this one.
                </Text>
              </div>
            </div>
          </Space>
          <Button
            danger
            type="primary"
            icon={<LogoutOutlined />}
            disabled={isLoggingOut}
            loading={isLoggingOutAll}
            onClick={() => confirmLogout(true)}
          >
            Log out all devices
          </Button>
        </Flex>
      </Card>
    </Flex>
  );

  if (embedded) return body;

  return (
    <Flex vertical gap={16} style={{ width: "100%", padding: 16 }}>
      <Title level={3} style={{ margin: 0 }}>
        Device sessions
      </Title>
      {body}
    </Flex>
  );
}
