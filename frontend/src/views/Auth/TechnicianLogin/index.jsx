import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Form, Input, Button, Card, Typography, Flex } from "antd";
import {
  UserOutlined,
  LockOutlined,
  EyeInvisibleOutlined,
  EyeTwoTone,
} from "@ant-design/icons";
import Constant from "@constants";
import Logo from "@components/Logo";
import MfaChallengeForm from "@components/MfaChallengeForm";
import { loginAsTechnician, verifyMfa } from "@redux/features/auth/slice";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";

const { Text, Title } = Typography;
const BRAND = "#1E88E5";
const DARK = "#1a1c2d";
const GOLD = "#f5b041";

export default function TechnicianLogin() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const notify = useNotifier();
  const { loading, token, user } = useSelector((state) => state.auth);
  const [mfaToken, setMfaToken] = useState(null);

  useEffect(() => {
    if (token && user?.role) {
      if (user?.mfaEnrollmentRequired) {
        navigate("/auth/mfa", { replace: true });
        return;
      }
      if (Helpers.hasRole(user, Constant.Role.SUPER_ADMIN)) {
        navigate("/super-admin/home", { replace: true });
      } else if (Helpers.hasRole(user, Constant.Role.TECHNICIAN)) {
        navigate("/technician/home", { replace: true });
      }
    }
  }, [token, user, navigate]);

  const onFinish = async (values) => {
    try {
      const res = await dispatch(loginAsTechnician(values)).unwrap();
      if (res?.data?.mfaRequired) {
        setMfaToken(res.data.mfaToken);
        return;
      }
      if (res?.data?.mfaEnrollmentRequired || res?.data?.user?.mfaEnrollmentRequired) {
        notify("info", {
          message: "Set up MFA",
          description: "Two-factor authentication is required before using the portal.",
        });
        navigate("/auth/mfa");
        return;
      }
      notify("success", {
        message: "Login Successful",
        description: res?.data?.greeting || "Welcome to the Technician Portal",
      });
      navigate("/technician/home");
    } catch (err) {
      notify("error", {
        message: "Login Failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const onMfaVerify = async (code) => {
    try {
      const res = await dispatch(verifyMfa({ mfaToken, code })).unwrap();
      notify("success", {
        message: "Login Successful",
        description: res?.data?.greeting || "Welcome to the Technician Portal",
      });
      setMfaToken(null);
      navigate("/technician/home");
    } catch (err) {
      notify("error", {
        message: "Verification failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <Flex
      align="center"
      justify="center"
      style={{
        height: "100dvh",
        background: `radial-gradient(circle at 50% 0%, ${BRAND} 0%, ${DARK} 100%)`,
      }}
    >
      <Card
        style={{ width: "100%", maxWidth: 360, borderRadius: 20 }}
        styles={{ body: { padding: "32px 28px" } }}
      >
        {mfaToken ? (
          <MfaChallengeForm
            brand={BRAND}
            loading={loading}
            onSubmit={onMfaVerify}
            onBack={() => setMfaToken(null)}
          />
        ) : (
          <>
            <Flex vertical align="center" style={{ marginBottom: 28 }}>
              <Logo size="large" />
              <Title level={3} style={{ marginTop: 12, marginBottom: 0 }}>
                Technician
              </Title>
              <Text type="secondary">Field Staff Portal</Text>
            </Flex>
            <Form layout="vertical" onFinish={onFinish}>
              <Form.Item
                name="email"
                rules={[{ required: true, type: "email" }]}
              >
                <Input
                  prefix={<UserOutlined />}
                  placeholder="Technician Email"
                  size="large"
                  style={{ borderRadius: 8 }}
                />
              </Form.Item>
              <Form.Item name="password" rules={[{ required: true }]}>
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="Password"
                  size="large"
                  style={{ borderRadius: 8 }}
                  iconRender={(v) =>
                    v ? <EyeTwoTone /> : <EyeInvisibleOutlined />
                  }
                />
              </Form.Item>
              <Flex justify="end" style={{ marginTop: -8, marginBottom: 8 }}>
                <Button
                  type="link"
                  style={{ padding: 0 }}
                  onClick={() => navigate("/auth/forgot-password")}
                >
                  Forgot Password?
                </Button>
              </Flex>
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={loading}
                style={{ height: 45, background: BRAND, borderRadius: 8 }}
              >
                Secure Login
              </Button>
              <Flex justify="center" style={{ marginTop: 16 }}>
                <Button
                  type="link"
                  onClick={() => navigate("/auth/admin-login")}
                >
                  Admin Login?
                </Button>
              </Flex>
              <Flex justify="center" style={{ marginTop: 8 }}>
                <Text style={{ fontSize: 11, color: "#bfbfbf" }}>
                  Powered by{" "}
                  <span style={{ fontWeight: 600, color: GOLD }}>
                    Racca Infotech
                  </span>
                </Text>
              </Flex>
            </Form>
          </>
        )}
      </Card>
    </Flex>
  );
}
