import React, { useMemo, useState } from "react";
import {
  Form,
  Input,
  Button,
  Card,
  Row,
  Col,
  DatePicker,
  Select,
  Space,
  Upload,
  Typography,
} from "antd";
import { UploadOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import dayjs from "dayjs";
import { useDebounce } from "use-debounce";

import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import { useNotifier } from "@components/NotificationProvider";
import Helpers from "@helpers/common";
import { useBranch } from "@contexts/BranchContext";
import { useCreateCustomerPoMutation } from "@redux/api/customerPoApi";
import { useListQuotationsQuery } from "@redux/api/quotationApi";

const { Text } = Typography;
const BRAND = "#9333ea";

export default function CustomerPoCreate() {
  const navigate = useNavigate();
  const notify = useNotifier();
  const [form] = Form.useForm();
  const { createBranchId } = useBranch();
  const [quoteSearch, setQuoteSearch] = useState("");
  const [debouncedQuoteSearch] = useDebounce(quoteSearch, 400);

  const [createPo, { isLoading }] = useCreateCustomerPoMutation();

  const { data: quotesRes } = useListQuotationsQuery({
    page: 1,
    limit: 25,
    search: debouncedQuoteSearch || undefined,
    branchId: createBranchId || undefined,
  });

  const quoteOptions = useMemo(
    () =>
      (quotesRes?.data?.data ?? []).map((q) => ({
        value: q.id,
        label: `${q.quoteNo}${q.customer?.companyName ? ` · ${q.customer.companyName}` : ""}`,
      })),
    [quotesRes],
  );

  const onFinish = async (values) => {
    try {
      const file = values.file?.[0]?.originFileObj;
      const payload = {
        poNumber: values.poNumber.trim(),
        customerId: values.customerId,
        quotationId: values.quotationId || null,
        receivedDate: values.receivedDate.format("YYYY-MM-DD"),
        notes: values.notes?.trim() || null,
        ...(file ? { file } : {}),
        ...(createBranchId ? { branchId: createBranchId } : {}),
      };

      const created = await createPo(payload).unwrap();
      notify("success", { message: "Customer PO registered" });
      const newId = created?.data?.id;
      navigate(
        newId ? `/super-admin/customer-pos/${newId}` : "/super-admin/customer-pos",
      );
    } catch (err) {
      notify("error", {
        message: "Create failed",
        description: Helpers.errorHandler(err),
      });
    }
  };

  return (
    <AppLayout>
      <PageShell
        title="Register Customer PO"
        subtitle="Link a customer purchase order to a quotation"
        roleTag="Sales"
        backPath="/super-admin/customer-pos"
      >
        <Card style={{ borderRadius: 12 }}>
          <Form
            form={form}
            layout="vertical"
            onFinish={onFinish}
            initialValues={{ receivedDate: dayjs() }}
          >
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="poNumber"
                  label="Customer PO Number"
                  rules={[{ required: true, message: "Enter PO number" }]}
                >
                  <Input placeholder="e.g. CUST-PO-1042" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="receivedDate"
                  label="Received Date"
                  rules={[{ required: true }]}
                >
                  <DatePicker style={{ width: "100%" }} format="DD-MMM-YYYY" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="customerId"
                  label="Customer"
                  rules={[{ required: true, message: "Select customer" }]}
                >
                  <CustomerSearchSelect />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="quotationId" label="Link Quotation">
                  <Select
                    allowClear
                    showSearch
                    filterOption={false}
                    onSearch={setQuoteSearch}
                    options={quoteOptions}
                    placeholder="Search quotation…"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="file"
                  label="PO Document"
                  valuePropName="fileList"
                  getValueFromEvent={(e) =>
                    Array.isArray(e) ? e : e?.fileList?.slice(-1)
                  }
                  extra="PDF or image of the customer PO. Uploaded with the record on save."
                >
                  <Upload beforeUpload={() => false} maxCount={1}>
                    <Button icon={<UploadOutlined />}>Select file</Button>
                  </Upload>
                </Form.Item>
              </Col>
              <Col span={24}>
                <Form.Item name="notes" label="Notes">
                  <Input.TextArea rows={2} />
                </Form.Item>
              </Col>
            </Row>

            <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
              Linking a quotation marks the PO as linked on save when the API
              associates them.
            </Text>

            <Space>
              <Button
                type="primary"
                htmlType="submit"
                loading={isLoading}
                style={{ background: BRAND, borderColor: BRAND }}
              >
                Register PO
              </Button>
              <Button onClick={() => navigate(-1)}>Cancel</Button>
            </Space>
          </Form>
        </Card>
      </PageShell>
    </AppLayout>
  );
}
