import React from "react";
import { Flex } from "antd";
import { useSelector } from "react-redux";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import MfaSettingsCard from "@components/MfaSettingsCard";

export default function MfaSettings() {
  const user = useSelector((s) => s.auth?.user);
  const backPath =
    user?.role === "TECHNICIAN"
      ? "/technician/settings"
      : "/super-admin/settings";

  return (
    <AppLayout>
      <PageShell
        title="Authenticator MFA"
        subtitle="Turn on two-factor authentication and manage backup codes"
        backPath={backPath}
      >
        <Flex justify="center" style={{ padding: "16px", width: "100%" }}>
          <div style={{ width: "100%", maxWidth: 520 }}>
            <MfaSettingsCard />
          </div>
        </Flex>
      </PageShell>
    </AppLayout>
  );
}
