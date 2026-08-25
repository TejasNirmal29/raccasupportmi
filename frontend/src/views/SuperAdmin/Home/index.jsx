import React, { useMemo } from "react";
import AppLayout from "@layouts/index";
import { HomePageShell } from "@layouts/HomePageShell";
import {
  NAV_CONFIG,
  isNavItemVisible,
} from "@components/NavigationConfig";
import useModulePermission from "@hooks/useModulePermission";

export default function SuperAdminHome() {
  const config = NAV_CONFIG.superadmin;
  const { can, isSystemAdmin } = useModulePermission();

  const categories = useMemo(() => {
    return (config.categories || [])
      .map((category) => ({
        ...category,
        items: category.items
          .filter((item) => isNavItemVisible(item, { can, isSystemAdmin }))
          .map((item) => ({
            ...item,
            categoryLabel: category.label,
          })),
      }))
      .filter((category) => category.items.length > 0);
  }, [config.categories, can, isSystemAdmin]);

  const visibleItems = useMemo(() => {
    return config.items.filter((item) =>
      isNavItemVisible(item, { can, isSystemAdmin }),
    );
  }, [config.items, isSystemAdmin, can]);

  return (
    <AppLayout>
      <HomePageShell
        items={visibleItems}
        categories={categories}
        role="superadmin"
      />
    </AppLayout>
  );
}
