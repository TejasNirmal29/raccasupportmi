import React, { useEffect, useState } from "react";
import {
  Form,
  Input,
  InputNumber,
  Button,
  Card,
  Row,
  Col,
  Typography,
  Alert,
  Spin,
  Space,
  Upload,
  Select,
  Switch,
  Tabs,
  Grid,
  Tag,
  Flex,
  Table,
  Modal,
} from "antd";
import {
  SaveOutlined,
  PictureOutlined,
  FileTextOutlined,
  BankOutlined,
  BuildOutlined,
  DeleteOutlined,
  PlusOutlined,
  UndoOutlined,
  CheckCircleOutlined,
  EditOutlined,
  BellOutlined,
} from "@ant-design/icons";
import { useSelector } from "react-redux";

import { useNotifier } from "@components/NotificationProvider";
import UomSelect from "@components/UomSelect";
import { uomFieldRules, DEFAULT_UOM, normalizeUom } from "@constants/uom";
import Helpers from "@helpers/common";
import {
  useGetQuotationSettingsQuery,
  useRemoveQuotationBrandingMutation,
  useUpdateQuotationSettingsMutation,
  useUploadQuotationBrandingMutation,
} from "@redux/api/quotationApi";
import {
  QUOTE_NOTE_SAMPLE,
  bankAccountsForForm,
  bankAccountsPayload,
  normalizeTermsPresets,
  termsPresetKeys,
  termsCategoryLabel,
} from "../quotationUtils";
import {
  QUOTATION_FOOTER_SPEC,
  QUOTATION_LETTERHEAD_SPEC,
  QUOTATION_LOGO_SPEC,
} from "../quotationBrandingSpec";
import { GST_STATE_OPTIONS, getGstStateName } from "../gstStateCodes";
import { Q } from "../design/tokens";
import QuotationLayout from "../QuotationLayout";

const { Text, Paragraph } = Typography;
const { TextArea } = Input;
const { useBreakpoint } = Grid;

const BRANDING_SLOTS = [
  {
    slot: "letterhead",
    label: "Header letterhead image",
    field: "letterheadPath",
    spec: QUOTATION_LETTERHEAD_SPEC,
    specKind: "letterhead",
  },
  {
    slot: "logo",
    label: "Company logo (fallback)",
    field: "logoPath",
    spec: QUOTATION_LOGO_SPEC,
    specKind: "logo",
  },
  {
    slot: "footer",
    label: "Footer image (optional)",
    field: "footerImagePath",
    spec: QUOTATION_FOOTER_SPEC,
    specKind: "footer",
  },
];

function readImageDimensions(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The selected file is not a valid image."));
    };
    image.src = url;
  });
}

async function validateBrandingFile(file, spec, label) {
  if (file.size > spec.maxFileMb * 1024 * 1024) {
    throw new Error(`${label} must be ${spec.maxFileMb} MB or smaller.`);
  }

  const { width, height } = await readImageDimensions(file);
  return { width, height };
}

function brandingFilename(relativePath) {
  if (!relativePath) return null;
  return String(relativePath).split(/[/\\]/).pop();
}

function defaultNotificationSettings(settings) {
  const raw = settings?.notificationSettings;
  const days =
    Number(raw?.followUpDaysAfterComplete ?? raw?.followUpDaysAfterCreate) || 2;
  return {
    followUpEnabled: raw?.followUpEnabled !== false,
    followUpDaysAfterCreate: days,
    followUpDaysAfterComplete: days,
    validityEndingEnabled: raw?.validityEndingEnabled !== false,
    validityEndingDaysBefore: Number(raw?.validityEndingDaysBefore) || 2,
  };
}

function settingsFormValues(settings) {
  const notif = defaultNotificationSettings(settings);
  return {
    companyName: settings?.companyName,
    companyAddress: settings?.companyAddress,
    companyCity: settings?.companyCity,
    companyPincode: settings?.companyPincode,
    companyPhone: settings?.companyPhone,
    companyEmail: settings?.companyEmail,
    signatoryName: settings?.signatoryName,
    signatoryTitle: settings?.signatoryTitle,
    companyGstin: settings?.companyGstin,
    companyGstState: settings?.companyGstState,
    pan: settings?.pan,
    bankAccounts: bankAccountsForForm(settings),
    defaultTerms: settings?.defaultTerms || QUOTE_NOTE_SAMPLE,
    termsPresets: normalizeTermsPresets(settings?.termsPresets),
    defaultUom: normalizeUom(settings?.defaultUom) || DEFAULT_UOM,
    defaultValidityDays: settings?.defaultValidityDays ?? 7,
    defaultWarranty: settings?.defaultWarranty,
    defaultDelivery: settings?.defaultDelivery,
    gstEnabled: settings?.gstEnabled !== false,
    showSkuHsn: settings?.showSkuHsn === true,
    showUom: settings?.showUom !== false,
    showDiscount: settings?.showDiscount === true,
    defaultGstRate: settings?.defaultGstRate ?? 18,
    followUpEnabled: notif.followUpEnabled,
    followUpDaysAfterComplete: notif.followUpDaysAfterComplete,
    validityEndingEnabled: notif.validityEndingEnabled,
    validityEndingDaysBefore: notif.validityEndingDaysBefore,
  };
}

function BrandingUploadField({
  label,
  slot,
  currentPath,
  disabled,
  onUpload,
  onRemove,
  uploading,
  removing,
  spec,
  specKind = "logo",
}) {
  const filename = brandingFilename(currentPath);
  const uploadHint = `${spec.formats}. Max ${spec.maxFileMb} MB.`;
  const sizeHint =
    specKind === "letterhead" ? (
      <>
        Recommended slim letterhead size:{" "}
        <Text strong>
          {spec.recommendedUploadPx.width} × {spec.recommendedUploadPx.height} px
        </Text>
        {" "}({spec.aspectRatio}). Other image dimensions are accepted.
        <div style={{ marginTop: 6 }}>
          Saved without modification (no cropping, stretching, or resizing during upload).
        </div>
        <div style={{ marginTop: 6 }}>
          In the PDF it is rendered proportionally across the complete A4 page width using its
          original aspect ratio.
        </div>
      </>
    ) : specKind === "footer" ? (
      <>
        Optional PDF footer banner. Recommended upload:{" "}
        <Text strong>
          {spec.recommendedUploadPx.width} × {spec.recommendedUploadPx.height} px
        </Text>{" "}
        ({spec.aspectRatio}). Like the header, it spans the complete A4 page width and keeps its
        original aspect ratio without cropping or stretching.
      </>
    ) : (
      <>
        Fallback logo slot on PDF:{" "}
        <Text strong>
          {spec.pdfDisplayMm.width} × {spec.pdfDisplayMm.height} mm
        </Text>{" "}
        ({spec.aspectRatio}). Recommended upload:{" "}
        <Text strong>
          {spec.recommendedUploadPx.width} × {spec.recommendedUploadPx.height} px
        </Text>{" "}
        for best results. Other image dimensions are accepted.
      </>
    );

  return (
    <Card
      size="small"
      style={{
        marginBottom: 12,
        borderColor: Q.border,
        borderRadius: Q.radiusSm,
      }}
    >
      <Flex justify="space-between" align="flex-start" gap={16} wrap="wrap">
        <div style={{ minWidth: 0, flex: 1 }}>
          <Space size={8} wrap>
            <Text strong>{label}</Text>
            <Tag color={filename ? "success" : "default"}>
              {filename ? "Configured" : "Not configured"}
            </Tag>
          </Space>
          {filename ? (
            <Text
              type="secondary"
              ellipsis={{ tooltip: filename }}
              style={{ display: "block", marginTop: 6, maxWidth: 460 }}
            >
              {filename}
            </Text>
          ) : null}
          <Text type="secondary" style={{ display: "block", marginTop: 6 }}>
            {uploadHint}
          </Text>
        </div>
        <Space>
          <Upload
            accept="image/png,image/jpeg,image/webp"
            showUploadList={false}
            disabled={disabled}
            beforeUpload={(file) => {
              void onUpload(slot, file);
              return false;
            }}
          >
            <Button
              loading={uploading}
              icon={<PictureOutlined />}
              disabled={disabled}
            >
              {filename ? "Replace" : "Upload"}
            </Button>
          </Upload>
          {filename ? (
            <Button
              danger
              icon={<DeleteOutlined />}
              loading={removing}
              disabled={disabled}
              onClick={() => onRemove(slot, label)}
            >
              Remove
            </Button>
          ) : null}
        </Space>
      </Flex>
      <Paragraph type="secondary" style={{ margin: "12px 0 0", fontSize: 12 }}>
        {sizeHint}
      </Paragraph>
    </Card>
  );
}

export default function QuotationSettingsPage({ embedded = false }) {
  const notify = useNotifier();
  const user = useSelector((s) => s.auth?.user);
  const canEdit = Boolean(user?.isSystemAdmin);
  const [form] = Form.useForm();
  const screens = useBreakpoint();
  const [isDirty, setIsDirty] = useState(false);
  const [editingPreset, setEditingPreset] = useState(null);
  const [presetDraft, setPresetDraft] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryTerms, setNewCategoryTerms] = useState("");
  const [termsPresetsDraft, setTermsPresetsDraft] = useState(() =>
    normalizeTermsPresets(null),
  );
  const [categoryPage, setCategoryPage] = useState(1);
  const [categoryPageSize, setCategoryPageSize] = useState(10);

  const { data: response, isFetching } = useGetQuotationSettingsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [updateSettings, { isLoading: saving }] =
    useUpdateQuotationSettingsMutation();
  const [uploadBranding, { isLoading: uploading }] =
    useUploadQuotationBrandingMutation();
  const [removeBranding, { isLoading: removing }] =
    useRemoveQuotationBrandingMutation();

  const settings = response?.data;
  const companyGstState = Form.useWatch("companyGstState", form);
  const gstEnabled = Form.useWatch("gstEnabled", form) !== false;
  const gstStateLabel = getGstStateName(companyGstState);
  const termsPresets = termsPresetsDraft;
  const presetKeys = termsPresetKeys(termsPresets);

  const openPresetEditor = (key) => {
    setEditingPreset(key);
    setPresetDraft(termsPresets[key] || "");
  };

  const savePresetEditor = () => {
    if (!editingPreset) return;
    const nextPresets = { ...termsPresets, [editingPreset]: presetDraft };
    setTermsPresetsDraft(nextPresets);
    form.setFieldsValue({ termsPresets: nextPresets });
    setIsDirty(true);
    setEditingPreset(null);
    setPresetDraft("");
  };

  const openAddCategory = () => {
    setNewCategoryName("");
    setNewCategoryTerms(form.getFieldValue("defaultTerms") || QUOTE_NOTE_SAMPLE);
    setAddingCategory(true);
  };

  const saveNewCategory = () => {
    const label = newCategoryName.trim().replace(/\s+/g, " ");
    const key = label.toUpperCase().replace(/\s+/g, "_");
    if (!/^[A-Z][A-Z0-9_]{0,39}$/.test(key)) {
      notify("error", { message: "Use a category name of up to 40 letters, numbers, and spaces, starting with a letter." });
      return;
    }
    if (presetKeys.length >= 30) {
      notify("error", { message: "You can have up to 30 category presets." });
      return;
    }
    if (key === "GENERAL" || presetKeys.includes(key)) {
      notify("error", { message: "A category with this name already exists." });
      return;
    }
    const terms = newCategoryTerms.trim();
    if (!terms) {
      notify("error", { message: "Add terms for this category before saving." });
      return;
    }
    const nextPresets = { ...termsPresets, [key]: terms };
    setTermsPresetsDraft(nextPresets);
    form.setFieldsValue({ termsPresets: nextPresets });
    setCategoryPage(Math.ceil((presetKeys.length + 1) / categoryPageSize));
    setIsDirty(true);
    setAddingCategory(false);
    setNewCategoryName("");
    setNewCategoryTerms("");
    notify("success", {
      message: `${label} added. Add any other categories, then click Save changes once to save them all.`,
    });
  };

  useEffect(() => {
    if (!settings) return;
    const values = settingsFormValues(settings);
    setTermsPresetsDraft(values.termsPresets);
    form.setFieldsValue(values);
    setIsDirty(false);
  }, [settings, form]);

  const onFinish = async (values) => {
    try {
      const termsPresetsToSave = normalizeTermsPresets(termsPresetsDraft);
      // Send only editable settings fields (avoid leftover form noise).
      const savedResponse = await updateSettings({
        companyName: values.companyName,
        companyAddress: values.companyAddress,
        companyCity: values.companyCity,
        companyPincode: values.companyPincode,
        companyPhone: values.companyPhone,
        companyEmail: values.companyEmail,
        signatoryName: values.signatoryName || null,
        signatoryTitle: values.signatoryTitle || null,
        companyGstin: values.companyGstin,
        companyGstState: values.companyGstState,
        pan: values.pan,
        bankAccounts: bankAccountsPayload(values.bankAccounts),
        defaultTerms: values.defaultTerms,
        termsPresets: termsPresetsToSave,
        defaultUom: normalizeUom(values.defaultUom) || DEFAULT_UOM,
        defaultValidityDays: values.defaultValidityDays,
        defaultWarranty: values.defaultWarranty,
        defaultDelivery: values.defaultDelivery,
        gstEnabled: values.gstEnabled !== false,
        showSkuHsn: values.showSkuHsn === true,
        showUom: values.showUom !== false,
        showDiscount: values.showDiscount === true,
        defaultGstRate: values.defaultGstRate,
        notificationSettings: {
          followUpEnabled: values.followUpEnabled !== false,
          followUpDaysAfterComplete:
            Number(values.followUpDaysAfterComplete) || 2,
          followUpDaysAfterCreate:
            Number(values.followUpDaysAfterComplete) || 2,
          validityEndingEnabled: values.validityEndingEnabled !== false,
          validityEndingDaysBefore:
            Number(values.validityEndingDaysBefore) || 2,
        },
      }).unwrap();
      const persistedTermsPresets = savedResponse?.data?.termsPresets;
      const hasAllPresets = Object.entries(termsPresetsToSave).every(
        ([key, value]) => persistedTermsPresets?.[key] === value,
      );
      if (!hasAllPresets) {
        throw new Error("The server did not confirm all category presets. Please try saving again.");
      }
      const savedPresets = normalizeTermsPresets(persistedTermsPresets);
      setTermsPresetsDraft(savedPresets);
      form.setFieldsValue({ termsPresets: savedPresets });
      setIsDirty(false);
      notify("success", { message: "Quotation settings saved" });
    } catch (err) {
      notify("error", {
        message: "Failed to save settings",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const handleReset = () => {
    if (!settings) return;
    const values = settingsFormValues(settings);
    setTermsPresetsDraft(values.termsPresets);
    form.setFieldsValue(values);
    setIsDirty(false);
  };

  const handleBrandingUpload = async (slot, file) => {
    const definition = BRANDING_SLOTS.find((item) => item.slot === slot);
    try {
      const dimensions = await validateBrandingFile(
        file,
        definition.spec,
        definition.label,
      );
      await uploadBranding({ slot, file }).unwrap();
      notify("success", {
        message: `${definition.label} uploaded`,
        description:
          `${dimensions.width} × ${dimensions.height} px accepted and stored without modification.`,
      });
    } catch (err) {
      notify("error", {
        message: "Upload failed",
        description:
          err instanceof Error ? err.message : Helpers.errorHandler(err),
      });
    }
  };

  const handleBrandingRemove = async (slot, label) => {
    try {
      await removeBranding(slot).unwrap();
      notify("success", { message: `${label} removed` });
    } catch (err) {
      notify("error", {
        message: "Remove failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const settingsItems = [
    {
      key: "letterhead",
      label: (
        <Space>
          <PictureOutlined />
          <span>Letterhead &amp; branding</span>
        </Space>
      ),
      children: (
        <>
          <Paragraph type="secondary" style={{ marginTop: 0 }}>
            Upload a full-width <Text strong>header letterhead</Text> for the top of every quote PDF.
            The image is scaled to fit the printable width with no border or divider line below it. If
            no header image is set, the company logo below is used instead.
          </Paragraph>
          {BRANDING_SLOTS.map(({ slot, label, field, spec, specKind }) => (
            <BrandingUploadField
              key={slot}
              label={label}
              slot={slot}
              spec={spec}
              specKind={specKind}
              currentPath={settings?.[field]}
              disabled={!canEdit}
              uploading={uploading}
              removing={removing}
              onUpload={handleBrandingUpload}
              onRemove={handleBrandingRemove}
            />
          ))}
          <Paragraph type="secondary" style={{ marginBottom: 0 }}>
            Fallback logo size (when no letterhead): {QUOTATION_LOGO_SPEC.pdfDisplayMm.width} ×{" "}
            {QUOTATION_LOGO_SPEC.pdfDisplayMm.height} mm — upload{" "}
            {QUOTATION_LOGO_SPEC.recommendedUploadPx.width} ×{" "}
            {QUOTATION_LOGO_SPEC.recommendedUploadPx.height} px for best results.
          </Paragraph>
        </>
      ),
    },
    {
      key: "company",
      label: (
        <Space>
          <BuildOutlined />
          <span>Company details</span>
        </Space>
      ),
      children: (
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item
              name="companyName"
              label="Company name"
              rules={[{ required: true, whitespace: true, message: "Enter company name" }]}
            >
              <Input placeholder="Racca Infotech Pvt Ltd" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="companyEmail"
              label="Email"
              rules={[{ type: "email", message: "Enter a valid email address" }]}
            >
              <Input type="email" />
            </Form.Item>
          </Col>
          <Col span={24}>
            <Form.Item name="companyAddress" label="Address">
              <TextArea rows={2} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="companyCity" label="City">
              <Input placeholder="Rahata, Maharashtra" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="companyPincode" label="Pincode">
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="companyPhone" label="Phone">
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="signatoryName"
              label="Authorised signatory name"
              extra="Printed under “From,” on quotation and purchase order PDFs."
            >
              <Input placeholder="Full name" allowClear />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="signatoryTitle"
              label="Authorised signatory designation"
              extra="e.g. Technical Director, Purchase Manager"
            >
              <Input placeholder="Designation" allowClear />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="gstEnabled"
              label="Enable GST on quotations"
              valuePropName="checked"
              extra="Default for new quotes. Each quote can override this. Hidden columns are left off the PDF."
            >
              <Switch checkedChildren="GST on" unCheckedChildren="GST off" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="showSkuHsn"
              label="Show SKU / HSN"
              valuePropName="checked"
              extra="New quotes start with SKU / HSN off. Turn on per quote if needed."
            >
              <Switch checkedChildren="Show" unCheckedChildren="Hide" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="showUom" label="Show UOM" valuePropName="checked">
              <Switch checkedChildren="Show" unCheckedChildren="Hide" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="showDiscount"
              label="Show Disc. %"
              valuePropName="checked"
              extra="New quotes start with Disc. off. Turn on per quote if needed."
            >
              <Switch checkedChildren="Show" unCheckedChildren="Hide" />
            </Form.Item>
          </Col>
          {gstEnabled ? (
            <Col xs={24} md={12}>
              <Form.Item
                name="defaultGstRate"
                label="Default GST %"
                extra="Pre-filled on new line items."
              >
                <InputNumber min={0} max={100} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          ) : null}
          <Col xs={24} md={12}>
            <Form.Item
              name="companyGstState"
              label="GST state code"
              extra="Used for GST/tax calculation and the state name shown on PDF/Excel."
              rules={
                gstEnabled
                  ? [{ required: true, message: "Select a GST state code" }]
                  : []
              }
            >
              <Select
                showSearch
                allowClear
                placeholder="Select state code"
                optionFilterProp="label"
                options={GST_STATE_OPTIONS}
                disabled={!gstEnabled}
              />
            </Form.Item>
          </Col>
          {gstEnabled && gstStateLabel && (
            <Col span={24}>
              <Alert
                type="info"
                showIcon
                message={`State name: ${gstStateLabel}`}
                description="Derived automatically from the GST state code and used on quotation PDFs."
              />
            </Col>
          )}
          <Col xs={24} md={12}>
            <Form.Item name="companyGstin" label="GSTIN">
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="pan" label="PAN">
              <Input />
            </Form.Item>
          </Col>
        </Row>
      ),
    },
    {
      key: "bank",
      label: (
        <Space>
          <BankOutlined />
          <span>Bank details</span>
        </Space>
      ),
      children: (
        <>
          <Paragraph type="secondary" style={{ marginTop: 0 }}>
            Up to two bank accounts print side-by-side on the PDF. Leave account 2
            empty for a single full-width bank block.
          </Paragraph>
          {[0, 1].map((index) => (
            <Card
              key={index}
              type="inner"
              size="small"
              title={`Bank account ${index + 1}${index === 1 ? " (optional)" : ""}`}
              style={{
                marginBottom: index === 0 ? 16 : 0,
                borderColor: Q.border,
                borderRadius: Q.radiusSm,
              }}
            >
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item
                    name={["bankAccounts", index, "bankName"]}
                    label="Bank name"
                  >
                    <Input placeholder="e.g. State Bank of India" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name={["bankAccounts", index, "bankAccountName"]}
                    label="Account name"
                  >
                    <Input placeholder="As on passbook" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name={["bankAccounts", index, "bankAccount"]}
                    label="Account number"
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name={["bankAccounts", index, "ifsc"]} label="IFSC">
                    <Input placeholder="e.g. SBIN0001234" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name={["bankAccounts", index, "bankBranch"]}
                    label="Branch"
                  >
                    <Input />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name={["bankAccounts", index, "swift"]} label="SWIFT">
                    <Input placeholder="Optional" />
                  </Form.Item>
                </Col>
              </Row>
            </Card>
          ))}
        </>
      ),
    },
    {
      key: "defaults",
      label: (
        <Space>
          <FileTextOutlined />
          <span>Quote defaults</span>
        </Space>
      ),
      children: (
        <Row gutter={16}>
          <Col xs={24} md={8}>
            <Form.Item
              name="defaultValidityDays"
              label="Default validity (days)"
              extra="New quotes default to 7 days (1 week) unless changed here"
              rules={[{ required: true, message: "Enter validity days" }]}
            >
              <InputNumber min={1} max={365} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col xs={24} md={8}>
            <Form.Item
              name="defaultUom"
              label="Default UOM"
              extra="Used as the default on new quote lines"
              rules={uomFieldRules({ required: true, max: 20 })}
            >
              <UomSelect placeholder={DEFAULT_UOM} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="defaultDelivery" label="Default delivery">
              <TextArea rows={2} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="defaultWarranty" label="Default warranty">
              <TextArea rows={2} />
            </Form.Item>
          </Col>
        </Row>
      ),
    },
    {
      key: "reminders",
      label: (
        <Space>
          <BellOutlined />
          <span>Reminders</span>
        </Space>
      ),
      children: (
        <>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="Quote follow-up notifications"
            description="In-app reminders for the salesperson and quote creator (daily job). Follow-up is scheduled when a quote is marked Completed, then due N days later. Reschedule or close the quote from the quote detail page."
          />
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Card size="small" title="After completion" style={{ marginBottom: 12 }}>
                <Form.Item
                  name="followUpEnabled"
                  label="Enable follow-up"
                  valuePropName="checked"
                  extra="Completed / Accepted — notify when follow-up date is reached"
                >
                  <Switch checkedChildren="On" unCheckedChildren="Off" />
                </Form.Item>
                <Form.Item
                  noStyle
                  shouldUpdate={(prev, next) =>
                    prev.followUpEnabled !== next.followUpEnabled
                  }
                >
                  {({ getFieldValue }) => (
                    <Form.Item
                      name="followUpDaysAfterComplete"
                      label="Days after completion"
                      rules={[
                        { required: true, message: "Enter days" },
                        {
                          type: "number",
                          min: 1,
                          max: 365,
                          message: "1–365 days",
                        },
                      ]}
                    >
                      <InputNumber
                        min={1}
                        max={365}
                        disabled={getFieldValue("followUpEnabled") === false}
                        style={{ width: "100%" }}
                        addonAfter="days"
                      />
                    </Form.Item>
                  )}
                </Form.Item>
              </Card>
            </Col>
            <Col xs={24} md={12}>
              <Card
                size="small"
                title="Before validity ends"
                style={{ marginBottom: 12 }}
              >
                <Form.Item
                  name="validityEndingEnabled"
                  label="Enable validity reminder"
                  valuePropName="checked"
                  extra="Completed / Accepted only — N days before valid-until"
                >
                  <Switch checkedChildren="On" unCheckedChildren="Off" />
                </Form.Item>
                <Form.Item
                  noStyle
                  shouldUpdate={(prev, next) =>
                    prev.validityEndingEnabled !== next.validityEndingEnabled
                  }
                >
                  {({ getFieldValue }) => (
                    <Form.Item
                      name="validityEndingDaysBefore"
                      label="Days before valid until"
                      rules={[
                        { required: true, message: "Enter days" },
                        {
                          type: "number",
                          min: 1,
                          max: 365,
                          message: "1–365 days",
                        },
                      ]}
                    >
                      <InputNumber
                        min={1}
                        max={365}
                        disabled={
                          getFieldValue("validityEndingEnabled") === false
                        }
                        style={{ width: "100%" }}
                        addonAfter="days"
                      />
                    </Form.Item>
                  )}
                </Form.Item>
              </Card>
            </Col>
          </Row>
        </>
      ),
    },
    {
      key: "terms",
      label: (
        <Space>
          <FileTextOutlined />
          <span>Terms &amp; Conditions</span>
        </Space>
      ),
      children: (
        <>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="General + category presets"
            description="General terms are the default. Category presets appear when selected on a quote and can still be edited per quote."
          />
          <Form.Item name="defaultTerms" label="General terms (default)">
            <TextArea rows={8} />
          </Form.Item>
          {presetKeys.map((key) => (
            <Form.Item key={key} name={["termsPresets", key]} hidden>
              <TextArea />
            </Form.Item>
          ))}
          <Flex justify="space-between" align="center" gap={12} wrap="wrap" style={{ marginBottom: 8 }}>
            <Text strong>Category presets</Text>
            <Button icon={<PlusOutlined />} disabled={!canEdit || presetKeys.length >= 30} onClick={openAddCategory}>
              Add category
            </Button>
          </Flex>
          <Table
            size="small"
            pagination={{
              current: categoryPage,
              pageSize: categoryPageSize,
              pageSizeOptions: ["5", "10", "20"],
              showSizeChanger: true,
              showTotal: (total, range) => `${range[0]}–${range[1]} of ${total} categories`,
              onChange: (page, pageSize) => {
                setCategoryPage(page);
                setCategoryPageSize(pageSize);
              },
            }}
            rowKey="key"
            dataSource={presetKeys.map((key) => ({
              key,
              label: termsCategoryLabel(key),
              preview: termsPresets[key] || "",
            }))}
            columns={[
              {
                title: "Category",
                dataIndex: "label",
                width: 140,
                render: (label) => <Tag color="blue">{label}</Tag>,
              },
              {
                title: "Preview",
                dataIndex: "preview",
                render: (text) => (
                  <Text type="secondary" ellipsis style={{ maxWidth: 480 }}>
                    {(text || "").replace(/\s+/g, " ").slice(0, 140)}
                    {(text || "").length > 140 ? "…" : ""}
                  </Text>
                ),
              },
              {
                title: "",
                key: "actions",
                width: 100,
                render: (_, row) => (
                  <Button
                    type="link"
                    icon={<EditOutlined />}
                    disabled={!canEdit}
                    onClick={() => openPresetEditor(row.key)}
                  >
                    Edit
                  </Button>
                ),
              },
            ]}
          />
          <Modal
            title={
              editingPreset
                ? `Edit ${termsCategoryLabel(editingPreset)} terms`
                : "Edit terms"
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
              rows={14}
              value={presetDraft}
              onChange={(e) => setPresetDraft(e.target.value)}
              maxLength={8000}
              showCount
            />
          </Modal>
          <Modal
            title="Add category"
            open={addingCategory}
            onCancel={() => setAddingCategory(false)}
            onOk={saveNewCategory}
            okText="Add category"
            destroyOnClose
            width={720}
          >
            <Form layout="vertical">
              <Form.Item label="Category name" required>
                <Input
                  autoFocus
                  maxLength={40}
                  value={newCategoryName}
                  onChange={(event) => setNewCategoryName(event.target.value)}
                  placeholder="e.g. Maintenance or Proforma Invoice"
                />
              </Form.Item>
              <Form.Item label="Terms & Conditions" required>
                <TextArea
                  rows={10}
                  maxLength={8000}
                  showCount
                  value={newCategoryTerms}
                  onChange={(event) => setNewCategoryTerms(event.target.value)}
                />
              </Form.Item>
            </Form>
          </Modal>
        </>
      ),
    },
  ];

  const orderedSettingsItems = [
    "company",
    "letterhead",
    "bank",
    "defaults",
    "terms",
  ]
    .map((key) => settingsItems.find((item) => item.key === key))
    .filter(Boolean);

  return (
    <QuotationLayout
      embedded={embedded}
      title="Quotation Settings"
      subtitle="Company identity, PDF branding, payment details, and quote defaults"
      backPath="/super-admin/settings"
      extra={
        canEdit ? (
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            disabled={!isDirty}
            onClick={() => form.submit()}
            style={{ background: Q.brand, borderColor: Q.brand }}
          >
            Save changes
          </Button>
        ) : null
      }
    >
      {!canEdit ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="View-only settings"
          description="Only a System Admin can update quotation configuration."
        />
      ) : null}

      <Card
        bordered={false}
        style={{
          marginBottom: 16,
          border: `1px solid ${Q.border}`,
          borderRadius: Q.radius,
          boxShadow: Q.shadow,
          background: `linear-gradient(135deg, ${Q.white} 0%, ${Q.bg} 100%)`,
        }}
        styles={{ body: { padding: 18 } }}
      >
        <Flex justify="space-between" align="center" gap={16} wrap="wrap">
          <div>
            <Space size={8}>
              <CheckCircleOutlined style={{ color: Q.success }} />
              <Text strong>Applied to every new quotation</Text>
            </Space>
            <Paragraph type="secondary" style={{ margin: "4px 0 0" }}>
              Existing quotations keep their saved From details; branding and
              company settings are used when exports are generated.
            </Paragraph>
          </div>
          <Space>
            <Tag color={settings?.letterheadPath ? "success" : "default"}>
              {settings?.letterheadPath ? "Letterhead ready" : "Logo fallback"}
            </Tag>
            <Tag color={(settings?.bankAccounts?.length ?? 0) > 0 ? "success" : "warning"}>
              {(settings?.bankAccounts?.length ?? 0) > 0
                ? `${settings.bankAccounts.length} bank account${
                    settings.bankAccounts.length > 1 ? "s" : ""
                  }`
                : "Bank details missing"}
            </Tag>
          </Space>
        </Flex>
      </Card>

      <Spin spinning={isFetching}>
        <Form
          form={form}
          layout="vertical"
          onFinish={onFinish}
          onValuesChange={() => setIsDirty(true)}
          disabled={!canEdit}
          requiredMark="optional"
        >
          <Card
            bordered={false}
            style={{
              border: `1px solid ${Q.border}`,
              borderRadius: Q.radius,
              boxShadow: Q.shadow,
              overflow: "hidden",
            }}
            styles={{ body: { padding: 0 } }}
          >
            <Tabs
              items={orderedSettingsItems}
              tabPosition={screens.md ? "left" : "top"}
              defaultActiveKey="company"
              destroyInactiveTabPane={false}
              style={{ minHeight: 520 }}
              tabBarStyle={{
                margin: 0,
                padding: screens.md ? "12px 0" : "0 12px",
                background: Q.bg,
                minWidth: screens.md ? 190 : undefined,
              }}
            />
          </Card>

          {canEdit ? (
            <Card
              size="small"
              bordered={false}
              style={{
                position: "sticky",
                bottom: 0,
                zIndex: 10,
                marginTop: 16,
                border: `1px solid ${Q.border}`,
                borderRadius: Q.radius,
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
                    onClick={handleReset}
                  >
                    Discard
                  </Button>
                  <Button
                    type="primary"
                    htmlType="submit"
                    icon={<SaveOutlined />}
                    loading={saving}
                    disabled={!isDirty}
                    style={{ background: Q.brand, borderColor: Q.brand }}
                  >
                    Save changes
                  </Button>
                </Space>
              </Flex>
            </Card>
          ) : null}
        </Form>
      </Spin>
    </QuotationLayout>
  );
}
