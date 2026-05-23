// src/redux/api/ticketApi.js
import { baseApi } from "@redux/api/baseApi";

export const ticketApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ── Create ─────────────────────────────────────────────────────────────────
    // POST /tickets  (SUPER_ADMIN + TECHNICIAN)
    createTicket: builder.mutation({
      query: (body) => ({ url: "/tickets", method: "POST", body }),
      invalidatesTags: ["Tickets"],
    }),

    // ── List ───────────────────────────────────────────────────────────────────
    // GET /tickets  (SUPER_ADMIN → all | TECHNICIAN → own)
    listTickets: builder.query({
      query: (params) => ({ url: "/tickets", method: "GET", params }),
      providesTags: ["Tickets"],
    }),

    // ── Detail ─────────────────────────────────────────────────────────────────
    // GET /tickets/:id
    getTicket: builder.query({
      query: (id) => `/tickets/${id}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, id) => [{ type: "Tickets", id }],
    }),

    // ── Status history ─────────────────────────────────────────────────────────
    // GET /tickets/:id/history
    getTicketHistory: builder.query({
      query: (id) => `/tickets/${id}/history`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, id) => [
        { type: "Tickets", id, suffix: "history" },
      ],
    }),

    // ── Update fields (SUPER_ADMIN only) ───────────────────────────────────────
    // PATCH /tickets/:id  — JSON body: priority, issueBrief, description,
    //   serviceLocation, secondaryPhone, serialNumber, issueTypeId,
    //   jobTypeId, otherProduct
    updateTicket: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/tickets/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    // ── Assign technician (SUPER_ADMIN only) ───────────────────────────────────
    // PATCH /tickets/:id/assign  — body: { technicianIds: [...] } or { technicianId }
    assignTechnician: builder.mutation({
      query: ({ id, technicianId, technicianIds }) => ({
        url: `/tickets/${id}/assign`,
        method: "PATCH",
        body: technicianIds ? { technicianIds } : { technicianId },
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    removeTechnician: builder.mutation({
      query: ({ id, technicianId }) => ({
        url: `/tickets/${id}/remove-technician`,
        method: "PATCH",
        body: { technicianId },
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    // ── Update status (SUPER_ADMIN + TECHNICIAN) ───────────────────────────────
    // PATCH /tickets/:id/status  — FormData: status, note?, proofPhotos[]
    // Only PENDING or PARTIAL_DONE allowed — use closeTicket for DONE
    updateTicketStatus: builder.mutation({
      query: ({ id, body }) => ({
        url: `/tickets/${id}/status`,
        method: "PATCH",
        body, // FormData — browser sets Content-Type automatically
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    // ── Close ticket (SUPER_ADMIN + TECHNICIAN assigned) ───────────────────────
    // PATCH /tickets/:id/close  — FormData: callOutcome, workNotes, note?, proofPhotos[]
    closeTicket: builder.mutation({
      query: ({ id, body }) => ({
        url: `/tickets/${id}/close`,
        method: "PATCH",
        body, // FormData
      }),
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    // ── Delete (SUPER_ADMIN + isSystemAdmin only) ──────────────────────────────
    // DELETE /tickets/:id
    deleteTicket: builder.mutation({
      query: (id) => ({ url: `/tickets/${id}`, method: "DELETE" }),
      invalidatesTags: ["Tickets"],
    }),

    // ── Export ────────────────────────────────────────────────────────────────
    // GET /tickets/export/excel | csv | pdf
    exportTickets: builder.query({
      query: ({ format, ...params }) => ({
        url: `/tickets/export/${format}`,
        method: "GET",
        params,
        responseType: "blob",
      }),
    }),
  }),
});

export const {
  useCreateTicketMutation,
  useListTicketsQuery,
  useGetTicketQuery,
  useGetTicketHistoryQuery,
  useUpdateTicketMutation,
  useAssignTechnicianMutation,
  useRemoveTechnicianMutation,
  useUpdateTicketStatusMutation,
  useCloseTicketMutation,
  useDeleteTicketMutation,
  useExportTicketsQuery,
} = ticketApi;
