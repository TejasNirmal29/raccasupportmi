import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { Form, Input, Button, Card, Typography, Flex, Divider } from "antd";
import {
  UserOutlined,
  LockOutlined,
  ClockCircleOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import Constant from "@constants";
import Logo from "@components/Logo";
import MfaChallengeForm from "@components/MfaChallengeForm";
import AuthAPI from "@redux/features/auth/api";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { getClockLocation } from "@utils/geolocation";

const { Text, Title } = Typography;

const BRAND = "#1E88E5";
const DARK = "#1a1c2d";
const GOLD = "#f5b041";

export default function TechnicianLogin() {
  const [form] = Form.useForm();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const notify = useNotifier();

  const [loginLoading, setLoginLoading] = useState(false);
  const [clockInLoading, setClockInLoading] = useState(false);
  const [mfaToken, setMfaToken] = useState(null);
  const [mfaAction, setMfaAction] = useState(null); // login | clockin
  const [pendingLocation, setPendingLocation] = useState(null);
  const [mfaVerifying, setMfaVerifying] = useState(false);

  const { token, user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (token && user?.role) {
      if (Helpers.hasRole(user, Constant.Role.SUPER_ADMIN)) {
        navigate("/super-admin/home", { replace: true });
      } else if (Helpers.hasRole(user, Constant.Role.TECHNICIAN)) {
        navigate("/technician/home", { replace: true });
      }
    }
  }, [token, user, navigate]);

  const handleAction = async (actionType) => {
    try {
      const values = await form.validateFields();

      if (actionType === "login") {
        setLoginLoading(true);
        const res = await dispatch(AuthAPI.loginAsTechnician(values)).unwrap();
        if (res?.data?.mfaRequired) {
          setMfaToken(res.data.mfaToken);
          setMfaAction("login");
          setPendingLocation(null);
          return;
        }
        notify("success", {
          message: "Login Successful",
          description: res?.data?.greeting || "Welcome to the portal",
        });
      } else {
        setClockInLoading(true);
        const location = await getClockLocation();
        const res = await dispatch(
          AuthAPI.clockInTechnician({ ...values, location }),
        ).unwrap();
        if (res?.data?.mfaRequired) {
          setMfaToken(res.data.mfaToken);
          setMfaAction("clockin");
          setPendingLocation(location);
          return;
        }
        notify("success", {
          message: "Shift Started",
          description: "Clock-in recorded with your location",
        });
      }

      navigate("/technician/home");
    } catch (err) {
      if (!err.errorFields) {
        notify("error", {
          message: actionType === "login" ? "Login Failed" : "Clock-in Failed",
          description: err?.message || Helpers.errorHandler(err),
        });
      }
    } finally {
      setLoginLoading(false);
      setClockInLoading(false);
    }
  };

  const onMfaVerify = async (code) => {
    setMfaVerifying(true);
    try {
      let location = pendingLocation;
      if (mfaAction === "clockin" && !location) {
        location = await getClockLocation();
      }
      const res = await dispatch(
        AuthAPI.verifyMfa({
          mfaToken,
          code,
          ...(mfaAction === "clockin" ? { location } : {}),
        }),
      ).unwrap();
      notify("success", {
        message: mfaAction === "clockin" ? "Shift Started" : "Login Successful",
        description:
          mfaAction === "clockin"
            ? "Clock-in recorded with your location"
            : res?.data?.greeting || "Welcome to the portal",
      });
      setMfaToken(null);
      setMfaAction(null);
      setPendingLocation(null);
      navigate("/technician/home");
    } catch (err) {
      notify("error", {
        message: "Verification failed",
        description: err?.message || Helpers.errorHandler(err),
      });
    } finally {
      setMfaVerifying(false);
    }
  };

  return (
    <Flex
      align="center"
      justify="center"
      style={{
        height: "100dvh",
        background: `radial-gradient(circle at 50% 0%, ${BRAND} 0%, ${DARK} 100%)`,
        padding: "16px",
      }}
    >
      <Card
        variant="elevated"
        style={{
          width: "100%",
          maxWidth: 360,
          borderRadius: 20,
          background: "rgba(255, 255, 255, 0.98)",
        }}
        styles={{ body: { padding: "32px 28px" } }}
      >
        {mfaToken ? (
          <MfaChallengeForm
            brand={BRAND}
            loading={mfaVerifying}
            onSubmit={onMfaVerify}
            onBack={() => {
              setMfaToken(null);
              setMfaAction(null);
              setPendingLocation(null);
            }}
          />
        ) : (
          <>
            <Flex vertical align="center" style={{ marginBottom: 28 }}>
              <Logo size="large" />
              <Title level={3} style={{ marginBottom: 0, marginTop: 12 }}>
                Technician Portal
              </Title>
              <Text style={{ fontSize: 13, color: "#888", marginTop: 4 }}>
                Access portal & manage shift
              </Text>
            </Flex>

            <Form
              form={form}
              layout="vertical"
              requiredMark={false}
              autoComplete="on"
            >
              <Form.Item
                name="email"
                rules={[
                  { required: true, message: "Email is required" },
                  { type: "email", message: "Please enter a valid email" },
                ]}
              >
                <Input
                  prefix={<UserOutlined style={{ color: "#bfbfbf" }} />}
                  placeholder="Email Address"
                  size="large"
                  style={{
                    borderRadius: 10,
                    height: 48,
                    backgroundColor: "#f9fafb",
                  }}
                />
              </Form.Item>

              <Form.Item
                name="password"
                rules={[{ required: true, message: "Password is required" }]}
              >
                <Input.Password
                  prefix={<LockOutlined style={{ color: "#bfbfbf" }} />}
                  placeholder="Password"
                  size="large"
                  style={{
                    borderRadius: 10,
                    height: 48,
                    backgroundColor: "#f9fafb",
                  }}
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

              <Flex vertical gap={12} style={{ marginTop: 24 }}>
                <Button
                  type="primary"
                  onClick={() => handleAction("login")}
                  block
                  loading={loginLoading}
                  disabled={clockInLoading}
                  style={{
                    background: BRAND,
                    borderRadius: 10,
                    height: 48,
                    fontWeight: 600,
                  }}
                >
                  Sign In
                </Button>

                <Divider style={{ margin: "4px 0", borderColor: "#eaeaea" }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    OR
                  </Text>
                </Divider>

                <Button
                  type="default"
                  onClick={() => handleAction("clockin")}
                  block
                  loading={clockInLoading}
                  disabled={loginLoading}
                  icon={<ClockCircleOutlined />}
                  style={{
                    borderRadius: 10,
                    height: 48,
                    fontWeight: 600,
                    color: BRAND,
                    borderColor: BRAND,
                  }}
                >
                  Express Clock In
                </Button>
                <Text
                  type="secondary"
                  style={{ fontSize: 11, textAlign: "center" }}
                >
                  <EnvironmentOutlined /> Uses your GPS location
                </Text>
              </Flex>

              <Flex justify="center" style={{ marginTop: 24 }}>
                <Text style={{ fontSize: 12, color: "#999" }}>
                  Admin?{" "}
                  <Button
                    type="link"
                    onClick={() => navigate("/auth/admin-login")}
                    style={{ padding: 0 }}
                  >
                    Login here
                  </Button>
                </Text>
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
            <Flex justify="center" gap={4} style={{ marginTop: 8 }}>
              <a
                href="/privacy-policy.html"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 11, color: "#bfbfbf" }}
              >
                Privacy Policy
              </a>
              <span style={{ fontSize: 11, color: "#bfbfbf" }}>·</span>
              <a
                href="/terms.html"
                target="_blank"
                rel="noopener noreferrer"
                style={{ fontSize: 11, color: "#bfbfbf" }}
              >
                Terms of Service
              </a>
            </Flex>
          </>
        )}
      </Card>
    </Flex>
  );
}
