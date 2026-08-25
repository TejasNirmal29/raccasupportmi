import React, { useEffect } from "react";
import {
  Alert,
  Button,
  Flex,
  Form,
  Spin,
  Switch,
  TimePicker,
  Typography,
} from "antd";
import { SaveOutlined } from "@ant-design/icons";
import dayjs from "dayjs";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
} from "@redux/api/attendanceApi";

const { Text, Paragraph } = Typography;
const BRAND = "#701a40";

export default function AttendanceSettings({ embedded = false }) {
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canEdit = can(MODULE.ATTENDANCE, "edit");
  const [form] = Form.useForm();
  const autoEnabled = Form.useWatch("autoClockOutEnabled", form);

  const { data: response, isFetching } = useGetAttendanceSettingsQuery();
  const [saveSettings, { isLoading: saving }] =
    useUpdateAttendanceSettingsMutation();
  const settings = response?.data;

  useEffect(() => {
    if (!settings) return;
    form.setFieldsValue({
      autoClockOutEnabled: settings.autoClockOutEnabled !== false,
      autoClockOutTime: settings.autoClockOutTime
        ? dayjs(settings.autoClockOutTime, "HH:mm")
        : dayjs("18:00", "HH:mm"),
    });
  }, [settings, form]);

  const onSave = async (values) => {
    try {
      await saveSettings({
        autoClockOutEnabled: values.autoClockOutEnabled !== false,
        autoClockOutTime: values.autoClockOutTime
          ? values.autoClockOutTime.format("HH:mm")
          : "18:00",
      }).unwrap();
      notify("success", { message: "Attendance settings saved" });
    } catch (err) {
      notify("error", {
        message: "Could not save attendance settings",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const formBody = (
    <Spin spinning={isFetching}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Automatic evening clock-out"
        description="If anyone (technician or admin) forgets to clock out, the open session is closed at this India time. Sessions started after that time close the next day at the same time. Runs every 5 minutes and when settings are saved."
      />
      <Form
        form={form}
        layout="vertical"
        onFinish={onSave}
        disabled={!canEdit}
        initialValues={{
          autoClockOutEnabled: true,
          autoClockOutTime: dayjs("18:00", "HH:mm"),
        }}
        style={{ maxWidth: 420 }}
      >
        <Form.Item
          name="autoClockOutEnabled"
          label="Auto clock-out"
          valuePropName="checked"
        >
          <Switch checkedChildren="On" unCheckedChildren="Off" />
        </Form.Item>
        <Form.Item
          name="autoClockOutTime"
          label="Clock-out time (IST)"
          rules={[{ required: true, message: "Choose a clock-out time" }]}
          extra="24-hour India Standard Time. Default 18:00."
        >
          <TimePicker
            format="HH:mm"
            minuteStep={5}
            allowClear={false}
            style={{ width: "100%" }}
            disabled={autoEnabled === false}
          />
        </Form.Item>
        {canEdit ? (
          <Form.Item>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined />}
              loading={saving}
              style={{ background: BRAND, borderColor: BRAND }}
            >
              Save
            </Button>
          </Form.Item>
        ) : (
          <Text type="secondary">
            You can view these settings but not edit them.
          </Text>
        )}
      </Form>
      <Paragraph type="secondary" style={{ marginTop: 8, maxWidth: 520 }}>
        The job runs every 5 minutes. Already-stuck open sessions are closed on
        the next run after you save, using the time on that session’s date.
      </Paragraph>
    </Spin>
  );

  if (embedded) {
    return (
      <Flex vertical gap={12}>
        {formBody}
      </Flex>
    );
  }

  return (
    <AppLayout>
      <PageShell
        title="Attendance settings"
        subtitle="Auto clock-out time for technicians who forget to clock out"
        roleTag="Setup"
        backPath="/super-admin/settings"
      >
        {formBody}
      </PageShell>
    </AppLayout>
  );
}
