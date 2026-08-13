import React from "react";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import SettingsHub, {
  TECHNICIAN_SETTINGS_GROUPS,
} from "@components/SettingsHub";
import useModulePermission from "@hooks/useModulePermission";

const BRAND = "#0f766e";

export default function TechnicianSettings() {
  const { can, isSystemAdmin } = useModulePermission();

  return (
    <AppLayout>
      <PageShell
        title="Settings"
        subtitle="Select a module to view and edit its settings"
        backPath="/technician/home"
      >
        <SettingsHub
          groups={TECHNICIAN_SETTINGS_GROUPS}
          brand={BRAND}
          can={can}
          isSystemAdmin={isSystemAdmin}
        />
      </PageShell>
    </AppLayout>
  );
}
