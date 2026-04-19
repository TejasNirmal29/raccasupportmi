import React, { useState } from "react";
import {
  Form,
  Select,
  Button,
  Card,
  Typography,
  Upload,
  Tag,
  Divider,
  Input,
} from "antd";
import { useNavigate, useParams } from "react-router-dom";
import {
  HistoryOutlined,
  InboxOutlined,
  SaveOutlined,
} from "@ant-design/icons";
import PageShell from "@layouts/PageShell";
import {
  useUpdateTicketStatusMutation,
  useGetTicketQuery,
} from "@redux/api/ticketApi";
import { useNotifier } from "@components/NotificationProvider";

const { Text, Title } = Typography;
const BRAND_BLUE = "#2874f0"; // Flipkart Blue

export default function UpdateTicketForm({ backPath, redirectPath }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotifier();
  const [fileList, setFileList] = useState([]);

  const { data: res } = useGetTicketQuery(id);
  const [updateStatus, { isLoading: isSaving }] =
    useUpdateTicketStatusMutation();

  const onFinish = async (values) => {
    const formData = new FormData();
    formData.append("status", values.status);
    if (values.note) formData.append("note", values.note);
    fileList.forEach((file) => {
      if (file.originFileObj)
        formData.append("proofPhotos", file.originFileObj);
    });

    try {
      await updateStatus({ id, body: formData }).unwrap();
      notify("success", { message: "Status updated successfully" });
      navigate(redirectPath);
    } catch (err) {
      notify("error", {
        message: err?.data?.message || "Failed to update status",
      });
    }
  };

  return (
    <PageShell title="Update Status / Progress" backPath={backPath}>
      <Card style={{ borderRadius: 12 }}>
        <Title level={5}>
          <HistoryOutlined /> Ticket: {res?.data?.ticketNo}
        </Title>
        <Divider />
        <Form layout="vertical" onFinish={onFinish} size="large">
          <Form.Item
            name="status"
            label={<Text strong>New Status</Text>}
            rules={[{ required: true, message: "Please select a status" }]}
          >
            <Select placeholder="Select Progress">
              <Select.Option value="PENDING">
                <Tag color="orange">Pending</Tag>
              </Select.Option>
              <Select.Option value="PARTIAL_DONE">
                <Tag color={BRAND_BLUE}>In-Progress</Tag>
              </Select.Option>
            </Select>
          </Form.Item>

          <Form.Item name="note" label={<Text strong>Work Note</Text>}>
            <Input.TextArea
              rows={4}
              placeholder="What has been done so far?"
              maxLength={500}
              showCount
            />
          </Form.Item>

          <Form.Item label={<Text strong>Proof Photos (Max 2)</Text>}>
            <Upload.Dragger
              multiple
              listType="picture"
              beforeUpload={() => false}
              onChange={({ fileList }) => setFileList(fileList)}
              maxCount={2}
              accept="image/*"
            >
              <InboxOutlined style={{ fontSize: 30, color: BRAND_BLUE }} />
              <p>Click or drag images here</p>
            </Upload.Dragger>
          </Form.Item>

          <Button
            type="primary"
            block
            htmlType="submit"
            loading={isSaving}
            icon={<SaveOutlined />}
            style={{
              background: BRAND_BLUE,
              borderColor: BRAND_BLUE,
              marginTop: 20,
              borderRadius: 8,
              height: 45,
            }}
          >
            Save Progress
          </Button>
        </Form>
      </Card>
    </PageShell>
  );
}
