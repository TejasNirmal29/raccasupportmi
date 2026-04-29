// src/redux/api/reportApi.js
import { baseApi } from "@redux/api/baseApi";

export const reportsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // GET /reports/overview — super admin cross-entity KPIs
    getOverview: builder.query({
      query: (params = {}) => ({ url: "/reports/overview", params }),
      // FIX: providesTags must be an array (RTK Query spec)
      providesTags: ["Overview"],
    }),

    // GET /reports/technicians — list or detail (super admin)
    getTechReport: builder.query({
      query: (params = {}) => ({ url: "/reports/technicians", params }),
      providesTags: ["TechReport"],
    }),

    // GET /reports/customers — list or detail (super admin)
    getCustomerReport: builder.query({
      query: (params = {}) => ({ url: "/reports/customers", params }),
      providesTags: ["CustomerReport"],
    }),

    // GET /reports/my-report — technician's own report (auth-scoped server-side)
    getMyReport: builder.query({
      query: (params = {}) => ({ url: "/reports/my-report", params }),
      providesTags: ["MyReport"],
    }),
  }),
});

export const {
  useGetOverviewQuery,
  useGetTechReportQuery,
  useGetCustomerReportQuery,
  useGetMyReportQuery,
} = reportsApi;
