import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Collapse,
  Empty,
  Form,
  Input,
  Modal,
  Space,
  Tag,
  Timeline,
  Typography,
} from "antd";
import {
  ClockCircleOutlined,
  EnvironmentOutlined,
  LogoutOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { PageEmpty } from "@components/PageStates";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  getClockLocation,
  getLocationPermissionState,
  locationDeniedFixSteps,
  mapsUrl,
} from "@utils/geolocation";
import {
  useEveningClockOutMutation,
  useGetMyAttendanceHistoryQuery,
  useGetMyAttendanceTodayQuery,
  useMorningClockInMutation,
  useVisitClockInMutation,
} from "@redux/api/attendanceApi";

const { Text, Title } = Typography;
const BRAND = "#701a40";

const STATUS_META = {
  NOT_STARTED: { label: "Not started", color: "default" },
  ON_SHIFT: { label: "On shift", color: "success" },
  ENDED: { label: "Day ended", color: "blue" },
};

function formatTime(value) {
  if (!value) return "—";
  return dayjs(value).format("HH:mm");
}

function segmentTitle(segment) {
  if (segment.kind === "VISIT") {
    return segment.placeName
      ? `Visit · ${segment.placeName}`
      : `Visit ${segment.sequence}`;
  }
  return segment.placeName
    ? `Morning · ${segment.placeName}`
    : "Morning clock-in";
}

function SegmentTimeline({ segments }) {
  if (!segments?.length) {
    return (
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No visits yet" />
    );
  }

  return (
    <Timeline
      items={segments.map((seg) => {
        const inMap = seg.clockInLocation
          ? mapsUrl(
              seg.clockInLocation.latitude,
              seg.clockInLocation.longitude,
            )
          : null;
        const outMap = seg.clockOutLocation
          ? mapsUrl(
              seg.clockOutLocation.latitude,
              seg.clockOutLocation.longitude,
            )
          : null;
        return {
          color: seg.isOpen ? "green" : BRAND,
          children: (
            <div key={seg.id}>
              <Space wrap size={6}>
                <Text strong>{segmentTitle(seg)}</Text>
                {seg.isOpen ? <Tag color="success">Open</Tag> : <Tag>Closed</Tag>}
              </Space>
              <div style={{ marginTop: 4 }}>
                <Text type="secondary">
                  In {formatTime(seg.clockIn)}
                  {seg.clockOut ? ` · Out ${formatTime(seg.clockOut)}` : ""}
                  {seg.hoursWorked != null
                    ? ` · ${Number(seg.hoursWorked).toFixed(2)}h`
                    : ""}
                </Text>
              </div>
              {seg.clockOutPlaceName ? (
                <div style={{ marginTop: 2 }}>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    Clock-out place: {seg.clockOutPlaceName}
                  </Text>
                </div>
              ) : null}
              <Space wrap size={8} style={{ marginTop: 6 }}>
                {inMap ? (
                  <a href={inMap} target="_blank" rel="noreferrer">
                    In map
                  </a>
                ) : null}
                {outMap ? (
                  <a href={outMap} target="_blank" rel="noreferrer">
                    Out map
                  </a>
                ) : null}
              </Space>
            </div>
          ),
        };
      })}
    />
  );
}

/**
 * Shared morning / visit / evening clock UI for technicians and super admins.
 * @param {{ backPath?: string, pageExtra?: React.ReactNode, embedded?: boolean }} props
 */
export default function MyAttendanceClock({
  backPath = "/technician/home",
  pageExtra,
  embedded = false,
}) {
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canView = can(MODULE.ATTENDANCE, "view");

  const [visitOpen, setVisitOpen] = useState(false);
  const [morningOpen, setMorningOpen] = useState(false);
  const [eveningOpen, setEveningOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locationPermission, setLocationPermission] = useState("prompt");
  const submitLockRef = useRef(false);
  const [visitForm] = Form.useForm();
  const [morningForm] = Form.useForm();
  const [eveningForm] = Form.useForm();
  const [historyPage, setHistoryPage] = useState(1);

  const { data: todayRes, isFetching: todayLoading } =
    useGetMyAttendanceTodayQuery(undefined, { skip: !canView });
  const { data: historyRes, isFetching: historyLoading } =
    useGetMyAttendanceHistoryQuery(
      { page: historyPage, limit: 14 },
      { skip: !canView },
    );

  const [morningClockIn, { isLoading: morningLoading }] =
    useMorningClockInMutation();
  const [visitClockIn, { isLoading: visitLoading }] = useVisitClockInMutation();
  const [eveningClockOut, { isLoading: eveningLoading }] =
    useEveningClockOutMutation();

  useEffect(() => {
    let cancelled = false;
    let permStatus = null;

    const refresh = async () => {
      const state = await getLocationPermissionState();
      if (!cancelled) setLocationPermission(state);
    };

    const onVis = () => {
      if (document.visibilityState === "visible") refresh();
    };

    refresh();
    document.addEventListener("visibilitychange", onVis);

    (async () => {
      try {
        if (!navigator.permissions?.query) return;
        permStatus = await navigator.permissions.query({ name: "geolocation" });
        permStatus.onchange = () => {
          if (!cancelled) setLocationPermission(permStatus.state);
        };
      } catch {
        /* ignore */
      }
    })();

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      if (permStatus) permStatus.onchange = null;
    };
  }, []);

  const today = todayRes?.data;
  const status = today?.status ?? "NOT_STARTED";
  const statusMeta = STATUS_META[status] ?? STATUS_META.NOT_STARTED;
  const historyDays = historyRes?.data?.data ?? [];
  const historyMeta = historyRes?.data?.meta;

  const actionBusy =
    submitting || morningLoading || visitLoading || eveningLoading;

  const runOnce = async (fn) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      await fn();
    } catch (err) {
      if (err?.errorFields) return;
      const info = err?.info;
      notify("error", {
        message: info?.title || "Attendance failed",
        description: (
          <div>
            <div>{info?.message || err?.message || Helpers.errorHandler(err)}</div>
            {info?.steps?.length ? (
              <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
                {info.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ),
        duration: info?.denied ? 12 : 6,
      });
      if (info?.denied) {
        setLocationPermission("denied");
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const withLocation = async (fn) => {
    const location = await getClockLocation();
    await fn(location);
  };

  const handleMorning = () =>
    runOnce(async () => {
      const values = await morningForm.validateFields();
      await withLocation(async (location) => {
        await morningClockIn({
          placeName: values.placeName.trim(),
          location,
        }).unwrap();
        notify("success", {
          message: "Morning clock-in",
          description: `Shift started at ${values.placeName.trim()}`,
        });
        setMorningOpen(false);
        morningForm.resetFields();
      });
    });

  const handleVisit = () =>
    runOnce(async () => {
      const values = await visitForm.validateFields();
      await withLocation(async (location) => {
        await visitClockIn({
          placeName: values.placeName.trim(),
          location,
        }).unwrap();
        notify("success", {
          message: "Visit clock-in",
          description: `Checked in at ${values.placeName.trim()}`,
        });
        setVisitOpen(false);
        visitForm.resetFields();
      });
    });

  const handleEvening = () =>
    runOnce(async () => {
      const values = await eveningForm.validateFields();
      await withLocation(async (location) => {
        await eveningClockOut({
          placeName: values.placeName.trim(),
          location,
        }).unwrap();
        notify("success", {
          message: "Evening clock-out",
          description: `Shift ended at ${values.placeName.trim()}`,
        });
        setEveningOpen(false);
        eveningForm.resetFields();
      });
    });

  const historyItems = useMemo(
    () =>
      historyDays.map((day) => ({
        key: day.date,
        label: (
          <Space>
            <Text strong>{dayjs(day.date).format("DD MMM YYYY")}</Text>
            <Tag color={(STATUS_META[day.status] || {}).color}>
              {(STATUS_META[day.status] || {}).label || day.status}
            </Tag>
            <Text type="secondary">{day.segments?.length || 0} stops</Text>
          </Space>
        ),
        children: <SegmentTimeline segments={day.segments} />,
      })),
    [historyDays],
  );

  const body = !canView ? (
    <PageEmpty description="You do not have permission to view attendance" />
  ) : (
    <>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Card loading={todayLoading} styles={{ body: { padding: 16 } }}>
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Space
              wrap
              style={{ justifyContent: "space-between", width: "100%" }}
            >
              <div>
                <Title level={5} style={{ margin: 0 }}>
                  Today · {today?.date || dayjs().format("YYYY-MM-DD")}
                </Title>
                <Tag color={statusMeta.color} style={{ marginTop: 8 }}>
                  {statusMeta.label}
                </Tag>
              </div>
              <Space wrap>
                {today?.canMorningClockIn ? (
                  <Button
                    type="primary"
                    icon={<ClockCircleOutlined />}
                    loading={morningLoading || submitting}
                    disabled={actionBusy}
                    onClick={() => setMorningOpen(true)}
                    style={{ background: BRAND }}
                  >
                    Morning clock-in
                  </Button>
                ) : null}
                {today?.canVisitClockIn ? (
                  <Button
                    icon={<PlusOutlined />}
                    disabled={actionBusy}
                    onClick={() => setVisitOpen(true)}
                  >
                    Visit clock-in
                  </Button>
                ) : null}
                {today?.canEveningClockOut ? (
                  <Button
                    danger
                    icon={<LogoutOutlined />}
                    loading={eveningLoading || submitting}
                    disabled={actionBusy}
                    onClick={() => setEveningOpen(true)}
                  >
                    Evening clock-out
                  </Button>
                ) : null}
              </Space>
            </Space>

            <Text type="secondary">
              <EnvironmentOutlined /> Location is required for every clock
              action. Clocking into a new visit auto clock-outs the previous
              place.
            </Text>

            {locationPermission === "denied" ||
            locationPermission === "insecure" ? (
              <Alert
                type="warning"
                showIcon
                message={
                  locationPermission === "insecure"
                    ? "Location needs HTTPS"
                    : "Location permission denied"
                }
                description={
                  <div>
                    <div style={{ marginBottom: 8 }}>
                      {locationPermission === "insecure"
                        ? "Open this app with https:// (not http://), then allow location and try again."
                        : "Allow location for this site, then reload and clock in again."}
                    </div>
                    {locationPermission === "denied" ? (
                      <ul style={{ margin: 0, paddingLeft: 18 }}>
                        {locationDeniedFixSteps().map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ul>
                    ) : null}
                    <Button
                      size="small"
                      style={{ marginTop: 10 }}
                      onClick={async () => {
                        const state = await getLocationPermissionState();
                        setLocationPermission(state);
                        if (state === "denied") {
                          notify("warning", {
                            message: "Still blocked",
                            description:
                              "Use the steps above to Allow location, then tap Check again.",
                          });
                        } else if (state === "granted") {
                          notify("success", {
                            message: "Location allowed",
                            description: "You can clock in / out now.",
                          });
                        } else {
                          notify("info", {
                            message: "Ready",
                            description:
                              "Tap clock-in — the browser will ask for location.",
                          });
                        }
                      }}
                    >
                      Check again
                    </Button>
                  </div>
                }
              />
            ) : null}

            <SegmentTimeline segments={today?.segments || []} />
          </Space>
        </Card>

        <Card
          title="History"
          loading={historyLoading}
          styles={{ body: { padding: 16 } }}
        >
          {historyItems.length ? (
            <>
              <Collapse items={historyItems} />
              {historyMeta && historyMeta.totalPages > 1 ? (
                <Space style={{ marginTop: 12 }}>
                  <Button
                    disabled={historyPage <= 1}
                    onClick={() => setHistoryPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Text type="secondary">
                    Page {historyMeta.page} / {historyMeta.totalPages}
                  </Text>
                  <Button
                    disabled={historyPage >= historyMeta.totalPages}
                    onClick={() => setHistoryPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </Space>
              ) : null}
            </>
          ) : (
            <Empty description="No attendance history yet" />
          )}
        </Card>
      </Space>

      <Modal
        title="Morning clock-in"
        open={morningOpen}
        onCancel={() => {
          if (actionBusy) return;
          setMorningOpen(false);
          morningForm.resetFields();
        }}
        onOk={handleMorning}
        confirmLoading={actionBusy}
        okButtonProps={{ disabled: actionBusy }}
        cancelButtonProps={{ disabled: actionBusy }}
        okText="Clock in"
        destroyOnClose
        maskClosable={!actionBusy}
      >
        <Form form={morningForm} layout="vertical">
          <Form.Item
            name="placeName"
            label="Location name"
            rules={[
              { required: true, message: "Enter your starting location name" },
              { max: 120, message: "Max 120 characters" },
            ]}
          >
            <Input
              placeholder="e.g. Office, Home, Branch"
              maxLength={120}
              autoFocus
              disabled={actionBusy}
              onPressEnter={(e) => {
                e.preventDefault();
                if (!actionBusy) handleMorning();
              }}
            />
          </Form.Item>
          <Text type="secondary">
            Your current GPS will be saved with this location name.
          </Text>
        </Form>
      </Modal>

      <Modal
        title="Clock in at visit"
        open={visitOpen}
        onCancel={() => {
          if (actionBusy) return;
          setVisitOpen(false);
          visitForm.resetFields();
        }}
        onOk={handleVisit}
        confirmLoading={actionBusy}
        okButtonProps={{ disabled: actionBusy }}
        cancelButtonProps={{ disabled: actionBusy }}
        okText="Clock in"
        destroyOnClose
        maskClosable={!actionBusy}
      >
        <Form form={visitForm} layout="vertical">
          <Form.Item
            name="placeName"
            label="Location name"
            rules={[
              { required: true, message: "Enter the place you are visiting" },
              { max: 120, message: "Max 120 characters" },
            ]}
          >
            <Input
              placeholder="e.g. ABC Site, Customer HQ"
              maxLength={120}
              autoFocus
              disabled={actionBusy}
              onPressEnter={(e) => {
                e.preventDefault();
                if (!actionBusy) handleVisit();
              }}
            />
          </Form.Item>
          <Text type="secondary">
            Your current GPS location will be saved and linked on the map.
            The previous open place will be clocked out automatically.
          </Text>
        </Form>
      </Modal>

      <Modal
        title="Evening clock-out"
        open={eveningOpen}
        onCancel={() => {
          if (actionBusy) return;
          setEveningOpen(false);
          eveningForm.resetFields();
        }}
        onOk={handleEvening}
        confirmLoading={actionBusy}
        okButtonProps={{ danger: true, disabled: actionBusy }}
        cancelButtonProps={{ disabled: actionBusy }}
        okText="Clock out"
        destroyOnClose
        maskClosable={!actionBusy}
      >
        <Form form={eveningForm} layout="vertical">
          <Form.Item
            name="placeName"
            label="Location name"
            rules={[
              {
                required: true,
                message: "Enter your ending location name",
              },
              { max: 120, message: "Max 120 characters" },
            ]}
          >
            <Input
              placeholder="e.g. Office, Home, Branch"
              maxLength={120}
              autoFocus
              disabled={actionBusy}
              onPressEnter={(e) => {
                e.preventDefault();
                if (!actionBusy) handleEvening();
              }}
            />
          </Form.Item>
          <Text type="secondary">
            This ends your shift for today. GPS will be saved with this
            location name.
          </Text>
        </Form>
      </Modal>
    </>
  );

  if (embedded) {
    return body;
  }

  if (!canView) {
    return (
      <AppLayout>
        <PageShell title="Attendance" backPath={backPath}>
          {body}
        </PageShell>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title="Attendance"
        subtitle="Morning clock-in, visit places with map links, evening clock-out"
        backPath={backPath}
        extra={pageExtra}
      >
        {body}
      </PageShell>
    </AppLayout>
  );
}
