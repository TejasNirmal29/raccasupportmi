import React from "react";
import {
  Alert,
  Button,
  List,
  Result,
  Space,
  Tag,
  Typography,
} from "antd";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  DownloadOutlined,
} from "@ant-design/icons";
import { useParams } from "react-router-dom";
import dayjs from "dayjs";
import FormShell from "./FormShell";
import { useGetRetirementStatusQuery } from "@redux/api/hrFormApi";
import { HR_RETURN_DOC_LABEL } from "@constants/hrReturnDocs";
import Helpers from "@helpers/common";

const { Text, Paragraph } = Typography;

function statusMeta(status) {
  if (status === "APPROVED")
    return {
      color: "green",
      icon: <CheckCircleOutlined />,
      label: "Approved",
    };
  if (status === "REJECTED")
    return {
      color: "red",
      icon: <CloseCircleOutlined />,
      label: "Rejected",
    };
  return {
    color: "gold",
    icon: <ClockCircleOutlined />,
    label: "Pending HR review",
  };
}

export default function RetirementStatus() {
  const { token, accessToken } = useParams();
  const { data, isFetching, error, refetch } = useGetRetirementStatusQuery(
    { token, accessToken },
    { skip: !token || !accessToken },
  );
  const row = data?.data;

  if (!token || !accessToken) {
    return (
      <FormShell title="Status">
        <Result status="error" title="Invalid status link" />
      </FormShell>
    );
  }

  if (error) {
    return (
      <FormShell title="Status">
        <Result
          status="error"
          title="Could not load status"
          subTitle={Helpers.errorHandler(error)}
        />
      </FormShell>
    );
  }

  if (isFetching && !row) {
    return <FormShell title="Status" loading />;
  }

  const meta = statusMeta(row?.status);
  const base = import.meta.env.VITE_BASE_URL?.replace(/\/$/, "") || "";

  const downloadUrl = (attachmentId) =>
    `${base}/hr-forms/public/retirement/download?token=${encodeURIComponent(
      token,
    )}&accessToken=${encodeURIComponent(
      accessToken,
    )}&attachmentId=${encodeURIComponent(attachmentId)}`;

  return (
    <FormShell title="Exit request status" loading={isFetching && !row}>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <div>
          <Tag color={meta.color} icon={meta.icon}>
            {meta.label}
          </Tag>
          <Text style={{ marginLeft: 8 }}>
            {row?.fullName || "Employee"}
            {row?.techId ? ` · ${row.techId}` : ""}
          </Text>
        </div>

        {row?.lastWorkingDate && (
          <Text type="secondary">
            Last working day:{" "}
            {dayjs(row.lastWorkingDate).format("DD MMM YYYY")}
          </Text>
        )}

        <div>
          <Text strong>Documents requested from HR</Text>
          <div style={{ marginTop: 8 }}>
            {(row?.requestedReturnDocs || []).map((code) => (
              <Tag key={code} style={{ marginBottom: 6 }}>
                {HR_RETURN_DOC_LABEL[code] || code}
              </Tag>
            ))}
          </div>
          {row?.returnDocsNote ? (
            <Paragraph type="secondary" style={{ marginTop: 8 }}>
              Note: {row.returnDocsNote}
            </Paragraph>
          ) : null}
        </div>

        {row?.status === "PENDING" && (
          <Alert
            type="info"
            showIcon
            message="Waiting for HR"
            description="After approval, HR will upload your documents here and email you."
          />
        )}

        {row?.status === "REJECTED" && (
          <Alert type="error" showIcon message="This exit request was rejected." />
        )}

        {row?.status === "APPROVED" && (
          <>
            <Alert
              type="success"
              showIcon
              message="Approved — portal access is closed"
              description="Download your HR documents below. You may also get an email with a link when HR uploads them."
            />
            <div>
              <Text strong>Requested vs received</Text>
              <div style={{ marginTop: 8 }}>
                {(row?.requestedReturnDocs || []).map((code) => {
                  const has = (row.returnDocuments || []).some(
                    (d) => d.docType === code,
                  );
                  return (
                    <Tag
                      key={code}
                      color={has ? "green" : "default"}
                      style={{ marginBottom: 6 }}
                    >
                      {HR_RETURN_DOC_LABEL[code] || code}
                      {has ? " · ready" : " · waiting"}
                    </Tag>
                  );
                })}
              </div>
            </div>
            <List
              header={<Text strong>Return documents</Text>}
              locale={{ emptyText: "HR has not uploaded documents yet." }}
              dataSource={row.returnDocuments || []}
              renderItem={(item) => (
                <List.Item
                  actions={[
                    <Button
                      key="dl"
                      type="link"
                      icon={<DownloadOutlined />}
                      href={downloadUrl(item.id)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Download
                    </Button>,
                  ]}
                >
                  <List.Item.Meta
                    title={item.label || item.fileName}
                    description={item.fileName}
                  />
                </List.Item>
              )}
            />
            <Button onClick={() => refetch()}>Refresh</Button>
          </>
        )}
      </Space>
    </FormShell>
  );
}
