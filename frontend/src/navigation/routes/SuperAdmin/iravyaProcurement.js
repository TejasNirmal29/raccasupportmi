import { lazyPage as lazy } from "../../lazyPage.js";
import { MODULE } from "@hooks/useModulePermission";

export default [
  {
    path: "/super-admin/iravya-procurement",
    component: lazy(() => import("@views/SuperAdmin/IravyaProcurement/List")),
    protected: true,
    module: MODULE.IRAVYA_PROCUREMENT,
    moduleAction: "view",
  },
  {
    path: "/technician/iravya-procurement",
    component: lazy(() => import("@views/SuperAdmin/IravyaProcurement/List")),
    protected: true,
    module: MODULE.IRAVYA_PROCUREMENT,
    moduleAction: "view",
  },
  {
    path: "/super-admin/iravya-procurement/:id",
    component: lazy(() => import("@views/SuperAdmin/IravyaProcurement/Detail")),
    protected: true,
    module: MODULE.IRAVYA_PROCUREMENT,
    moduleAction: "view",
  },
  {
    path: "/technician/iravya-procurement/:id",
    component: lazy(() => import("@views/SuperAdmin/IravyaProcurement/Detail")),
    protected: true,
    module: MODULE.IRAVYA_PROCUREMENT,
    moduleAction: "view",
  },
];
