import React, { useEffect, useMemo } from "react";
import { Form, Select, DatePicker, Row, Col } from "antd";
import {
  UserOutlined,
  PhoneOutlined,
  MailOutlined,
  EnvironmentOutlined,
} from "@ant-design/icons";
import CustomerSearchSelect from "@components/CustomerSearchSelect";
import { customerContactPhone } from "@views/SuperAdmin/Customers/customerContact";
import useModulePermission, { MODULE } from "@hooks/useModulePermission";
import {
  getAllowedStatusOptions,
  QUOTATION_DATE_FORMAT,
  isValidUntilCurrentUtc,
  lastStatusBeforeExpire,
  pickExpiredReviveStatus,
} from "../quotationUtils";
import { applyCustomerBillingToForm } from "./QuotationAddressSection";
import { InfoChip, InfoChipGrid } from "./formUi";

export default function QuotationDetailsSection({
  form,
  branches = [],
  currentBranch = null,
  initialCustomer,
  selectedCustomer,
  onCustomerSelect,
  currentStatus = "DRAFT",
  statusDisabled = false,
  sentAt = null,
  statusHistory = null,
}) {
  const { can } = useModulePermission();
  const canCreateCustomer = can(MODULE.CUSTOMERS, "create");
  const status = Form.useWatch("status", form);
  const validUntil = Form.useWatch("validUntil", form);

  // When an expired quote's date is extended, mirror server auto-revive in the form.
  useEffect(() => {
    if (currentStatus !== "EXPIRED") return;
    if (status !== "EXPIRED") return;
    if (!isValidUntilCurrentUtc(validUntil)) return;
    const reviveTo = pickExpiredReviveStatus({
      lastFromStatusBeforeExpire: lastStatusBeforeExpire(statusHistory),
      sentAt,
    });
    form.setFieldValue("status", reviveTo);
  }, [currentStatus, status, validUntil, form, sentAt, statusHistory]);
  const customer = selectedCustomer || initialCustomer;
  const statusOptions = useMemo(
    () => getAllowedStatusOptions(status || currentStatus),
    [status, currentStatus],
  );

  const branchOptions = useMemo(() => {
    const byId = new Map(
      (branches || []).map((b) => [
        b.id,
        {
          value: b.id,
          label: b.code ? `${b.name} (${b.code})` : b.name,
        },
      ]),
    );
    if (currentBranch?.id && !byId.has(currentBranch.id)) {
      byId.set(currentBranch.id, {
        value: currentBranch.id,
        label: currentBranch.code
          ? `${currentBranch.name} (${currentBranch.code})`
          : currentBranch.name || currentBranch.id,
      });
    }
    return Array.from(byId.values());
  }, [branches, currentBranch]);

  const chips = useMemo(() => {
    if (!customer) return null;
    return (
      <InfoChipGrid>
        <InfoChip
          icon={<UserOutlined />}
          label="Company"
          value={customer.companyName}
        />
        <InfoChip
          icon={<PhoneOutlined />}
          label="Phone"
          value={customerContactPhone(customer)}
        />
        <InfoChip
          icon={<MailOutlined />}
          label="Email"
          value={customer.pocEmail || customer.email}
        />
        <InfoChip
          icon={<EnvironmentOutlined />}
          label="Address"
          value={[customer.address, customer.city].filter(Boolean).join(", ")}
        />
      </InfoChipGrid>
    );
  }, [customer]);

  return (
    <>
      <Row gutter={[16, 0]}>
        <Col xs={24} lg={12}>
          <Form.Item
            name="customerId"
            label="Bill-to customer"
            rules={[{ required: true, message: "Select a customer" }]}
            extra={
              canCreateCustomer
                ? "Search existing, or add a new customer if not found"
                : undefined
            }
          >
            <CustomerSearchSelect
              size="large"
              initialCustomer={initialCustomer}
              allowCreate={canCreateCustomer}
              onSelect={(customerId, nextCustomer) => {
                const currentId = form.getFieldValue("customerId");
                // Re-picking the same customer must not wipe customized billing.
                if (customerId !== currentId) {
                  applyCustomerBillingToForm(form, nextCustomer);
                }
                onCustomerSelect?.(customerId, nextCustomer);
              }}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Form.Item
            name="branchId"
            label="Branch"
            rules={[{ required: true, message: "Select a branch" }]}
            extra="You can move this quote to another branch anytime while it is editable"
          >
            <Select
              size="large"
              showSearch
              optionFilterProp="label"
              placeholder="Select branch"
              options={branchOptions}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8} lg={6}>
          <Form.Item
            name="status"
            label="Status"
            rules={[{ required: true, message: "Select a status" }]}
          >
            <Select
              size="large"
              options={statusOptions}
              disabled={statusDisabled}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8} lg={6}>
          <Form.Item
            name="issueDate"
            label="Issue date"
            rules={[{ required: true, message: "Select an issue date" }]}
          >
            <DatePicker
              size="large"
              style={{ width: "100%" }}
              format={QUOTATION_DATE_FORMAT}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8} lg={6}>
          <Form.Item
            name="validUntil"
            label="Valid until"
            dependencies={["issueDate"]}
            rules={[
              { required: true, message: "Select valid-until date" },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  const issue = getFieldValue("issueDate");
                  if (!value || !issue) return Promise.resolve();
                  if (value.startOf("day").isBefore(issue.startOf("day"))) {
                    return Promise.reject(
                      new Error("Valid until must be on or after issue date"),
                    );
                  }
                  return Promise.resolve();
                },
              }),
            ]}
          >
            <DatePicker
              size="large"
              style={{ width: "100%" }}
              format={QUOTATION_DATE_FORMAT}
            />
          </Form.Item>
        </Col>
      </Row>
      {chips}
    </>
  );
}
