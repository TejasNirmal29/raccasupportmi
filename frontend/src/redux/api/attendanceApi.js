import { baseApi } from "@redux/api/baseApi";

export const attendanceApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    getMyAttendanceToday: builder.query({
      query: () => ({ url: "/attendance/me/today", method: "GET" }),
      providesTags: [{ type: "Attendance", id: "TODAY" }],
    }),

    getMyAttendanceHistory: builder.query({
      query: (params = {}) => ({
        url: "/attendance/me",
        method: "GET",
        params,
      }),
      providesTags: [{ type: "Attendance", id: "HISTORY" }],
    }),

    morningClockIn: builder.mutation({
      query: (body) => ({
        url: "/attendance/me/morning-clock-in",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "Attendance", id: "TODAY" },
        { type: "Attendance", id: "HISTORY" },
        "Attendance",
      ],
    }),

    visitClockIn: builder.mutation({
      query: (body) => ({
        url: "/attendance/me/visit-clock-in",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "Attendance", id: "TODAY" },
        { type: "Attendance", id: "HISTORY" },
        "Attendance",
      ],
    }),

    eveningClockOut: builder.mutation({
      query: (body) => ({
        url: "/attendance/me/evening-clock-out",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "Attendance", id: "TODAY" },
        { type: "Attendance", id: "HISTORY" },
        "Attendance",
      ],
    }),

    getAttendanceSettings: builder.query({
      query: () => ({ url: "/attendance/settings", method: "GET" }),
      providesTags: [{ type: "Attendance", id: "SETTINGS" }],
    }),

    updateAttendanceSettings: builder.mutation({
      query: (body) => ({
        url: "/attendance/settings",
        method: "PATCH",
        body,
      }),
      invalidatesTags: [
        { type: "Attendance", id: "SETTINGS" },
        "Attendance",
      ],
    }),
  }),
});

export const {
  useGetMyAttendanceTodayQuery,
  useGetMyAttendanceHistoryQuery,
  useMorningClockInMutation,
  useVisitClockInMutation,
  useEveningClockOutMutation,
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
} = attendanceApi;
