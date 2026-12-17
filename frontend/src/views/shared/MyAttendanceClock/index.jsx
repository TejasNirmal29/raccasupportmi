import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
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
  ReloadOutlined,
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
  locationErrorTitle,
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
const MAX_LOCATION_FIX_AGE_MS = 120_000;

const STATUS_META = {
  NOT_STARTED: { label: "Not started", color: "default" },
  ON_SHIFT: { label: "On shift", color: "success" },
  ENDED: { label: "Day ended", color: "blue" },
  ON_LEAVE: { label: "On leave", color: "gold" },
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
                {!seg.clockInLocation ? (
                  <Tag color="orange">GPS not recorded</Tag>
                ) : null}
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
              {seg.internalNote ? (
                <div style={{ marginTop: 4 }}>
                  <Text type="secondary" style={{ fontSize: 12, whiteSpace: "pre-wrap" }}>
                    Internal note: {seg.internalNote}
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

function leaveDescription(leave) {
  if (!leave) return "";
  const type = String(leave.leaveType || "Approved").toLowerCase();
  return `${type} leave${leave.reason ? ` · ${leave.reason}` : ""}`;
}

/** Live GPS status inside clock modals — capture before submit. */
function LocationStatus({
  status,
  location,
  error,
  onRetry,
  onContinueWithoutGps,
  isSuperAdmin,
  busy,
}) {
  if (status === "ready" && location) {
    const acc =
      location.accuracy != null
        ? ` (±${Math.round(location.accuracy)} m)`
        : "";
    return (
      <div role="status" aria-live="polite">
        <Alert
          type="success"
          showIcon
          message={`Location ready${acc}`}
          description={
            <Space>
              <Text>This location will be used for your attendance action.</Text>
              <Button size="small" icon={<ReloadOutlined />} onClick={onRetry} disabled={busy}>
                Refresh
              </Button>
            </Space>
          }
          style={{ marginBottom: 12 }}
        />
      </div>
    );
  }

  if (status === "manual") {
    return (
      <div role="status" aria-live="polite">
        <Alert
          type="warning"
          showIcon
          message="Manual attendance — GPS not recorded"
          description={
            <Space direction="vertical" size={8}>
              <Text>
                This Super Admin clock action will be saved without GPS
                coordinates and recorded in the audit log.
              </Text>
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={onRetry}
                disabled={busy}
              >
                Try GPS again
              </Button>
            </Space>
          }
          style={{ marginBottom: 12 }}
        />
      </div>
    );
  }

  if (status === "error") {
    return (
      <div role="status" aria-live="polite"><Alert
        type="warning"
        showIcon
        message={locationErrorTitle(error) || "Location failed"}
        description={
          <div>
            <div style={{ marginBottom: 8 }}>
              {error?.message ||
                "Could not get GPS. Allow this website, then try again."}
            </div>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={onRetry}
              disabled={busy}
            >
              Try location again
            </Button>
            {isSuperAdmin ? (
              <div style={{ marginTop: 8 }}>
                <Button
                  size="small"
                  onClick={onContinueWithoutGps}
                  disabled={busy}
                >
                  Continue without GPS (Super Admin)
                </Button>
              </div>
            ) : null}
          </div>
        }
        style={{ marginBottom: 12 }}
      /></div>
    );
  }

  // idle + loading — always visible while the modal is open
  return (
    <div role="status" aria-live="polite"><Alert
      type="info"
      showIcon
      message="Getting your location…"
      description="Allow location if prompted. We’ll try a recent mobile location first, then network location and GPS; this can take up to a minute."
      style={{ marginBottom: 12 }}
    /></div>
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
  const isSuperAdmin =
    useSelector((state) => state.auth?.user?.role) === "SUPER_ADMIN";
  const { can } = useModulePermission();
  const canView = can(MODULE.ATTENDANCE, "view");

  const [visitOpen, setVisitOpen] = useState(false);
  const [morningOpen, setMorningOpen] = useState(false);
  const [eveningOpen, setEveningOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locStatus, setLocStatus] = useState("idle"); // idle | loading | ready | error
  const [locFix, setLocFix] = useState(null);
  const [locCapturedAt, setLocCapturedAt] = useState(null);
  const [manualLocation, setManualLocation] = useState(false);
  const [locError, setLocError] = useState(null);
  const locRequestId = useRef(0);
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

  const today = todayRes?.data;
  const status = today?.status ?? "NOT_STARTED";
  const statusMeta = STATUS_META[status] ?? STATUS_META.NOT_STARTED;
  const historyDays = historyRes?.data?.data ?? [];
  const historyMeta = historyRes?.data?.meta;

  const actionBusy =
    submitting || morningLoading || visitLoading || eveningLoading;
  const locationReady =
    (locStatus === "ready" && !!locFix) ||
    (isSuperAdmin && manualLocation && locStatus === "manual");

  const resetLocation = () => {
    locRequestId.current += 1;
    setLocStatus("idle");
    setLocFix(null);
    setLocCapturedAt(null);
    setLocError(null);
    setManualLocation(false);
  };

  const captureLocation = async () => {
    const requestId = ++locRequestId.current;
    setManualLocation(false);
    setLocStatus("loading");
    setLocFix(null);
    setLocCapturedAt(null);
    setLocError(null);
    try {
      const location = await getClockLocation();
      if (requestId !== locRequestId.current) return;
      setLocFix(location);
      setLocCapturedAt(Date.now());
      setLocStatus("ready");
    } catch (err) {
      if (requestId !== locRequestId.current) return;
      setLocFix(null);
      setLocError(err);
      setLocStatus("error");
    }
  };

  const continueWithoutGps = () => {
    if (!isSuperAdmin || actionBusy || locStatus !== "error") return;
    locRequestId.current += 1;
    setLocFix(null);
    setLocCapturedAt(null);
    setLocError(null);
    setManualLocation(true);
    setLocStatus("manual");
  };

  const anyClockModalOpen = morningOpen || visitOpen || eveningOpen;

  // Capture after the open modal mounts (avoids shared-panel / destroyOnClose races).
  useEffect(() => {
    if (!anyClockModalOpen) {
      resetLocation();
      return;
    }
    captureLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a clock modal opens/closes
  }, [anyClockModalOpen]);

  const openMorning = () => setMorningOpen(true);
  const openVisit = () => setVisitOpen(true);
  const openEvening = () => setEveningOpen(true);

  const closeMorning = () => {
    if (actionBusy) return;
    setMorningOpen(false);
    morningForm.resetFields();
  };
  const closeVisit = () => {
    if (actionBusy) return;
    setVisitOpen(false);
    visitForm.resetFields();
  };
  const closeEvening = () => {
    if (actionBusy) return;
    setEveningOpen(false);
    eveningForm.resetFields();
  };

  const runOnce = async (fn) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      await fn();
    } catch (err) {
      if (err?.errorFields) return;
      const isLocationErr = Boolean(err?.kind);
      notify("error", {
        message: isLocationErr
          ? locationErrorTitle(err)
          : "Attendance failed",
        description: err?.message || Helpers.errorHandler(err),
        duration: 8,
      });
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  /** Use a recent GPS fix, recapturing it when the modal's fix is stale. */
  const withLocation = async (fn) => {
    if (isSuperAdmin && manualLocation) {
      await fn(null);
      return;
    }
    if (
      locFix &&
      locCapturedAt &&
      Date.now() - locCapturedAt <= MAX_LOCATION_FIX_AGE_MS
    ) {
      await fn(locFix);
      return;
    }
    const requestId = ++locRequestId.current;
    setLocStatus("loading");
    setLocError(null);
    let location;
    try {
      location = await getClockLocation();
    } catch (err) {
      if (requestId !== locRequestId.current) return;
      setLocFix(null);
      setLocError(err);
      setLocStatus("error");
      throw err;
    }
    if (requestId !== locRequestId.current) return;
    setLocFix(location);
    setLocCapturedAt(Date.now());
    setLocStatus("ready");
    await fn(location);
  };

  const handleMorning = () =>
    runOnce(async () => {
      const values = await morningForm.validateFields();
      await withLocation(async (location) => {
        await morningClockIn({
          placeName: values.placeName.trim(),
          ...(location ? { location } : { manualLocation: true }),
        }).unwrap();
        notify("success", {
          message: "Morning clock-in",
          description: `Shift started at ${values.placeName.trim()}`,
        });
        setMorningOpen(false);
        morningForm.resetFields();
        resetLocation();
      });
    });

  const handleVisit = () =>
    runOnce(async () => {
      const values = await visitForm.validateFields();
      await withLocation(async (location) => {
        await visitClockIn({
          placeName: values.placeName.trim(),
          ...(values.internalNote?.trim()
            ? { internalNote: values.internalNote.trim() }
            : {}),
          ...(location ? { location } : { manualLocation: true }),
        }).unwrap();
        notify("success", {
          message: "Visit clock-in",
          description: `Checked in at ${values.placeName.trim()}`,
        });
        setVisitOpen(false);
        visitForm.resetFields();
        resetLocation();
      });
    });

  const handleEvening = () =>
    runOnce(async () => {
      const values = await eveningForm.validateFields();
      await withLocation(async (location) => {
        await eveningClockOut({
          placeName: values.placeName.trim(),
          ...(location ? { location } : { manualLocation: true }),
        }).unwrap();
        notify("success", {
          message: "Evening clock-out",
          description: `Shift ended at ${values.placeName.trim()}`,
        });
        setEveningOpen(false);
        eveningForm.resetFields();
        resetLocation();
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
            <Text type="secondary">
              {day.leave
                ? leaveDescription(day.leave)
                : `${day.segments?.length || 0} stops`}
            </Text>
          </Space>
        ),
        children: day.leave && !day.segments?.length ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={leaveDescription(day.leave)}
          />
        ) : (
          <SegmentTimeline segments={day.segments} />
        ),
      })),
    [historyDays],
  );

  const renderLocationStatus = () => (
    <LocationStatus
      status={locStatus}
      location={locFix}
      error={locError}
      onRetry={captureLocation}
      onContinueWithoutGps={continueWithoutGps}
      isSuperAdmin={isSuperAdmin}
      busy={actionBusy || locStatus === "loading"}
    />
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
                    onClick={openMorning}
                    style={{ background: BRAND }}
                  >
                    Morning clock-in
                  </Button>
                ) : null}
                {today?.canVisitClockIn ? (
                  <Button
                    icon={<PlusOutlined />}
                    disabled={actionBusy}
                    onClick={openVisit}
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
                    onClick={openEvening}
                  >
                    Evening clock-out
                  </Button>
                ) : null}
              </Space>
            </Space>

            <Text type="secondary">
              {today?.leave ? (
                leaveDescription(today.leave)
              ) : (
                <>
                  <EnvironmentOutlined /> Location is captured when you open
                  clock-in. {isSuperAdmin ? "If GPS is unavailable, a manual entry is available and will be audited. " : ""}
                  Clocking into a new visit auto clock-outs the previous place.
                </>
              )}
            </Text>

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
        onCancel={closeMorning}
        onOk={handleMorning}
        confirmLoading={actionBusy || locStatus === "loading"}
        okButtonProps={{
          disabled: actionBusy || !locationReady,
        }}
        cancelButtonProps={{ disabled: actionBusy }}
        okText="Clock in"
        destroyOnClose
        maskClosable={!actionBusy}
      >
        {morningOpen ? renderLocationStatus() : null}
        <Form form={morningForm} layout="vertical">
          <Form.Item
            name="placeName"
            label="Location name"
            rules={[
              { required: true, whitespace: true, message: "Enter your starting location name" },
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
                if (!actionBusy && locationReady) handleMorning();
              }}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Clock in at visit"
        open={visitOpen}
        onCancel={closeVisit}
        onOk={handleVisit}
        confirmLoading={actionBusy || locStatus === "loading"}
        okButtonProps={{
          disabled: actionBusy || !locationReady,
        }}
        cancelButtonProps={{ disabled: actionBusy }}
        okText="Clock in"
        destroyOnClose
        maskClosable={!actionBusy}
      >
        {visitOpen ? renderLocationStatus() : null}
        <Form form={visitForm} layout="vertical">
          <Form.Item
            name="placeName"
            label="Location name"
            rules={[
              { required: true, whitespace: true, message: "Enter the place you are visiting" },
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
                if (!actionBusy && locationReady) handleVisit();
              }}
            />
          </Form.Item>
          <Form.Item
            name="internalNote"
            label="Internal visit notes (optional)"
            extra="Internal only — staff can use this note for follow-up."
            rules={[{ max: 2000, message: "Max 2000 characters" }]}
          >
            <Input.TextArea
              rows={3}
              maxLength={2000}
              showCount
              placeholder="Optional notes for internal follow-up"
              disabled={actionBusy}
            />
          </Form.Item>
          <Text type="secondary">
            The previous open place will be clocked out automatically.
          </Text>
        </Form>
      </Modal>

      <Modal
        title="Evening clock-out"
        open={eveningOpen}
        onCancel={closeEvening}
        onOk={handleEvening}
        confirmLoading={actionBusy || locStatus === "loading"}
        okButtonProps={{
          danger: true,
          disabled: actionBusy || !locationReady,
        }}
        cancelButtonProps={{ disabled: actionBusy }}
        okText="Clock out"
        destroyOnClose
        maskClosable={!actionBusy}
      >
        {eveningOpen ? renderLocationStatus() : null}
        <Form form={eveningForm} layout="vertical">
          <Form.Item
            name="placeName"
            label="Location name"
            rules={[
              {
                required: true,
                whitespace: true,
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
                if (!actionBusy && locationReady) handleEvening();
              }}
            />
          </Form.Item>
          <Text type="secondary">This ends your shift for today.</Text>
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
