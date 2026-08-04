import { baseApi } from "@redux/api/baseApi";

export const leaveApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listLeaveRequests: builder.query({
      query: (params) => ({ url: "/leave", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({ type: "Leave", id })),
              { type: "Leave", id: "LIST" },
            ]
          : [{ type: "Leave", id: "LIST" }],
    }),

    getLeaveRequestById: builder.query({
      query: (id) => ({ url: `/leave/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "Leave", id }],
    }),

    createLeaveRequest: builder.mutation({
      query: (body) => ({ url: "/leave", method: "POST", body }),
      invalidatesTags: [{ type: "Leave", id: "LIST" }],
    }),

    approveLeaveRequest: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/leave/${id}/approve`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Leave", id },
        { type: "Leave", id: "LIST" },
      ],
    }),

    rejectLeaveRequest: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/leave/${id}/reject`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "Leave", id },
        { type: "Leave", id: "LIST" },
      ],
    }),

    cancelLeaveRequest: builder.mutation({
      query: (id) => ({ url: `/leave/${id}/cancel`, method: "POST" }),
      invalidatesTags: (result, error, id) => [
        { type: "Leave", id },
        { type: "Leave", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useListLeaveRequestsQuery,
  useGetLeaveRequestByIdQuery,
  useCreateLeaveRequestMutation,
  useApproveLeaveRequestMutation,
  useRejectLeaveRequestMutation,
  useCancelLeaveRequestMutation,
} = leaveApi;
