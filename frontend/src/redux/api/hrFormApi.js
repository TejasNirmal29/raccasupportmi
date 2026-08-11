import { baseApi } from "@redux/api/baseApi";

export const hrFormApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPublicHrForm: builder.query({
      query: ({ kind, token }) => ({
        url: `/hr-forms/public/${kind}`,
        method: "GET",
        params: { token },
      }),
    }),

    submitOnboardingForm: builder.mutation({
      query: (body) => ({
        url: "/hr-forms/public/onboarding/submit",
        method: "POST",
        body,
      }),
    }),

    submitRetirementForm: builder.mutation({
      query: (body) => ({
        url: "/hr-forms/public/retirement/submit",
        method: "POST",
        body,
      }),
    }),

    getRetirementStatus: builder.query({
      query: ({ token, accessToken }) => ({
        url: "/hr-forms/public/retirement/status",
        method: "GET",
        params: { token, accessToken },
      }),
    }),

    getHrFormLinks: builder.query({
      query: () => ({ url: "/hr-forms/links", method: "GET" }),
      providesTags: [{ type: "HrForms", id: "LINKS" }],
    }),

    regenerateHrFormLink: builder.mutation({
      query: (kind) => ({
        url: `/hr-forms/links/${kind}/regenerate`,
        method: "POST",
      }),
      invalidatesTags: [{ type: "HrForms", id: "LINKS" }],
    }),

    updateHrFormLink: builder.mutation({
      query: ({ kind, ...body }) => ({
        url: `/hr-forms/links/${kind}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: [{ type: "HrForms", id: "LINKS" }],
    }),

    listHrFormSubmissions: builder.query({
      query: (params) => ({
        url: "/hr-forms/submissions",
        method: "GET",
        params,
      }),
      providesTags: [{ type: "HrForms", id: "LIST" }],
    }),

    approveOnboarding: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/hr-forms/submissions/${id}/approve-onboarding`,
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "HrForms", id: "LIST" },
        "Technicians",
        { type: "Technicians", id: "OPTIONS" },
      ],
    }),

    approveRetirement: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/hr-forms/submissions/${id}/approve-retirement`,
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "HrForms", id: "LIST" },
        "Technicians",
        { type: "Technicians", id: "OPTIONS" },
      ],
    }),

    rejectHrForm: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/hr-forms/submissions/${id}/reject`,
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "HrForms", id: "LIST" }],
    }),

    uploadHrReturnDocuments: builder.mutation({
      query: ({ id, formData }) => ({
        url: `/hr-forms/submissions/${id}/return-documents`,
        method: "POST",
        body: formData,
      }),
      invalidatesTags: [{ type: "HrForms", id: "LIST" }],
    }),

    resendHrReturnDocsEmail: builder.mutation({
      query: (id) => ({
        url: `/hr-forms/submissions/${id}/resend-return-docs-email`,
        method: "POST",
      }),
    }),
  }),
});

export const {
  useGetPublicHrFormQuery,
  useSubmitOnboardingFormMutation,
  useSubmitRetirementFormMutation,
  useGetRetirementStatusQuery,
  useGetHrFormLinksQuery,
  useRegenerateHrFormLinkMutation,
  useUpdateHrFormLinkMutation,
  useListHrFormSubmissionsQuery,
  useApproveOnboardingMutation,
  useApproveRetirementMutation,
  useRejectHrFormMutation,
  useUploadHrReturnDocumentsMutation,
  useResendHrReturnDocsEmailMutation,
} = hrFormApi;
