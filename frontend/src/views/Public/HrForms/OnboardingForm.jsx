import React, { useState } from "react";
import { Button, DatePicker, Form, Input, Result } from "antd";
import { useParams } from "react-router-dom";
import dayjs from "dayjs";
import FormShell from "./FormShell";
import {
  useGetPublicHrFormQuery,
  useSubmitOnboardingFormMutation,
} from "@redux/api/hrFormApi";
import Helpers from "@helpers/common";

export default function OnboardingForm() {
  const { token } = useParams();
  const [done, setDone] = useState(false);
  const [form] = Form.useForm();
  const { data, isFetching, error } = useGetPublicHrFormQuery(
    {
      kind: "onboarding",
      token,
    },
    { skip: !token },
  );
  const [submit, { isLoading }] = useSubmitOnboardingFormMutation();
  const meta = data?.data;

  const onFinish = async (values) => {
    try {
      await submit({
        token,
        fullName: values.fullName?.trim(),
        city: values.city?.trim(),
        phone: values.phone?.trim(),
        email: values.email?.trim().toLowerCase(),
        panNumber: values.panNumber?.trim().toUpperCase() || undefined,
        address: values.address?.trim() || undefined,
        joinDate: values.joinDate
          ? dayjs(values.joinDate).format("YYYY-MM-DD")
          : undefined,
        dob: values.dob ? dayjs(values.dob).format("YYYY-MM-DD") : undefined,
      }).unwrap();
      setDone(true);
    } catch (err) {
      form.setFields([
        {
          name: "email",
          errors: [Helpers.errorHandler(err)],
        },
      ]);
    }
  };

  if (done) {
    return (
      <FormShell title="Thank you">
        <Result
          status="success"
          title="Onboarding form received"
          subTitle="HR will review your details and share portal login credentials."
        />
      </FormShell>
    );
  }

  return (
    <FormShell
      title={meta?.title || "Employee onboarding"}
      subtitle={meta?.subtitle}
      loading={isFetching}
      error={
        !token
          ? "This onboarding link is invalid or no longer active."
          : error
            ? Helpers.errorHandler(error) ||
              "This onboarding link is invalid or no longer active."
            : null
      }
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        requiredMark={false}
        initialValues={{ joinDate: dayjs() }}
      >
        <Form.Item
          name="fullName"
          label="Full name"
          rules={[
            { required: true, message: "Enter your full name" },
            { min: 2, message: "Name must be at least 2 characters" },
          ]}
        >
          <Input placeholder="Your full name" />
        </Form.Item>
        <Form.Item
          name="city"
          label="City"
          rules={[{ required: true, message: "City is required" }]}
        >
          <Input placeholder="Pune" />
        </Form.Item>
        <Form.Item
          name="phone"
          label="Mobile number"
          rules={[
            { required: true, message: "Mobile number is required" },
            { pattern: /^[6-9]\d{9}$/, message: "Invalid Indian mobile number" },
          ]}
        >
          <Input addonBefore="+91" maxLength={10} placeholder="9876543210" />
        </Form.Item>
        <Form.Item
          name="email"
          label="Email"
          rules={[
            { required: true, message: "Email is required" },
            { type: "email", message: "Invalid email format" },
          ]}
        >
          <Input placeholder="name@example.com" />
        </Form.Item>
        <Form.Item name="joinDate" label="Expected joining date">
          <DatePicker style={{ width: "100%" }} format="DD-MM-YYYY" />
        </Form.Item>
        <Form.Item name="dob" label="Date of birth">
          <DatePicker style={{ width: "100%" }} format="DD-MM-YYYY" />
        </Form.Item>
        <Form.Item
          name="panNumber"
          label="PAN"
          rules={[
            {
              pattern: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i,
              message: "Invalid PAN format",
            },
          ]}
        >
          <Input
            maxLength={10}
            placeholder="ABCDE1234F"
            style={{ textTransform: "uppercase" }}
          />
        </Form.Item>
        <Form.Item name="address" label="Address">
          <Input.TextArea rows={3} placeholder="Residential address" />
        </Form.Item>
        <Button
          type="primary"
          htmlType="submit"
          loading={isLoading}
          block
          style={{ background: "#1E88E5", border: "none", height: 42 }}
        >
          Submit onboarding form
        </Button>
      </Form>
    </FormShell>
  );
}
