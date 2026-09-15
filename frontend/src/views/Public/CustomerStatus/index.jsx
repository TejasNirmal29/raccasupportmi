import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  List,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import {
  ClockCircleOutlined,
  EnvironmentOutlined,
  PhoneOutlined,
  SendOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import StatusShell from "./StatusShell";
import {
  useCreateCustomerPublicTicketMutation,
  useGetPublicBranchOptionsQuery,
  useGetPublicProductCategoryOptionsQuery,
  useGetCustomerPublicStatusQuery,
} from "@redux/api/customerApi";

const { Text, Title } = Typography;

function ticketStatusMeta(status) {
  switch (status) {
    case "DONE":
      return { color: "green", label: "Resolved" };
    case "PARTIAL_DONE":
      return { color: "blue", label: "In progress" };
    default:
      return { color: "gold", label: "Pending" };
  }
}

export default function CustomerStatus() {
  const { slug } = useParams();
  const [form] = Form.useForm();
  const [createdTicketNo, setCreatedTicketNo] = useState(null);
  const [createError, setCreateError] = useState("");
  const { data, isFetching, error, refetch } = useGetCustomerPublicStatusQuery(slug, {
    skip: !slug,
  });
  const {
    data: productCategoryResponse,
    isFetching: areProductCategoriesFetching,
    isError: productCategoriesUnavailable,
  } = useGetPublicProductCategoryOptionsQuery(undefined, { skip: !slug });
  const {
    data: branchResponse,
    isFetching: areBranchesFetching,
    isError: branchesUnavailable,
  } = useGetPublicBranchOptionsQuery(undefined, { skip: !slug });
  const [createTicket, { isLoading: creatingTicket }] =
    useCreateCustomerPublicTicketMutation();

  const status = data?.data;
  const productCategoryOptions = productCategoryResponse?.data ?? [];
  const branchOptions = branchResponse?.data ?? [];
  const ticketFormUnavailable =
    productCategoriesUnavailable ||
    branchesUnavailable ||
    (!areProductCategoriesFetching && productCategoryOptions.length === 0) ||
    (!areBranchesFetching && branchOptions.length === 0);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${status?.companyName || "Service Status"} | Racca Infotech`;
    return () => {
      document.title = previousTitle;
    };
  }, [status?.companyName]);

  if (!slug) {
    return (
      <StatusShell title="Service Status">
        <Alert type="error" showIcon message="Invalid status link" />
      </StatusShell>
    );
  }

  if (error) {
    const errorMessage =
      error?.messages?.[0] ||
      error?.message ||
      error?.data?.message ||
      "This status link is unavailable or has expired.";
    return (
      <StatusShell title="Service Status">
        <Alert
          type="error"
          showIcon
          message="Link unavailable"
          description={errorMessage}
        />
      </StatusShell>
    );
  }

  if (isFetching && !data) {
    return <StatusShell title="Service Status" loading />;
  }

  if (!status) {
    return (
      <StatusShell title="Service Status">
        <Alert type="error" showIcon message="This status link is unavailable." />
      </StatusShell>
    );
  }

  const submitTicket = async (values) => {
    setCreateError("");
    try {
      const result = await createTicket({
        slug,
        ...values,
        serviceLocation: values.serviceLocation?.trim() || undefined,
        secondaryPhone: values.secondaryPhone?.trim() || undefined,
      }).unwrap();
      form.resetFields();
      setCreatedTicketNo(result?.data?.ticketNo || result?.ticketNo || null);
      void refetch().catch(() => undefined);
    } catch (submitError) {
      setCreateError(
        submitError?.data?.message ||
          submitError?.message ||
          "We could not send the request. Please try again.",
      );
    }
  };

  return (
    <StatusShell
      title={status.companyName || "Service Status"}
      subtitle="Service status for your Racca Infotech support account"
    >
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        {createdTicketNo ? (
          <Alert
            type="success"
            showIcon
            closable
            onClose={() => setCreatedTicketNo(null)}
            message="Support request sent"
            description={`Your ticket number is ${createdTicketNo}. It will appear below while it is unresolved.`}
          />
        ) : (
          <Alert
            type="info"
            showIcon
            message="Need help with a product or service?"
            description="Send us the issue and our support team will review it. You can track unresolved requests below."
          />
        )}

        <div>
          <Title level={4} style={{ margin: 0 }}>
            Create Support Ticket
          </Title>
          <Text type="secondary">
            Tell us what is happening. Our support team will review the request,
            set its priority, and assign the right person.
          </Text>
        </div>

        {ticketFormUnavailable ? (
          <Alert
            type="warning"
            showIcon
            message="Ticket form is temporarily unavailable"
            description="Service branches and product categories must be available before a support request can be submitted. Please try again shortly."
          />
        ) : null}

        <Form
          form={form}
          layout="vertical"
          onFinish={submitTicket}
          disabled={ticketFormUnavailable}
        >
          {createError ? (
            <Alert type="error" showIcon message={createError} style={{ marginBottom: 16 }} />
          ) : null}
          <Form.Item
            name="branchId"
            label="Preferred Service Branch"
            rules={[{ required: true, message: "Choose a service branch" }]}
          >
            <Select
              id="service-branch"
              placeholder="Choose the branch for this request"
              options={branchOptions.map((branch) => ({
                value: branch.id,
                label: branch.code ? `${branch.name} (${branch.code})` : branch.name,
              }))}
              loading={areBranchesFetching}
              notFoundContent="No service branches available"
            />
          </Form.Item>
          <Form.Item
            name="productCategoryId"
            label="Product Category"
            rules={[{ required: true, message: "Choose a product or service" }]}
          >
            <Select
              id="product-category"
              placeholder="Choose the affected product or service"
              options={productCategoryOptions.map((item) => ({
                value: item.id,
                label: item.name,
              }))}
              showSearch
              optionFilterProp="label"
              loading={areProductCategoriesFetching}
              notFoundContent="No product categories available"
            />
          </Form.Item>
          <Form.Item
            name="issueBrief"
            label="Issue Summary"
            rules={[
              { required: true, min: 5, message: "Add a short issue summary" },
            ]}
          >
            <Input id="issue-summary" placeholder="For example: Device is not powering on" maxLength={100} autoComplete="off" />
          </Form.Item>
          <Form.Item name="serviceLocation" label="Service Location">
            <Input
              prefix={<EnvironmentOutlined />}
              id="service-location"
              placeholder="Where should the technician provide service?"
              maxLength={200}
              autoComplete="street-address"
            />
          </Form.Item>
          <Form.Item
            name="description"
            label="Detailed Description"
            rules={[
              { required: true, message: "Add details about the issue" },
              { min: 15, message: "Add at least 15 characters" },
            ]}
          >
            <Input.TextArea
              rows={4}
              id="issue-description"
              maxLength={500}
              showCount
              placeholder="Include symptoms, timing, and anything you already tried"
            />
          </Form.Item>
          <Form.Item
            name="secondaryPhone"
            label="Alternate Contact Number (On Site)"
            rules={[
              {
                pattern: /^[6-9]\d{9}$/,
                message: "Enter a valid 10-digit mobile number",
              },
            ]}
          >
            <Input
              prefix={<PhoneOutlined />}
              id="secondary-phone"
              placeholder="Optional on-site contact number"
              maxLength={10}
              inputMode="numeric"
              autoComplete="tel"
            />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            icon={<SendOutlined />}
            loading={creatingTicket}
            disabled={ticketFormUnavailable}
            block
          >
            Send support request
          </Button>
        </Form>

        <div>
          <Title level={5} style={{ margin: 0 }}>
            Open Support Tickets ({status.ticketsCount})
          </Title>
          <Text type="secondary">
            {status.ticketsCount > status.tickets?.length
              ? "Latest 50 unresolved support requests"
              : "Unresolved support requests only"}
          </Text>
          <div style={{ marginTop: 8 }}>
            {status.tickets?.length ? (
              <List
                locale={{ emptyText: "No tickets yet" }}
                dataSource={status.tickets}
                pagination={{ pageSize: 5, hideOnSinglePage: true }}
                renderItem={(t) => {
                  const st = ticketStatusMeta(t.status);
                  return (
                    <List.Item
                      style={{ paddingLeft: 0, paddingRight: 0 }}
                    >
                      <List.Item.Meta
                        title={
                          <Space wrap>
                            <Text strong>{t.ticketNo}</Text>
                             <Tag color={st.color}>{st.label}</Tag>
                            {t.productCategoryName && (
                              <Tag color="geekblue">{t.productCategoryName}</Tag>
                            )}
                          </Space>
                        }
                        description={
                          <Space direction="vertical" size={2} style={{ width: "100%" }}>
                            <Text type="secondary">
                              <ClockCircleOutlined /> Opened{" "}
                              {dayjs(t.createdAt).format("DD MMM YYYY, h:mm A")}
                              {t.closedAt
                                ? ` · Closed ${dayjs(t.closedAt).format("DD MMM YYYY")}`
                                : ""}
                            </Text>
                          </Space>
                        }
                      />
                    </List.Item>
                  );
                }}
              />
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="No support tickets on record yet."
              />
            )}
          </div>
        </div>

        <Alert
          type="info"
          showIcon
          style={{ marginTop: 4 }}
          message="Need help?"
          description="For urgent service support, contact Racca Infotech directly or submit a new support ticket above."
        />
      </Space>
    </StatusShell>
  );
}
