import React, { useEffect, useRef } from "react";
import { Form, Input, Alert, Radio, Typography, Modal } from "antd";
import { SettingOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import useQuotationBasePath from "@hooks/useQuotationBasePath";
import {
  resolveTermsForCategory,
  termsCategoryOptions,
} from "../quotationUtils";

const { Link: TextLink, Text } = Typography;

export default function QuotationTermsSection({ form, settings }) {
  const base = useQuotationBasePath();
  const settingsPath = `${base}/settings`;
  const seededFromCategoryRef = useRef(null);
  const categoryRef = useRef(form.getFieldValue("termsCategory") || "GENERAL");
  const watchedTerms = Form.useWatch("terms", form);
  const watchedCategory = Form.useWatch("termsCategory", form);
  const categoryOptions = termsCategoryOptions(settings);

  useEffect(() => {
    if (watchedCategory) categoryRef.current = watchedCategory;
  }, [watchedCategory]);

  useEffect(() => {
    if (watchedTerms != null && seededFromCategoryRef.current == null) {
      seededFromCategoryRef.current = watchedTerms;
    }
  }, [watchedTerms]);

  const applyCategory = (category) => {
    const nextText = resolveTermsForCategory(category, settings);
    form.setFieldsValue({
      termsCategory: category,
      terms: nextText,
    });
    seededFromCategoryRef.current = nextText;
    categoryRef.current = category;
  };

  const handleCategoryChange = (e) => {
    const next = e.target.value;
    const prev = categoryRef.current || "GENERAL";
    const currentTerms = form.getFieldValue("terms")?.trim() || "";
    const seeded = seededFromCategoryRef.current?.trim() || "";
    const hasEdits = Boolean(currentTerms) && currentTerms !== seeded;

    if (!hasEdits) {
      applyCategory(next);
      return;
    }

    form.setFieldValue("termsCategory", prev);
    Modal.confirm({
      title: "Replace terms?",
      content:
        "You edited the terms on this quote. Selecting another category will replace the text with that preset.",
      okText: "Replace",
      cancelText: "Keep current",
      onOk: () => applyCategory(next),
    });
  };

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
        style={{ marginBottom: 16 }}
        message="Choose a terms preset, then edit for this quote"
        description={
          <span>
            Manage preset text under{" "}
            <Link to={settingsPath}>Quotations → Settings</Link>
            . Save your settings changes there before using a newly added category.
            {!settings?.defaultTerms?.trim() ? (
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
        rules={[{ required: true, message: "Select a category" }]}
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
        extra="Editable for this quote only. Changing category can refill from the preset."
        rules={[{ max: 12000, message: "Max 12000 characters" }]}
      >
        <Input.TextArea
          rows={10}
          maxLength={12000}
          showCount
          placeholder="Select a category to load terms, or type custom terms"
        />
      </Form.Item>

      <Text type="secondary" style={{ fontSize: 12, display: "block" }}>
        PDF uses the text saved on this quote. Presets are templates only.
      </Text>
    </>
  );
}
