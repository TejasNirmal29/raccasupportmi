import React from "react";
import { Flex } from "antd";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import MfaSettingsCard from "@components/MfaSettingsCard";

export default function MfaSettings({ embedded = false }) {
  const user = useSelector((s) => s.auth?.user);
  const backPath =
    user?.role === "TECHNICIAN"
      ? "/technician/settings"
      : "/super-admin/settings";

  const body = (
    <Flex justify="center" style={{ padding: embedded ? 0 : "16px", width: "100%" }}>
      <div style={{ width: "100%", maxWidth: 520 }}>
        <MfaSettingsCard />
      </div>
    </Flex>
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title="Authenticator MFA"
        subtitle="Turn on two-factor authentication and manage backup codes"
        backPath={backPath}
      >
        {body}
      </PageShell>
    </AppLayout>
  );
}
