import React, { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Modal,
  Space,
  Typography,
  Spin,
} from "antd";
import {
  SafetyCertificateOutlined,
  QrcodeOutlined,
  CopyOutlined,
} from "@ant-design/icons";
import Services from "@services";
import Helpers from "@helpers/common";
import { useNotifier } from "@components/NotificationProvider";
import { useDispatch, useSelector } from "react-redux";
import { patchUser } from "@redux/features/auth/slice";
import { useNavigate } from "react-router-dom";

const { Text, Paragraph } = Typography;
const BRAND = "var(--brand, #701a40)";

function BackupCodesList({ codes }) {
  if (!codes?.length) return null;
  return (
    <Alert
      type="warning"
      showIcon
      message="Save these backup codes now"
      description={
        <div>
          <Paragraph style={{ marginBottom: 8 }}>
            Each code can be used once if you lose your authenticator.
          </Paragraph>
          <pre
            style={{
              background: "#fafafa",
              padding: 12,
              borderRadius: 8,
              margin: 0,
              fontSize: 13,
            }}
          >
            {codes.join("\n")}
          </pre>
          <Button
            size="small"
            icon={<CopyOutlined />}
            style={{ marginTop: 8 }}
            onClick={() => navigator.clipboard?.writeText(codes.join("\n"))}
          >
            Copy all
          </Button>
        </div>
      }
    />
  );
}

export default function MfaSettingsCard() {
  const notify = useNotifier();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((s) => s.auth?.user);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [setup, setSetup] = useState(null);
  const [backupCodes, setBackupCodes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [regenOpen, setRegenOpen] = useState(false);
  const [confirmForm] = Form.useForm();
  const [disableForm] = Form.useForm();
  const [regenForm] = Form.useForm();

  const refresh = async () => {
    setLoading(true);
    try {
      const res = await Services.mfaStatus();
      setStatus(res?.data ?? null);
    } catch (err) {
      notify("error", {
        message: "Could not load MFA status",
        description: Helpers.errorHandler(err),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startSetup = async () => {
    setBusy(true);
    setBackupCodes(null);
    try {
      const res = await Services.mfaSetupStart();
      setSetup(res?.data ?? null);
      confirmForm.resetFields();
    } catch (err) {
      notify("error", {
        message: "Setup failed",
        description: Helpers.errorHandler(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmSetup = async (values) => {
    setBusy(true);
    try {
      const res = await Services.mfaSetupConfirm({ code: values.code });
      setBackupCodes(res?.data?.backupCodes ?? []);
      setSetup(null);
      dispatch(patchUser({ mfaEnrollmentRequired: false }));
      notify("success", { message: "Authenticator enabled" });
      await refresh();
      navigate(
        user?.role === "TECHNICIAN" ? "/technician/home" : "/super-admin/home",
        { replace: true },
      );
    } catch (err) {
      notify("error", {
        message: "Invalid code",
        description: Helpers.errorHandler(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const disableMfa = async (values) => {
    setBusy(true);
    try {
      await Services.mfaDisable(values);
      setDisableOpen(false);
      disableForm.resetFields();
      setBackupCodes(null);
      notify("success", { message: "MFA disabled" });
      await refresh();
    } catch (err) {
      notify("error", {
        message: "Could not disable MFA",
        description: Helpers.errorHandler(err),
      });
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async (values) => {
    setBusy(true);
    try {
      const res = await Services.mfaRegenerateBackup(values);
      setBackupCodes(res?.data?.backupCodes ?? []);
      setRegenOpen(false);
      regenForm.resetFields();
      notify("success", { message: "New backup codes generated" });
      await refresh();
    } catch (err) {
      notify("error", {
        message: "Could not regenerate codes",
        description: Helpers.errorHandler(err),
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <Card style={{ borderRadius: 16, marginTop: 16 }}>
        <Spin />
      </Card>
    );
  }

  const enabled = Boolean(status?.mfaEnabled);

  return (
    <Card
      style={{ borderRadius: 16, marginTop: 16 }}
      title={
        <Space>
          <SafetyCertificateOutlined style={{ color: BRAND }} />
          Two-factor authentication
        </Space>
      }
    >
      <Paragraph type="secondary" style={{ marginTop: 0 }}>
        Protect your account with an authenticator app (Google Authenticator,
        Microsoft Authenticator, Authy, etc.).
      </Paragraph>

      {enabled ? (
        <Alert
          type="success"
          showIcon
          style={{ marginBottom: 16 }}
          message="MFA is enabled"
          description={
            status?.backupCodesRemaining != null
              ? `${status.backupCodesRemaining} backup code(s) remaining`
              : undefined
          }
        />
      ) : (
        <Alert
          type={user?.mfaEnrollmentRequired ? "warning" : "info"}
          showIcon
          style={{ marginBottom: 16 }}
          message={
            user?.mfaEnrollmentRequired
              ? "MFA enrollment required"
              : "MFA is not enabled"
          }
          description={
            user?.mfaEnrollmentRequired
              ? "Your organization requires two-factor authentication before you can use the portal."
              : "We recommend enabling authenticator MFA for admin and technician accounts."
          }
        />
      )}

      <BackupCodesList codes={backupCodes} />

      {setup && (
        <Card
          size="small"
          style={{ marginBottom: 16, borderRadius: 12 }}
          title={
            <Space>
              <QrcodeOutlined />
              Scan QR code
            </Space>
          }
        >
          <Flex vertical align="center" gap={12}>
            {setup.qrDataUrl && (
              <img
                src={setup.qrDataUrl}
                alt="MFA QR code"
                width={220}
                height={220}
              />
            )}
            <Text type="secondary" style={{ fontSize: 12, textAlign: "center" }}>
              Or enter this key manually:{" "}
              <Text code copyable>
                {setup.secret}
              </Text>
            </Text>
            <Form
              form={confirmForm}
              layout="vertical"
              onFinish={confirmSetup}
              style={{ width: "100%", maxWidth: 320 }}
            >
              <Form.Item
                name="code"
                label="Confirm with 6-digit code"
                rules={[
                  { required: true },
                  { pattern: /^\d{6}$/, message: "Enter 6 digits" },
                ]}
              >
                <Input
                  placeholder="123456"
                  maxLength={6}
                  style={{ textAlign: "center", letterSpacing: 4 }}
                />
              </Form.Item>
              <Space>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={busy}
                  style={{ background: BRAND, borderColor: BRAND }}
                >
                  Enable MFA
                </Button>
                <Button
                  onClick={() => setSetup(null)}
                  disabled={busy}
                >
                  Cancel
                </Button>
              </Space>
            </Form>
          </Flex>
        </Card>
      )}

      <Space wrap>
        {!enabled && !setup && (
          <Button
            type="primary"
            loading={busy}
            onClick={startSetup}
            style={{ background: BRAND, borderColor: BRAND }}
          >
            Set up authenticator
          </Button>
        )}
        {enabled && (
          <>
            <Button onClick={() => setRegenOpen(true)}>
              Regenerate backup codes
            </Button>
            <Button danger onClick={() => setDisableOpen(true)}>
              Disable MFA
            </Button>
          </>
        )}
      </Space>

      <Modal
        open={disableOpen}
        title="Disable MFA"
        onCancel={() => setDisableOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={disableForm} layout="vertical" onFinish={disableMfa}>
          <Form.Item
            name="currentPassword"
            label="Current password"
            rules={[{ required: true }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="code"
            label="Authenticator or backup code"
            rules={[{ required: true }]}
          >
            <Input />
          </Form.Item>
          <Button danger htmlType="submit" loading={busy} block>
            Disable MFA
          </Button>
        </Form>
      </Modal>

      <Modal
        open={regenOpen}
        title="Regenerate backup codes"
        onCancel={() => setRegenOpen(false)}
        footer={null}
        destroyOnClose
      >
        <Form form={regenForm} layout="vertical" onFinish={regenerate}>
          <Form.Item
            name="currentPassword"
            label="Current password"
            rules={[{ required: true }]}
          >
            <Input.Password />
          </Form.Item>
          <Form.Item
            name="code"
            label="Authenticator code"
            rules={[
              { required: true },
              { pattern: /^\d{6}$/, message: "Enter 6 digits" },
            ]}
          >
            <Input maxLength={6} />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={busy}
            block
            style={{ background: BRAND, borderColor: BRAND }}
          >
            Generate new codes
          </Button>
        </Form>
      </Modal>
    </Card>
  );
}
