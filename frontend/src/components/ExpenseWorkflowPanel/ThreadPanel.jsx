import React, { useState } from "react";
import {
  Button,
  Flex,
  Input,
  Space,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from "antd";
import {
  InboxOutlined,
  MessageOutlined,
  SendOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import GstDownloadButton from "@components/GstDownloadButton";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useAddExpenseAttachmentsMutation,
  useAddExpenseCommentMutation,
} from "@redux/api/expenseApi";
import { SCard, formatDateTime } from "./shared";
import { getWorkflowFlags, useExpenseActorFlags } from "./flags";

const { Text, Paragraph } = Typography;
const { TextArea } = Input;

export default function ThreadPanel({ expense, brand = "#1a3a70" }) {
  const notify = useNotifier();
  const actor = useExpenseActorFlags();
  const flags = getWorkflowFlags(expense, actor);
  const [comment, setComment] = useState("");
  const [fileList, setFileList] = useState([]);
  const [addComment, { isLoading: commenting }] =
    useAddExpenseCommentMutation();
  const [addAttachments, { isLoading: uploading }] =
    useAddExpenseAttachmentsMutation();

  const attachments = expense.attachments ?? [];
  const originals = attachments.filter((a) => a.kind === "ORIGINAL");
  const additional = attachments.filter((a) => a.kind === "ADDITIONAL");
  const receiptFallback = (expense.receiptUrl ?? []).filter(
    (url) => !attachments.some((a) => a.filePath === url),
  );

  const sendMessage = async () => {
    const body = comment.trim();
    if (!body && !fileList.length) return;
    try {
      let commentId;
      if (body) {
        const created = await addComment({ id: expense.id, body }).unwrap();
        commentId = created?.data?.id ?? created?.id;
      }
      if (fileList.length) {
        const formData = new FormData();
        fileList.forEach((f) => {
          const blob = f.originFileObj ?? f;
          if (blob) formData.append("files", blob);
        });
        if (commentId) formData.append("commentId", commentId);
        await addAttachments({ id: expense.id, formData }).unwrap();
      }
      notify("success", { message: "Message sent" });
      setComment("");
      setFileList([]);
    } catch (err) {
      notify("error", {
        message: "Could not send",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <>
      <SCard
        brand={brand}
        icon={<MessageOutlined />}
        title="Communication"
        extra={
          <Text type="secondary" style={{ fontSize: 11 }}>
            {flags.canWriteThread ? "Open thread" : "Read only"}
          </Text>
        }
      >
        <Space direction="vertical" size={10} style={{ width: "100%" }}>
          {(expense.comments ?? []).length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              No messages yet.
            </Text>
          ) : (
            (expense.comments ?? []).map((msg) => (
              <div
                key={msg.id}
                style={{
                  padding: "10px 12px",
                  background: "#f9fafb",
                  borderRadius: 8,
                }}
              >
                <Flex justify="space-between" gap={8} wrap="wrap">
                  <Text strong style={{ fontSize: 13 }}>
                    {msg.authorName || "Unknown"}
                    {msg.authorRole ? (
                      <Tag
                        style={{
                          marginLeft: 8,
                          borderRadius: 10,
                          fontSize: 10,
                        }}
                      >
                        {msg.authorRole}
                      </Tag>
                    ) : null}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {formatDateTime(msg.createdAt)}
                  </Text>
                </Flex>
                <Paragraph style={{ margin: "6px 0 0", fontSize: 13 }}>
                  {msg.body}
                </Paragraph>
                {(msg.attachments ?? []).length > 0 && (
                  <Flex gap={8} wrap="wrap" style={{ marginTop: 8 }}>
                    {msg.attachments.map((att) => (
                      <GstDownloadButton
                        key={att.id}
                        storedPath={att.filePath}
                        type="expense"
                        notify={notify}
                      />
                    ))}
                  </Flex>
                )}
              </div>
            ))
          )}

          {flags.canWriteThread && (
            <>
              <TextArea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder="Message the other party…"
              />
              <Upload.Dragger
                multiple
                fileList={fileList}
                beforeUpload={() => false}
                onChange={({ fileList: next }) => setFileList(next)}
                accept=".pdf,.jpg,.jpeg,.png,.webp"
              >
                <p className="ant-upload-drag-icon">
                  <InboxOutlined />
                </p>
                <p className="ant-upload-text">
                  Attach PDF or images (optional)
                </p>
              </Upload.Dragger>
              <Tooltip title="Send message">
                <Button
                  icon={<SendOutlined />}
                  loading={commenting || uploading}
                  aria-label="Send message"
                  style={{
                    background: "#fff",
                    borderColor: brand,
                    color: brand,
                  }}
                  onClick={sendMessage}
                  disabled={!comment.trim() && fileList.length === 0}
                >
                  Send
                </Button>
              </Tooltip>
            </>
          )}
        </Space>
      </SCard>

      <SCard brand={brand} icon={<UploadOutlined />} title="Documents">
        <Text strong style={{ fontSize: 12, display: "block", marginBottom: 8 }}>
          Original receipts
        </Text>
        <Flex gap={10} wrap="wrap" style={{ marginBottom: 14 }}>
          {originals.length === 0 && receiptFallback.length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              No original receipts.
            </Text>
          ) : (
            <>
              {originals.map((att) => (
                <GstDownloadButton
                  key={att.id}
                  storedPath={att.filePath}
                  type="expense"
                  notify={notify}
                />
              ))}
              {receiptFallback.map((url) => (
                <GstDownloadButton
                  key={url}
                  storedPath={url}
                  type="expense"
                  notify={notify}
                />
              ))}
            </>
          )}
        </Flex>
        <Text strong style={{ fontSize: 12, display: "block", marginBottom: 8 }}>
          Additional documents
        </Text>
        <Flex gap={10} wrap="wrap">
          {additional.length === 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              No additional documents yet.
            </Text>
          ) : (
            additional.map((att) => (
              <GstDownloadButton
                key={att.id}
                storedPath={att.filePath}
                type="expense"
                notify={notify}
              />
            ))
          )}
        </Flex>
      </SCard>
    </>
  );
}
