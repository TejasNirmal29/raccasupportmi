import React from "react";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import SettingsHub, {
  SUPER_ADMIN_SETTINGS_GROUPS,
} from "@components/SettingsHub";
import useModulePermission from "@hooks/useModulePermission";

const BRAND = "#1a3a70";

export default function SuperAdminSettings() {
  const { can, isSystemAdmin } = useModulePermission();

  return (
    <AppLayout>
      <PageShell
        title="Settings"
        subtitle="Select a module to view and edit its settings"
        roleTag="Setup"
        backPath="/super-admin/home"
      >
        <SettingsHub
          groups={SUPER_ADMIN_SETTINGS_GROUPS}
          brand={BRAND}
          can={can}
          isSystemAdmin={isSystemAdmin}
        />
      </PageShell>
    </AppLayout>
  );
}
