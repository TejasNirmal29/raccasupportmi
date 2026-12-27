import React, { useEffect, useRef } from "react";
import { Form, Input, Alert, Radio, Typography, Modal } from "antd";
import { SettingOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import {
  poTermsCategoryOptions,
  resolvePoTermsForCategory,
} from "../purchaseOrderUtils";

const { Link: TextLink } = Typography;

export default function PurchaseOrderTermsSection({ form, settings }) {
  const settingsPath = "/super-admin/purchase-orders/settings";
  const categoryRef = useRef(form.getFieldValue("termsCategory") ?? null);
  const watchedCategory = Form.useWatch("termsCategory", form);
  const categoryOptions = poTermsCategoryOptions(settings, watchedCategory);

  useEffect(() => {
    if (watchedCategory !== undefined) {
      categoryRef.current = watchedCategory ?? null;
    }
  }, [watchedCategory]);

  const applyCategory = (category) => {
    const nextText = resolvePoTermsForCategory(category, settings);
    form.setFieldsValue({
      termsCategory: category,
      terms: nextText,
    });
    categoryRef.current = category;
  };

  const handleCategoryChange = (e) => {
    const next = e.target.value;
    const prev = categoryRef.current ?? null;
    if (next === prev) return;
    const currentTerms = form.getFieldValue("terms")?.trim() || "";
    const currentPreset = prev
      ? resolvePoTermsForCategory(prev, settings).trim()
      : "";
    const hasEdits = currentTerms !== currentPreset;

    if (!hasEdits) {
      applyCategory(next);
      return;
    }

    form.setFieldValue("termsCategory", prev);
    Modal.confirm({
      title: "Replace terms?",
      content:
        "You edited the terms on this purchase order. Selecting another category will replace the text with that preset.",
      okText: "Replace",
      cancelText: "Keep current",
      onOk: () => applyCategory(next),
    });
  };

  return (
    <>
      <Alert
        type="info"
        showIcon
        icon={<SettingOutlined />}
        style={{ marginBottom: 16 }}
        message="Choose a Vendor PO terms preset, then edit for this order"
        description={
          <span>
            Manage preset text under{" "}
            <Link to={settingsPath}>Purchase Orders → Terms Settings</Link>.
            {!settings?.poDefaultTerms?.trim() ? (
              <>
                {" "}
                <TextLink href={settingsPath}>Add General terms</TextLink> if
                needed.
              </>
            ) : null}
          </span>
        }
      />

      <Form.Item
        name="termsCategory"
        label="Terms category"
        style={{ marginBottom: 12 }}
      >
        <Radio.Group
          optionType="button"
          buttonStyle="solid"
          style={{ display: "flex", flexWrap: "wrap", gap: 8 }}
          options={categoryOptions}
          onChange={handleCategoryChange}
        />
      </Form.Item>

      <Form.Item
        name="terms"
        label="Terms & Conditions"
        rules={[{ max: 12000, message: "Max 12000 characters" }]}
      >
        <Input.TextArea
          rows={5}
          maxLength={12000}
          showCount
          placeholder="Select a category above or enter custom Vendor PO terms..."
        />
      </Form.Item>
    </>
  );
}
