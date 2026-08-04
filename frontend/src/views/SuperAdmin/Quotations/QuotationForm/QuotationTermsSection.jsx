import React from "react";
import { Form, Input, Alert, Collapse, Typography } from "antd";
import { SettingOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import useQuotationBasePath from "@hooks/useQuotationBasePath";

const { Link: TextLink } = Typography;

export default function QuotationTermsSection({
  form,
  settingsNote,
  noteOverrideOpen,
  setNoteOverrideOpen,
}) {
  const base = useQuotationBasePath();
  const settingsPath = `${base}/settings`;

  return (
    <>
      <Form.Item
        name="notes"
        label="Subject (optional)"
        extra="Shown on the PDF below addresses"
        rules={[{ max: 2000, message: "Max 2000 characters" }]}
      >
        <Input.TextArea
          rows={2}
          maxLength={2000}
          showCount
          placeholder="e.g. Dell Pro Max 18 Plus quote for MUTHA ENGINEERING"
        />
      </Form.Item>

      <Alert
        type="info"
        showIcon
        icon={<SettingOutlined />}
        style={{ marginBottom: noteOverrideOpen ? 12 : 0 }}
        message="Terms use your quotation template"
        description={
          <span>
            Configure under{" "}
            <Link to={settingsPath}>Quotations → Settings</Link>.
            {!settingsNote && (
              <>
                {" "}
                <TextLink href={settingsPath}>Add terms</TextLink>{" "}
                before exporting.
              </>
            )}
          </span>
        }
      />

      <Collapse
        ghost
        activeKey={noteOverrideOpen ? ["note"] : []}
        onChange={(keys) => {
          const open = keys.includes("note");
          setNoteOverrideOpen(open);
          if (!open) form.setFieldValue("terms", undefined);
        }}
        items={[
          {
            key: "note",
            label: "Override terms for this quote only (optional)",
            children: (
              <Form.Item
                name="terms"
                label="Custom terms"
                rules={[{ max: 12000, message: "Max 12000 characters" }]}
              >
                <Input.TextArea rows={8} maxLength={12000} showCount />
              </Form.Item>
            ),
          },
        ]}
      />
    </>
  );
}
