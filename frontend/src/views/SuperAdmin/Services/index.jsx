// src/pages/super-admin/catalog/CatalogPage.jsx
import React, { Suspense, useState } from "react";
import { Tabs, Spin } from "antd";
import AppLayout from "@layouts/index";
import PageShell from "@layouts/PageShell";
import { lazyPage } from "@navigation/lazyPage";

// Tab 1 — eager (visible on first render, no lazy penalty)
import ProductCategoriesTab from "./tabs/ProductCategoriesTab";

// Tabs 2–4 — lazy: each is its own file now, clean default export
const IssueTypesTab = lazyPage(
  () => import("./tabs/IssueTypesTab"),
  "IssueTypesTab",
);
const JobTypesTab = lazyPage(
  () => import("./tabs/JobTypesTab"),
  "JobTypesTab",
);
const CustomerCategoriesTab = lazyPage(
  () => import("./tabs/CustomerCategoriesTab"),
  "CustomerCategoriesTab",
);
const CustomerTypesTab = lazyPage(
  () => import("./tabs/CustomerTypesTab"),
  "CustomerTypesTab",
);

function LazyTab({ children }) {
  return (
    <Suspense
      fallback={
        <div style={{ padding: "60px 0", textAlign: "center" }}>
          <Spin size="default" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

const TAB_ITEMS = [
  {
    key: "productCategories",
    label: <span>Product Categories</span>,
    children: <ProductCategoriesTab />,
  },
  {
    key: "issueTypes",
    label: <span>Issue Types</span>,
    children: (
      <LazyTab>
        <IssueTypesTab />
      </LazyTab>
    ),
  },
  {
    key: "jobTypes",
    label: <span>Job Types</span>,
    children: (
      <LazyTab>
        <JobTypesTab />
      </LazyTab>
    ),
  },
  {
    key: "customerCategories",
    label: <span>Customer Categories</span>,
    children: (
      <LazyTab>
        <CustomerCategoriesTab />
      </LazyTab>
    ),
  },
  {
    key: "customerTypes",
    label: <span>Customer Types</span>,
    children: (
      <LazyTab>
        <CustomerTypesTab />
      </LazyTab>
    ),
  },
];

export default function CatalogPage({ embedded = false }) {
  const [activeTab, setActiveTab] = useState("productCategories");

  const body = (
    <Tabs
      activeKey={activeTab}
      onChange={setActiveTab}
      type="line"
      size="middle"
      items={TAB_ITEMS}
      destroyInactiveTabPane={false}
      style={{
        background: "#fff",
        borderRadius: 12,
        padding: embedded ? "0 0 8px" : "0 16px 16px",
      }}
      tabBarStyle={{ marginBottom: 20, paddingTop: 4 }}
    />
  );

  if (embedded) return body;

  return (
    <AppLayout>
      <PageShell
        title="Categories"
        subtitle="Manage product categories, issue types, job types, and customer categories"
        backPath="/super-admin/home"
      >
        {body}
      </PageShell>
    </AppLayout>
  );
}
