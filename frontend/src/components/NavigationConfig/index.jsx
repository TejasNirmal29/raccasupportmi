import React from "react";
import {
  PlusCircleOutlined,
  PhoneOutlined,
  TeamOutlined,
  ShopOutlined,
  SolutionOutlined,
  SafetyCertificateOutlined,
  BarChartOutlined,
  BellOutlined,
  CheckCircleOutlined,
  AppstoreOutlined,
  AuditOutlined,
  UserOutlined,
} from "@ant-design/icons";

export const NAV_CONFIG = {
  superadmin: {
    label: "Super Admin Portal",
    accentColor: "#1e1b4b",
    homePath: "/super-admin/home",
    items: [
      {
        key: "add-call",
        label: "Add Call",
        icon: <PlusCircleOutlined />,
        path: "/super-admin/all-calls/add-call",
        color: "#701a40",
      },
      {
        key: "all-calls",
        label: "All Calls",
        icon: <PhoneOutlined />,
        path: "/super-admin/all-calls",
        color: "#2563eb",
      },
      {
        key: "customers",
        label: "Customers",
        icon: <TeamOutlined />,
        path: "/super-admin/customers",
        color: "#059669",
      },
      {
        key: "technicians",
        label: "Technicians",
        icon: <TeamOutlined />,
        path: "/super-admin/technicians",
        color: "#d97706",
      },
      {
        key: "warranty",
        label: "Warranty",
        icon: <SafetyCertificateOutlined />, // better suited icon
        path: "/super-admin/warranty",
        color: "#16a34a",
      },
      {
        key: "expenses",
        label: "Expenses",
        icon: <ShopOutlined />,
        path: "/super-admin/expenses",
        color: "#db2777",
      },
      {
        key: "reminders",
        label: "Reminders",
        icon: <BellOutlined />,
        path: "/super-admin/reminders",
        color: "#ef4444",
      },
      {
        key: "categories",
        label: "Categories",
        icon: <AppstoreOutlined />,
        path: "/super-admin/categories",
        color: "#312e81",
      },

      // {
      //   key: "enquiry",
      //   label: "Sale Enquiry",
      //   icon: <SolutionOutlined />,
      //   path: "/super-admin/enquiry",
      //   color: "#7c3aed",
      // },
      {
        key: "performance",
        label: "Performance",
        icon: <BarChartOutlined />,
        path: "/super-admin/performance",
        color: "#db2777",
      },

      {
        key: "super-admin",
        label: "Super Admin",
        icon: <TeamOutlined />,
        path: "/super-admin/admins",
        color: "#1e1b4b",
      },
      {
        key: "audit-trail",
        label: "Audit Trail",
        icon: <AuditOutlined />,
        path: "/super-admin/audit-trail",
        color: "#7c3aed",
        systemAdminOnly: true,
      },
    ],
  },

  technician: {
    label: "Technician Portal",
    accentColor: "#701a40",
    homePath: "/technician/home",
    items: [
      {
        key: "add-call",
        label: "Add Call",
        icon: <PlusCircleOutlined />,
        path: "/technician/all-calls/add-call",
        color: "#701a40",
      },
      {
        key: "all-calls",
        label: "All Calls",
        icon: <PhoneOutlined />,
        path: "/technician/all-calls",
        color: "#2563eb",
      },
      {
        key: "reminders",
        label: "Reminders",
        icon: <BellOutlined />,
        path: "/technician/reminders",
        color: "#ef4444",
      },
      {
        key: "performance",
        label: "Performance",
        icon: <BarChartOutlined />,
        path: "/technician/performance",
        color: "#059669",
      },
      {
        path: "/technician/expenses",
        key: "expenses",
        label: "Expenses",
        icon: <ShopOutlined />,
        color: "#db2777",
      },
      {
        key: "end-of-day",
        label: "End of Day",
        icon: <CheckCircleOutlined />,
        color: "#10b981",
      },
    ],
  },
};
