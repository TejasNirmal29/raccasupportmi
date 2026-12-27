import React, { useEffect, useState } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Typography,
  Alert,
  Spin,
  Space,
  Table,
  Tag,
  Modal,
  Flex,
} from "antd";
import {
  ArrowLeftOutlined,
  SaveOutlined,
  EditOutlined,
  UndoOutlined,
  PlusOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import {
  useGetPurchaseOrderTermsSettingsQuery,
  useUpdatePurchaseOrderTermsSettingsMutation,
} from "@redux/api/purchaseOrderApi";
import {
  normalizePoTermsPresets,
  poTermsCategoryLabel,
} from "../purchaseOrderUtils";

const { Title, Text } = Typography;
const { TextArea } = Input;

export default function PurchaseOrderSettings({ embedded = false }) {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const {
    data: res,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetPurchaseOrderTermsSettingsQuery();
  const [updateSettings, { isLoading: saving }] =
    useUpdatePurchaseOrderTermsSettingsMutation();

  const [isDirty, setIsDirty] = useState(false);
  const [presetsDraft, setPresetsDraft] = useState({});
  const [editingPreset, setEditingPreset] = useState(null);
  const [presetDraft, setPresetDraft] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryTerms, setNewCategoryTerms] = useState("");

  const settings = res?.data;

  const syncFromSettings = (source) => {
    const nextPresets = normalizePoTermsPresets(source.poTermsPresets);
    setPresetsDraft(nextPresets);
    form.setFieldsValue({
      poDefaultTerms: source.poDefaultTerms || "",
    });
    setIsDirty(false);
  };

  useEffect(() => {
    if (!settings) return;
    syncFromSettings(settings);
  }, [settings, form]);

  const openPresetEditor = (category) => {
    setEditingPreset(category);
    setPresetDraft(presetsDraft[category.key] || "");
  };

  const savePresetEditor = () => {
    if (!editingPreset) return;
    const nextPresets = { ...presetsDraft, [editingPreset.key]: presetDraft };
    setPresetsDraft(nextPresets);
    setIsDirty(true);
    setEditingPreset(null);
    setPresetDraft("");
  };

  const openAddCategory = () => {
    setNewCategoryName("");
    setNewCategoryTerms("");
    setAddingCategory(true);
  };

  const saveNewCategory = async () => {
    const label = newCategoryName.trim().replace(/\s+/g, " ");
    const key = label.toUpperCase().replace(/\s+/g, "_");
    if (!/^[A-Z][A-Z0-9_]{0,39}$/.test(key)) {
      notify("error", {
        message:
          "Use a category name of up to 40 letters, numbers, and spaces, starting with a letter.",
      });
      return;
    }
    const existingKeys = Object.keys(presetsDraft);
    if (existingKeys.length >= 30) {
      notify("error", {
        message: "You can have up to 30 category presets.",
      });
      return;
    }
    if (key === "GENERAL" || existingKeys.includes(key)) {
      notify("error", {
        message: "A category with this name already exists.",
      });
      return;
    }
    const terms = newCategoryTerms.trim();
    if (!terms) {
      notify("error", {
        message: "Add terms for this category before saving.",
      });
      return;
    }
    const nextPresets = {};
    for (const [presetKey, rawVal] of Object.entries(presetsDraft)) {
      nextPresets[presetKey] = typeof rawVal === "string" ? rawVal.trim() : "";
    }
    nextPresets[key] = terms;
    try {
      await updateSettings({
        poDefaultTerms: form.getFieldValue("poDefaultTerms")?.trim() || null,
        poTermsPresets: nextPresets,
      }).unwrap();
      setPresetsDraft(nextPresets);
      setIsDirty(false);
      setAddingCategory(false);
      setNewCategoryName("");
      setNewCategoryTerms("");
      notify("success", {
        message: `${label} category saved.`,
      });
    } catch (err) {
      notify("error", {
        message:
          Helpers.extractErrorMessage(err) || "Failed to save category preset",
      });
    }
  };

  const confirmRemovePreset = (row) => {
    Modal.confirm({
      title: `Remove ${row.label}?`,
      content:
        "Existing purchase orders using this category will keep their saved category and text.",
      okText: "Remove",
      okButtonProps: { danger: true },
      cancelText: "Cancel",
      onOk: () => {
        const nextPresets = { ...presetsDraft };
        delete nextPresets[row.key];
        setPresetsDraft(nextPresets);
        setIsDirty(true);
      },
    });
  };

  const handleDiscard = () => {
    if (!settings) return;
    syncFromSettings(settings);
  };

  const handleSave = async (values) => {
    if (!settings) return;
    try {
      const poTermsPresets = {};
      for (const [key, rawVal] of Object.entries(presetsDraft)) {
        const val = typeof rawVal === "string" ? rawVal.trim() : "";
        poTermsPresets[key] = val;
      }
      const savedRes = await updateSettings({
        poDefaultTerms: values.poDefaultTerms?.trim() || null,
        poTermsPresets,
      }).unwrap();
      setIsDirty(false);
      notify("success", {
        message: savedRes?.message || "Vendor PO terms settings saved",
      });
    } catch (err) {
      notify("error", {
        message:
          Helpers.extractErrorMessage(err) || "Failed to save PO terms settings",
      });
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: 48, textAlign: "center" }}>
        <Spin />
      </div>
    );
  }

  if (isError || !settings) {
    return (
      <div
        style={
          embedded
            ? undefined
            : { maxWidth: 900, margin: "0 auto", padding: 24 }
        }
      >
        <Alert
          type="error"
          showIcon
          message="Failed to load Vendor PO terms settings"
          description={
            Helpers.extractErrorMessage(error) ||
            "Please retry loading settings before making changes."
          }
          action={
            <Button size="small" onClick={refetch}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div
      style={
        embedded
          ? undefined
          : { maxWidth: 900, margin: "0 auto", padding: 24 }
      }
    >
      {!embedded && (
        <Space style={{ marginBottom: 16 }}>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate("/super-admin/purchase-orders")}
          >
            Back to Purchase Orders
          </Button>
        </Space>
      )}

      <Title level={3} style={{ marginBottom: 4 }}>
        Vendor PO Terms & Conditions Settings
      </Title>
      <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
        Configure default General terms and category presets for Vendor Purchase
        Orders independently from Quotation terms.
      </Text>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="New and quotation-converted Vendor POs use the General default terms below."
      />

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSave}
        onValuesChange={() => setIsDirty(true)}
      >
        <Card title="Default & Category Presets" style={{ borderRadius: 12 }}>
          <Form.Item
            name="poDefaultTerms"
            label="General (Default)"
            rules={[{ max: 12000, message: "Max 12000 characters" }]}
          >
            <TextArea
              rows={6}
              maxLength={12000}
              showCount
              placeholder="Default terms & conditions for new and quotation-converted Vendor POs..."
            />
          </Form.Item>

          <Flex
            justify="space-between"
            align="center"
            style={{ marginBottom: 8 }}
          >
            <Text strong>Category Presets</Text>
            <Button
              icon={<PlusOutlined />}
              disabled={Object.keys(presetsDraft).length >= 30}
              onClick={openAddCategory}
            >
              Add category
            </Button>
          </Flex>
          <Table
            size="small"
            pagination={false}
            rowKey="key"
            locale={{ emptyText: "No category presets configured." }}
            dataSource={Object.keys(presetsDraft).map((key) => ({
              key,
              label: poTermsCategoryLabel(key),
              preview: presetsDraft[key] || "",
            }))}
            columns={[
              {
                title: "Category",
                dataIndex: "label",
                width: 160,
                render: (label) => <Tag color="blue">{label}</Tag>,
              },
              {
                title: "Preview",
                dataIndex: "preview",
                render: (text) =>
                  text ? (
                    <Text type="secondary" ellipsis style={{ maxWidth: 480 }}>
                      {text.replace(/\s+/g, " ").slice(0, 140)}
                      {text.length > 140 ? "…" : ""}
                    </Text>
                  ) : (
                    <Text type="secondary" italic>
                      Not configured
                    </Text>
                  ),
              },
              {
                title: "",
                key: "actions",
                width: 170,
                render: (_, row) => (
                  <Space size={4}>
                    <Button
                      type="link"
                      icon={<EditOutlined />}
                      onClick={() => openPresetEditor(row)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="link"
                      danger
                      icon={<DeleteOutlined />}
                      onClick={() => confirmRemovePreset(row)}
                    >
                      Remove
                    </Button>
                  </Space>
                ),
              },
            ]}
          />
        </Card>

        <Card
          size="small"
          style={{
            position: "sticky",
            bottom: 0,
            zIndex: 10,
            marginTop: 16,
            borderRadius: 12,
            boxShadow: "0 -4px 16px rgba(15, 23, 42, 0.08)",
          }}
          styles={{ body: { padding: "12px 16px" } }}
        >
          <Flex justify="space-between" align="center" gap={12} wrap="wrap">
            <Text type="secondary">
              {isDirty ? "You have unsaved changes." : "All changes are saved."}
            </Text>
            <Space>
              <Button
                icon={<UndoOutlined />}
                disabled={!isDirty || saving}
                onClick={handleDiscard}
              >
                Discard
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                icon={<SaveOutlined />}
                loading={saving}
                disabled={!isDirty}
              >
                Save Settings
              </Button>
            </Space>
          </Flex>
        </Card>
      </Form>

      <Modal
        title={
          editingPreset ? `Edit ${editingPreset.label} terms` : "Edit terms"
        }
        open={Boolean(editingPreset)}
        onCancel={() => {
          setEditingPreset(null);
          setPresetDraft("");
        }}
        onOk={savePresetEditor}
        okText="Apply"
        destroyOnClose
        width={720}
      >
        <TextArea
          rows={12}
          value={presetDraft}
          onChange={(e) => setPresetDraft(e.target.value)}
          maxLength={12000}
          showCount
          autoFocus
          aria-label={
            editingPreset
              ? `${editingPreset.label} terms & conditions`
              : "Terms & conditions"
          }
          placeholder={
            editingPreset
              ? `Optional ${editingPreset.label} terms & conditions preset...`
              : ""
          }
        />
      </Modal>
      <Modal
        title="Add category"
        open={addingCategory}
        onCancel={() => setAddingCategory(false)}
        onOk={saveNewCategory}
        okText="Add category"
        okButtonProps={{ loading: saving }}
        cancelButtonProps={{ disabled: saving }}
        destroyOnClose
        width={720}
      >
        <Form layout="vertical">
          <Form.Item label="Category name" required>
            <Input
              autoFocus
              maxLength={40}
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder="e.g. Maintenance or Proforma Invoice"
            />
          </Form.Item>
          <Form.Item label="Terms & Conditions" required>
            <TextArea
              rows={10}
              maxLength={12000}
              showCount
              value={newCategoryTerms}
              onChange={(e) => setNewCategoryTerms(e.target.value)}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
