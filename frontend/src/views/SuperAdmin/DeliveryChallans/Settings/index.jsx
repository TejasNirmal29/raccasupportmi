import React, { useEffect } from "react";
import {
  Alert,
  Button,
  Card,
  Flex,
  Form,
  Input,
  Select,
  Space,
  Spin,
  Switch,
  Typography,
  Upload,
} from "antd";
import { SaveOutlined, UploadOutlined, DeleteOutlined } from "@ant-design/icons";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import UomSelect from "@components/UomSelect";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  useGetDeliveryChallanSettingsQuery,
  useUpdateDeliveryChallanSettingsMutation,
  useUploadDeliveryChallanSettingsImageMutation,
  useRemoveDeliveryChallanSettingsImageMutation,
} from "@redux/api/deliveryChallanApi";
import {
  DC_DEFAULT_ACKNOWLEDGMENT,
  DC_REMARK_OPTIONS,
} from "../deliveryChallanUtils";

const { Text, Paragraph } = Typography;
const { TextArea } = Input;
const BRAND = "#701a40";

export default function DeliveryChallanSettings({ embedded = false }) {
  const notify = useNotifier();
  const { can } = useModulePermission();
  const canEdit = can(MODULE.DELIVERY_CHALLANS, "edit");
  const [form] = Form.useForm();

  const { data: response, isFetching } = useGetDeliveryChallanSettingsQuery();
  const [saveSettings, { isLoading: saving }] =
    useUpdateDeliveryChallanSettingsMutation();
  const [uploadImage, { isLoading: uploading }] =
    useUploadDeliveryChallanSettingsImageMutation();
  const [removeImage, { isLoading: removing }] =
    useRemoveDeliveryChallanSettingsImageMutation();
  const settings = response?.data;

  useEffect(() => {
    if (!settings) return;
    form.setFieldsValue({
      defaultRemark: settings.defaultRemark || "REGULAR_SALES",
      defaultAddWarranty: Boolean(settings.defaultAddWarranty),
      defaultUom: settings.defaultUom || "No.",
      defaultTransportMode: settings.defaultTransportMode,
      acknowledgmentText:
        settings.acknowledgmentText || DC_DEFAULT_ACKNOWLEDGMENT,
      defaultSignatoryName: settings.defaultSignatoryName,
    });
  }, [settings, form]);

  const onSave = async (values) => {
    try {
      await saveSettings({
        defaultRemark: values.defaultRemark,
        defaultAddWarranty: Boolean(values.defaultAddWarranty),
        defaultUom: values.defaultUom || "No.",
        defaultTransportMode: values.defaultTransportMode || null,
        acknowledgmentText: values.acknowledgmentText || null,
        defaultSignatoryName: values.defaultSignatoryName || null,
      }).unwrap();
      notify("success", { message: "Delivery Challan settings saved" });
    } catch (err) {
      notify("error", {
        message: "Could not save settings",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const onUpload = async (slot, file) => {
    try {
      await uploadImage({ slot, file }).unwrap();
      notify("success", {
        message: slot === "letterhead" ? "Letterhead saved" : "Signatory photo saved",
      });
    } catch (err) {
      notify("error", {
        message: "Upload failed",
        description: Helpers.errorHandler(err),
      });
    }
    return false;
  };

  const onRemove = async (slot) => {
    try {
      await removeImage(slot).unwrap();
      notify("success", { message: "Image removed" });
    } catch (err) {
      notify("error", {
        message: "Could not remove image",
        description: Helpers.errorHandler(err),
      });
    }
  };

  const formBody = (
    <Spin spinning={isFetching}>
      <Space direction="vertical" size="middle" style={{ width: "100%", maxWidth: 720 }}>
        <Alert
          type="info"
          showIcon
          message="These defaults apply to new Delivery Challans and the PDF footer."
          description="If no Delivery Challan letterhead is uploaded, the Quotes letterhead is used on the PDF."
        />
        <Form
          form={form}
          layout="vertical"
          onFinish={onSave}
          disabled={!canEdit}
        >
          <Card title="Defaults for new challans" size="small">
            <Form.Item name="defaultRemark" label="Default remark">
              <Select options={DC_REMARK_OPTIONS} />
            </Form.Item>
            <Form.Item name="defaultUom" label="Default UOM">
              <UomSelect />
            </Form.Item>
            <Form.Item name="defaultTransportMode" label="Default courier / transport">
              <Input placeholder="e.g. Bluedart" />
            </Form.Item>
            <Form.Item
              name="defaultAddWarranty"
              label="Add warranty on dispatch by default"
              valuePropName="checked"
            >
              <Switch />
            </Form.Item>
          </Card>

          <Card title="PDF" size="small" style={{ marginTop: 12 }}>
            <Form.Item
              name="acknowledgmentText"
              label="Goods received text"
              extra="Printed above the signature boxes."
            >
              <TextArea rows={2} />
            </Form.Item>
            <Paragraph type="secondary" style={{ marginBottom: 8 }}>
              Optional letterhead for Delivery Challan PDFs. Leave empty to use the
              Quotes letterhead.
            </Paragraph>
            <Space>
              <Upload
                accept="image/png,image/jpeg,image/webp"
                showUploadList={false}
                beforeUpload={(file) => {
                  void onUpload("letterhead", file);
                  return false;
                }}
                disabled={!canEdit || uploading}
              >
                <Button icon={<UploadOutlined />} loading={uploading}>
                  Upload letterhead
                </Button>
              </Upload>
              {settings?.letterheadPath ? (
                <Button
                  icon={<DeleteOutlined />}
                  danger
                  loading={removing}
                  disabled={!canEdit}
                  onClick={() => onRemove("letterhead")}
                >
                  Remove letterhead
                </Button>
              ) : null}
            </Space>
            {settings?.letterheadPath ? (
              <div>
                <Text type="secondary">A Delivery Challan letterhead is saved.</Text>
              </div>
            ) : null}
          </Card>

          <Card title="Default authorised signatory" size="small" style={{ marginTop: 12 }}>
            <Paragraph type="secondary" style={{ marginBottom: 12 }}>
              Used on every Delivery Challan PDF. Upload a digital photo here — it is
              not set on create/edit.
            </Paragraph>
            <Form.Item
              name="defaultSignatoryName"
              label="Name"
            >
              <Input placeholder="Authorised signatory name" />
            </Form.Item>
            <Space>
              <Upload
                accept="image/png,image/jpeg,image/webp"
                showUploadList={false}
                beforeUpload={(file) => {
                  void onUpload("signatory", file);
                  return false;
                }}
                disabled={!canEdit || uploading}
              >
                <Button icon={<UploadOutlined />} loading={uploading}>
                  Upload default photo
                </Button>
              </Upload>
              {settings?.defaultSignatoryImagePath ? (
                <Button
                  icon={<DeleteOutlined />}
                  danger
                  loading={removing}
                  disabled={!canEdit}
                  onClick={() => onRemove("signatory")}
                >
                  Remove photo
                </Button>
              ) : null}
            </Space>
            {settings?.defaultSignatoryImagePath ? (
              <div>
                <Text type="secondary">Default digital photo is saved and used on PDFs.</Text>
              </div>
            ) : (
              <Paragraph type="secondary" style={{ marginTop: 8 }}>
                Upload a photo to show under Authorised Signatory on the PDF.
              </Paragraph>
            )}
          </Card>

          {canEdit ? (
            <Form.Item style={{ marginTop: 16 }}>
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
            <Text type="secondary">You can view these settings but not edit them.</Text>
          )}
        </Form>
      </Space>
    </Spin>
  );

  if (embedded) {
    return <Flex vertical gap={12}>{formBody}</Flex>;
  }

  return (
    <AppLayout>
      <PageShell
        title="Delivery Challan settings"
        subtitle="Letterhead, remarks, warranty, and authorised signatory defaults"
        roleTag="Setup"
        backPath="/super-admin/delivery-challans"
      >
        {formBody}
      </PageShell>
    </AppLayout>
  );
}
