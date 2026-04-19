// src/redux/api/ticketApi.ts
import { baseApi } from "@redux/api/baseApi";

export const ticketApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    createTicket: builder.mutation({
      query: (body) => ({ url: "/tickets", method: "POST", body }),
      invalidatesTags: ["Tickets"],
    }),
    listTickets: builder.query({
      query: (params) => ({ url: "/tickets", method: "GET", params }),
      providesTags: ["Tickets"],
    }),
    getTicket: builder.query({
      query: (id) => `/tickets/${id}`,
      providesTags: (result, error, id) => [{ type: "Tickets", id }],
    }),
    // src/redux/api/ticketApi.ts

    updateTicket: builder.mutation({
      query: ({ id, body }) => ({
        url: `/tickets/${id}`,
        method: "PATCH",
        body, // Standard JSON object
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    // 2. Update Status/Progress (Pending, Partial Done + Photos)
    updateTicketStatus: builder.mutation({
      query: ({ id, body }) => ({
        url: `/tickets/${id}/status`,
        method: "PATCH",
        body, // FormData object
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    assignTechnician: builder.mutation({
      query: ({ id, technicianId }) => ({
        url: `/tickets/${id}/assign`,
        method: "PATCH",
        body: { technicianId },
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),
    // src/redux/api/ticketApi.ts
    closeTicket: builder.mutation({
      query: ({ id, body }) => ({
        url: `/tickets/${id}/close`,
        method: "PATCH",
        body, // This will be the FormData object
        // Note: Do NOT set Content-Type header; the browser does it automatically for FormData
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),
    getTicketHistory: builder.query({
      query: (id) => `/tickets/${id}/history`,
      providesTags: (result, error, id) => [{ type: "Tickets", id }],
    }),
  }),
});

export const {
  useCreateTicketMutation,
  useListTicketsQuery,
  useGetTicketQuery,
  useUpdateTicketMutation,
  useUpdateTicketStatusMutation,
  useAssignTechnicianMutation,
  useCloseTicketMutation,
  useGetTicketHistoryQuery,
} = ticketApi;
