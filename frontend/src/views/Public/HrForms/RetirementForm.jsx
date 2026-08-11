import React, { useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  Form,
  Input,
  Result,
  Select,
  Typography,
} from "antd";
import { useNavigate, useParams } from "react-router-dom";
import dayjs from "dayjs";
import FormShell from "./FormShell";
import {
  useGetPublicHrFormQuery,
  useSubmitRetirementFormMutation,
} from "@redux/api/hrFormApi";
import { HR_RETURN_DOC_OPTIONS } from "@constants/hrReturnDocs";
import Helpers from "@helpers/common";

const { Paragraph, Text } = Typography;

export default function RetirementForm() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [done, setDone] = useState(null);
  const [form] = Form.useForm();
  const { data, isFetching, error } = useGetPublicHrFormQuery(
    {
      kind: "retirement",
      token,
    },
    { skip: !token },
  );
  const [submit, { isLoading }] = useSubmitRetirementFormMutation();
  const meta = data?.data;
  const returnOptions = meta?.returnDocOptions?.length
    ? meta.returnDocOptions
    : HR_RETURN_DOC_OPTIONS;

  const onFinish = async (values) => {
    try {
      const result = await submit({
        token,
        techId: values.techId?.trim(),
        phone: values.phone?.trim(),
        lastWorkingDate: dayjs(values.lastWorkingDate).format("YYYY-MM-DD"),
        reason: values.reason,
        remarks: values.remarks?.trim() || undefined,
        requestedReturnDocs: values.requestedReturnDocs,
        returnDocsNote: values.returnDocsNote?.trim() || undefined,
      }).unwrap();
      const payload = result?.data ?? result;
      setDone({
        statusUrl:
          payload?.statusUrl ||
          `${window.location.origin}/forms/retirement/${token}/status/${payload?.publicAccessToken}`,
        accessToken: payload?.publicAccessToken,
        emailSent: Boolean(payload?.emailSent),
      });
    } catch (err) {
      form.setFields([
        {
          name: "techId",
          errors: [Helpers.errorHandler(err)],
        },
      ]);
    }
  };

  if (done) {
    return (
      <FormShell title="Thank you">
        <Result
          status="success"
          title="Exit form received"
          subTitle={
            done.emailSent
              ? "We emailed you a status link. HR will review and issue your documents there (and by email)."
              : "Save your status link below. HR will review and issue your documents on this portal (and by email when available)."
          }
          extra={[
            <Button
              key="portal"
              type="primary"
              style={{ background: "#1E88E5", border: "none" }}
              onClick={() =>
                navigate(
                  `/forms/retirement/${token}/status/${done.accessToken}`,
                )
              }
            >
              Open status portal
            </Button>,
            <Button
              key="copy"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(done.statusUrl);
                } catch {
                  /* ignore */
                }
              }}
            >
              Copy status link
            </Button>,
          ]}
        />
        <Paragraph
          copyable
          style={{ fontSize: 12, wordBreak: "break-all", marginTop: 8 }}
        >
          {done.statusUrl}
        </Paragraph>
      </FormShell>
    );
  }

  return (
    <FormShell
      title={meta?.title || "Employee retirement / exit"}
      subtitle={meta?.subtitle}
      loading={isFetching}
      error={
        !token
          ? "This retirement link is invalid or no longer active."
          : error
            ? Helpers.errorHandler(error) ||
              "This retirement link is invalid or no longer active."
            : null
      }
    >
      <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
        <Form.Item
          name="techId"
          label="Employee / Tech ID"
          rules={[{ required: true, message: "Enter your Tech ID" }]}
        >
          <Input placeholder="TECH-0001" style={{ textTransform: "uppercase" }} />
        </Form.Item>
        <Form.Item
          name="phone"
          label="Registered mobile number"
          rules={[
            { required: true, message: "Mobile number is required" },
            { pattern: /^[6-9]\d{9}$/, message: "Invalid Indian mobile number" },
          ]}
        >
          <Input addonBefore="+91" maxLength={10} placeholder="9876543210" />
        </Form.Item>
        <Form.Item
          name="lastWorkingDate"
          label="Last working day"
          rules={[{ required: true, message: "Select last working day" }]}
        >
          <DatePicker style={{ width: "100%" }} format="DD-MM-YYYY" />
        </Form.Item>
        <Form.Item
          name="reason"
          label="Reason"
          rules={[{ required: true, message: "Select a reason" }]}
        >
          <Select
            placeholder="Select reason"
            options={[
              { value: "RETIREMENT", label: "Retirement" },
              { value: "RESIGNATION", label: "Resignation" },
              { value: "CONTRACT_END", label: "End of contract" },
              { value: "OTHER", label: "Other" },
            ]}
          />
        </Form.Item>
        <Form.Item name="remarks" label="Remarks">
          <Input.TextArea rows={3} placeholder="Optional notes for HR" />
        </Form.Item>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Documents from HR"
          description="Select the letters / documents you need. After HR approves, they will upload them to your status portal and email you."
        />
        <Form.Item
          name="requestedReturnDocs"
          label="Documents you need from HR"
          rules={[
            {
              required: true,
              type: "array",
              min: 1,
              message: "Select at least one document",
            },
          ]}
        >
          <Checkbox.Group
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
            options={returnOptions}
          />
        </Form.Item>
        <Form.Item name="returnDocsNote" label="Note for HR (optional)">
          <Input.TextArea
            rows={2}
            placeholder="Any extra detail about the documents you need"
          />
        </Form.Item>

        <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
          After submit you will get a status portal link (and email if your
          employee email is on file).
        </Text>

        <Button
          type="primary"
          htmlType="submit"
          loading={isLoading}
          block
          style={{ background: "#1E88E5", border: "none", height: 42 }}
        >
          Submit exit form
        </Button>
      </Form>
    </FormShell>
  );
}
