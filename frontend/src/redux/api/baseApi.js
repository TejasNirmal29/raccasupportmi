import { createApi } from "@reduxjs/toolkit/query/react";
import https from "@services/https";
import Helpers from "@helpers/common";

const axiosBaseQuery =
  ({ baseUrl } = { baseUrl: "" }) =>
  async (args) => {
    try {
      const request = typeof args === "string" ? { url: args } : args;
      const {
        url,
        method = "GET",
        data,
        body,
        params,
        headers,
        responseType,
      } = request;

      const result = await https({
        url: baseUrl + url,
        method,
        data: data ?? body,
        params,
        headers,
        responseType,
      });
      return { data: result };
    } catch (err) {
      return { error: err };
    }
  };

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: axiosBaseQuery(),
  tagTypes: [
    "User",
    "ServiceCalls",
    "Admins",
    "Services",
    "Branches",
    "Expenses",
    "Reminders",
    "UnreadCount",
    "NotificationCount",
    "Notifications",
    "AuditLogs",
    "Quotations",
    "ProductSourcingNotes",
    "QuotationSettings",
    "Warranty",
    "InventoryItems",
    "InventorySerials",
    "Vendors",
    "PurchaseOrders",
    "PurchaseEnquiries",
    "IravyaProcurement",
    "CustomerPos",
    "DeliveryChallans",
    "DeliveryChallanSettings",
    "Leave",
    "Departments",
    "OrgRoles",
    "Technicians",
    "Tickets",
    "HrForms",
    "Leads",
    "LeadCampaigns",
    "Attendance",
    "Overview",
    "TechReport",
    "CustomerReport",
    "MyReport",
    "PerformanceCockpit",
  ],
  endpoints: () => ({}),
});
