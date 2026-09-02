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
    //   serviceLocation, secondaryPhone, serialNumber, otherProduct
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

    // ── Assign technician / Super Admin (SUPER_ADMIN only) ────────────────────
    // PATCH /tickets/:id/assign  — body: { technicianIds, userIds }
    assignTechnician: builder.mutation({
      query: ({ id, technicianId, technicianIds, userId, userIds }) => {
        const techIds = Array.isArray(technicianIds)
          ? technicianIds.filter((tid) => typeof tid === "string" && tid.trim())
          : [];
        const adminIds = Array.isArray(userIds)
          ? userIds.filter((uid) => typeof uid === "string" && uid.trim())
          : [];
        const body = {};
        if (techIds.length > 0) body.technicianIds = techIds;
        else if (technicianId) body.technicianId = technicianId;
        if (adminIds.length > 0) body.userIds = adminIds;
        else if (userId) body.userId = userId;
        if (!body.technicianIds && !body.technicianId && !body.userIds && !body.userId) {
          body.technicianIds = [];
        }
        return {
          url: `/tickets/${id}/assign`,
          method: "PATCH",
          body,
        };
      },
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    removeTechnician: builder.mutation({
      query: ({ id, technicianId, technicianIds, userId, userIds }) => {
        const body = {};
        if (technicianId) body.technicianId = technicianId;
        if (Array.isArray(technicianIds) && technicianIds.length) {
          body.technicianIds = technicianIds;
        }
        if (userId) body.userId = userId;
        if (Array.isArray(userIds) && userIds.length) body.userIds = userIds;
        return {
          url: `/tickets/${id}/remove-technician`,
          method: "PATCH",
          body,
        };
      },
      invalidatesTags: (result, error, { id }) => [
        "Tickets",
        { type: "Tickets", id },
      ],
    }),

    getTicketAssigneeOptions: builder.query({
      query: (params) => ({
        url: "/tickets/assignee-options",
        method: "GET",
        params,
      }),
      providesTags: [{ type: "Tickets", id: "ASSIGNEE_OPTIONS" }],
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
  useGetTicketAssigneeOptionsQuery,
  useUpdateTicketStatusMutation,
  useCloseTicketMutation,
  useDeleteTicketMutation,
} = ticketApi;
