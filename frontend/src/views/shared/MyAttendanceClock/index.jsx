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
  locationHelpCopy,
  mapsUrl,
  probeClockLocation,
} from "@utils/geolocation";
import {
  useEveningClockOutMutation,
  useGetMyAttendanceHistoryQuery,
  useGetMyAttendanceTodayQuery,
  useMorningClockInMutation,
  useVisitClockInMutation,
} from "@redux/api/attendanceApi";

const { Text, Title, Paragraph } = Typography;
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
  const [locationHelpOpen, setLocationHelpOpen] = useState(false);
  const [locationHelp, setLocationHelp] = useState(() => locationHelpCopy());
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

  const openLocationHelp = (info) => {
    const help = info?.help || locationHelpCopy();
    setLocationHelp({
      title: info?.title || help.title,
      intro: info?.message || help.intro,
      steps: info?.steps?.length ? info.steps : help.steps,
    });
    setMorningOpen(false);
    setVisitOpen(false);
    setEveningOpen(false);
    setLocationHelpOpen(true);
    // Only mark as site-permission denied when the browser actually blocked it.
    if (info?.denied) setLocationPermission("denied");
  };

  const runOnce = async (fn) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      await fn();
    } catch (err) {
      if (err?.errorFields) return;
      const info = err?.info;
      if (info?.denied) {
        openLocationHelp(info);
        notify("error", {
          message: info.title || "Website location blocked",
          description: info.message || err?.message,
          duration: 8,
        });
      } else if (info?.steps?.length) {
        openLocationHelp(info);
        notify("warning", {
          message: info.title || "GPS not ready",
          description: info.message || err?.message,
          duration: 8,
        });
      } else {
        notify("error", {
          message: info?.title || "Attendance failed",
          description:
            info?.message || err?.message || Helpers.errorHandler(err),
          duration: 6,
        });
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

  const locationGuide = useMemo(() => locationHelpCopy(), []);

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

            <Collapse
              size="small"
              items={[
                {
                  key: "location-help",
                  label: (
                    <Space>
                      <EnvironmentOutlined />
                      <span>How to allow location on your phone</span>
                    </Space>
                  ),
                  children: (
                    <div>
                      <Paragraph type="secondary" style={{ marginBottom: 8 }}>
                        Phone Location ON is not enough. This website must also
                        be Allowed to use GPS.
                      </Paragraph>
                      <ol style={{ margin: 0, paddingLeft: 22 }}>
                        {locationGuide.steps.map((step, i) => (
                          <li key={step} style={{ marginBottom: 6 }}>
                            <Text>
                              <Text strong>Step {i + 1}. </Text>
                              {step}
                            </Text>
                          </li>
                        ))}
                      </ol>
                      <Button
                        size="small"
                        type="link"
                        style={{ paddingLeft: 0, marginTop: 4 }}
                        onClick={() => {
                          setLocationHelp(locationGuide);
                          setLocationHelpOpen(true);
                        }}
                      >
                        Open full guide
                      </Button>
                    </div>
                  ),
                },
              ]}
            />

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
                        : "Phone Location can be ON, but this website is still blocked. Allow Location for this site (steps below)."}
                    </div>
                    {locationPermission === "denied" ? (
                      <ol style={{ margin: "0 0 8px", paddingLeft: 22 }}>
                        {locationGuide.steps.map((step, i) => (
                          <li key={step} style={{ marginBottom: 6 }}>
                            <Text strong>Step {i + 1}. </Text>
                            {step}
                          </li>
                        ))}
                      </ol>
                    ) : null}
                    <Space wrap>
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => {
                          setLocationHelp(locationGuide);
                          setLocationHelpOpen(true);
                        }}
                      >
                        Show all steps
                      </Button>
                      <Button
                        size="small"
                        onClick={async () => {
                          const state = await probeClockLocation();
                          if (state === "granted") {
                            setLocationPermission("granted");
                            notify("success", {
                              message: "Location works",
                              description: "You can clock in / out now.",
                            });
                          } else if (state === "denied") {
                            setLocationPermission("denied");
                            notify("warning", {
                              message: "Website still blocked",
                              description:
                                "Phone GPS can be ON — allow this site in browser settings, reload, then Check again.",
                              duration: 8,
                            });
                          } else if (state === "insecure") {
                            setLocationPermission("insecure");
                            notify("warning", {
                              message: "Use HTTPS",
                              description:
                                "Open the app with https:// then try again.",
                            });
                          } else {
                            setLocationPermission("prompt");
                            notify("info", {
                              message: "GPS not ready yet",
                              description:
                                "Permission may be OK. Move near a window and tap clock-in again.",
                              duration: 8,
                            });
                          }
                        }}
                      >
                        Check again
                      </Button>
                    </Space>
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
            Your phone will ask for Location — tap <Text strong>Allow</Text>.
            GPS is saved with this place name.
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
            Tap <Text strong>Allow</Text> when asked for location. Previous open
            visit will clock out automatically.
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
            Ends your shift for today. Tap <Text strong>Allow</Text> for GPS,
            then clock out.
          </Text>
        </Form>
      </Modal>

      <Modal
        title={
          <Space>
            <EnvironmentOutlined />
            {locationHelp.title || "Allow location"}
          </Space>
        }
        open={locationHelpOpen}
        onCancel={() => setLocationHelpOpen(false)}
        footer={[
          <Button key="reload" onClick={() => window.location.reload()}>
            Reload page
          </Button>,
          <Button
            key="check"
            type="primary"
            onClick={async () => {
              const state = await probeClockLocation();
              if (state === "granted") {
                setLocationPermission("granted");
                setLocationHelpOpen(false);
                notify("success", {
                  message: "Location works",
                  description: "You can clock in / out now.",
                });
              } else if (state === "denied") {
                setLocationPermission("denied");
                notify("warning", {
                  message: "Website still blocked",
                  description:
                    "Phone Location ON is not enough — Allow this site, reload, then Check again.",
                  duration: 8,
                });
              } else if (state === "insecure") {
                setLocationPermission("insecure");
                notify("warning", {
                  message: "Use HTTPS",
                  description: "Open the app with https:// then try again.",
                });
              } else {
                setLocationPermission("prompt");
                setLocationHelpOpen(false);
                notify("info", {
                  message: "Try clock-in again",
                  description:
                    "Site permission looks OK — move near a window if GPS is slow.",
                  duration: 8,
                });
              }
            }}
          >
            Check again
          </Button>,
        ]}
        centered
        width="min(440px, 94vw)"
        styles={{ body: { maxHeight: "70vh", overflowY: "auto" } }}
      >
        <Paragraph style={{ marginBottom: 12 }}>
          {locationHelp.intro}
        </Paragraph>
        <ol style={{ margin: 0, paddingLeft: 22 }}>
          {(locationHelp.steps || []).map((step, i) => (
            <li key={step} style={{ marginBottom: 10 }}>
              <Text>
                <Text strong>Step {i + 1}. </Text>
                {step}
              </Text>
            </li>
          ))}
        </ol>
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
