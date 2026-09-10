import { baseApi } from "@redux/api/baseApi";

export const leadApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPublicLeadForm: builder.query({
      query: ({ campaign, platform }) => ({
        url: `/leads/public/${campaign}/${platform}`,
        method: "GET",
      }),
    }),

    submitPublicLead: builder.mutation({
      query: ({ campaign, platform, body }) => ({
        url: `/leads/public/${campaign}/${platform}`,
        method: "POST",
        body,
      }),
    }),

    listLeads: builder.query({
      query: (params) => ({ url: "/leads", method: "GET", params }),
      providesTags: [{ type: "Leads", id: "LIST" }],
    }),

    getLead: builder.query({
      query: (id) => ({ url: `/leads/${id}`, method: "GET" }),
      providesTags: (_r, _e, id) => [{ type: "Leads", id }],
    }),

    createLead: builder.mutation({
      query: (body) => ({ url: "/leads", method: "POST", body }),
      invalidatesTags: [{ type: "Leads", id: "LIST" }],
    }),

    updateLead: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/leads/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Leads", id: "LIST" },
        { type: "Leads", id },
      ],
    }),

    assignLead: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/leads/${id}/assign`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: "Leads", id: "LIST" },
        { type: "Leads", id },
      ],
    }),

    deleteLead: builder.mutation({
      query: (id) => ({ url: `/leads/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Leads", id: "LIST" }],
    }),

    listLeadPlatforms: builder.query({
      query: () => ({ url: "/leads/platforms", method: "GET" }),
    }),

    listLeadCampaigns: builder.query({
      query: (params) => ({
        url: "/leads/campaigns",
        method: "GET",
        params,
      }),
      providesTags: [{ type: "LeadCampaigns", id: "LIST" }],
    }),

    createLeadCampaign: builder.mutation({
      query: (body) => ({ url: "/leads/campaigns", method: "POST", body }),
      invalidatesTags: [{ type: "LeadCampaigns", id: "LIST" }],
    }),

    updateLeadCampaign: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/leads/campaigns/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "LeadCampaigns", id: "LIST" }],
    }),
  }),
});

export const {
  useGetPublicLeadFormQuery,
  useSubmitPublicLeadMutation,
  useListLeadsQuery,
  useGetLeadQuery,
  useCreateLeadMutation,
  useUpdateLeadMutation,
  useAssignLeadMutation,
  useDeleteLeadMutation,
  useListLeadPlatformsQuery,
  useListLeadCampaignsQuery,
  useCreateLeadCampaignMutation,
  useUpdateLeadCampaignMutation,
} = leadApi;
