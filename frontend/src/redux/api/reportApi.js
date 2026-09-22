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

    // GET /reports/attendance — branch-scoped clock logs
    getAttendance: builder.query({
      query: (params = {}) => ({ url: "/reports/attendance", params }),
      providesTags: ["Attendance"],
    }),

    // GET /reports/attendance/team-options — branch-scoped Super Admin + Technician picker
    getAttendanceTeamOptions: builder.query({
      query: (params = {}) => ({
        url: "/reports/attendance/team-options",
        params,
      }),
      providesTags: ["Attendance"],
    }),

    // PATCH /reports/attendance/:id — correct clock times (edit permission)
    updateAttendance: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/reports/attendance/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Attendance"],
    }),

    // GET /reports/performance-cockpit — org-chart KPI snapshot
    getPerformanceCockpit: builder.query({
      query: (params = {}) => ({
        url: "/reports/performance-cockpit",
        params,
      }),
      providesTags: ["PerformanceCockpit"],
    }),
  }),
});

export const {
  useGetOverviewQuery,
  useGetTechReportQuery,
  useGetCustomerReportQuery,
  useGetMyReportQuery,
  useGetAttendanceQuery,
  useGetAttendanceTeamOptionsQuery,
  useUpdateAttendanceMutation,
  useGetPerformanceCockpitQuery,
} = reportsApi;
