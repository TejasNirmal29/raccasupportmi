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
      console.log(err, "baseapi");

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
    "Reminders",
    "UnreadCount",
    "AuditLogs",
    "Quotations",
    "QuotationSettings",
    "Warranty",
  ],
  endpoints: () => ({}),
});
