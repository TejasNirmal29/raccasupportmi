import React, { useMemo } from "react";
import AppLayout from "@layouts/index";
import { HomePageShell } from "@layouts/HomePageShell";
import { NAV_CONFIG } from "@components/NavigationConfig";
import useModulePermission from "@hooks/useModulePermission";

export default function SuperAdminHome() {
  const config = NAV_CONFIG.superadmin;
  const { can, isSystemAdmin } = useModulePermission();

  const visibleItems = useMemo(() => {
    return config.items.filter((item) => {
      if (item.alwaysShow) return true;
      if (item.systemAdminOnly && !isSystemAdmin) return false;
      if (item.modulesAny?.length) {
        return item.modulesAny.some((entry) =>
          can(entry.module, entry.action || "view"),
        );
      }
      if (item.module && !can(item.module, item.moduleAction || "view")) {
        return false;
      }
      return true;
    });
  }, [config.items, isSystemAdmin, can]);

  return (
    <AppLayout>
      <HomePageShell items={visibleItems} role="superadmin" />
    </AppLayout>
  );
}
