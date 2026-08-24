import React, { useMemo } from "react";
import AppLayout from "@layouts/index";
import { HomePageShell } from "@layouts/HomePageShell";
import { NAV_CONFIG, isNavItemVisible } from "@components/NavigationConfig";
import useModulePermission from "@hooks/useModulePermission";

export default function SuperAdminHome() {
  const config = NAV_CONFIG.superadmin;
  const { can, isSystemAdmin } = useModulePermission();

  const visibleItems = useMemo(() => {
    return config.items.filter((item) =>
      isNavItemVisible(item, { can, isSystemAdmin }),
    );
  }, [config.items, isSystemAdmin, can]);

  return (
    <AppLayout>
      <HomePageShell items={visibleItems} role="superadmin" />
    </AppLayout>
  );
}
