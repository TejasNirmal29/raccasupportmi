// src/redux/api/customerApi.js
import { baseApi } from "@redux/api/baseApi";

export const customerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ── List / Search ─────────────────────────────────────────────────────────
    listCustomers: builder.query({
      query: (params) => ({ url: "/customers", method: "GET", params }),
      providesTags: ["Customers"],
    }),

    searchCustomers: builder.query({
      query: (params) => ({ url: "/customers/search", method: "GET", params }),
      providesTags: ["Customers"],
    }),

    searchCustomersLite: builder.query({
      query: (params) => ({
        url: "/customers/search-lite",
        method: "GET",
        params,
      }),
      providesTags: ["Customers"],
    }),

    getCustomerOptions: builder.query({
      query: () => ({ url: "/customers/options", method: "GET" }),
      providesTags: ["Customers"],
    }),

    // ── Single record ─────────────────────────────────────────────────────────
    getCustomer: builder.query({
      query: (id) => `/customers/${id}`,
      providesTags: (result, error, id) => [{ type: "Customers", id }],
    }),

    // ── Catalog options consumed by customer forms ────────────────────────────
    // CustomerCategory model
    getCustomerCategoryOptions: builder.query({
      query: () => ({ url: "/customerCategories/options", method: "GET" }),
      providesTags: ["CustomerCategories"],
    }),

    // CustomerType model — carries allowsProductCategory flag
    getCustomerTypeOptions: builder.query({
      query: () => ({ url: "/customerTypes/options", method: "GET" }),
      providesTags: ["CustomerTypes"],
    }),

    // ProductCategory model — used in conditional multi-select
    getProductCategoryOptions: builder.query({
      query: () => ({ url: "/productCategories/options", method: "GET" }),
      providesTags: ["ProductCategories"],
    }),

    // ── Write ─────────────────────────────────────────────────────────────────
    // FormData body — RTK Query skips Content-Type so browser sets multipart boundary
    createCustomer: builder.mutation({
      query: (formData) => ({
        url: "/customers",
        method: "POST",
        body: formData,
      }),
      invalidatesTags: ["Customers"],
    }),

    updateCustomer: builder.mutation({
      query: ({ id, formData }) => ({
        url: `/customers/${id}`,
        method: "PATCH",
        body: formData,
      }),
      invalidatesTags: (result, error, { id }) => [
        "Customers",
        { type: "Customers", id },
      ],
    }),

    deleteCustomer: builder.mutation({
      query: (id) => ({ url: `/customers/${id}`, method: "DELETE" }),
      invalidatesTags: ["Customers"],
    }),

    // ── Bulk import (spreadsheet) ─────────────────────────────────────────────
    // JSON body (legacy): POST /bulkCustomers
    bulkCreateCustomers: builder.mutation({
      query: (body) => ({ url: "/bulkCustomers", method: "POST", body }),
      invalidatesTags: ["Customers"],
    }),

    // Template: GET /bulkCustomers/template
    // Upload:   POST /bulkCustomers/upload (multipart field: file)
    // Handled via BulkImportModal + https directly for blob/FormData simplicity.

    // ── Export ────────────────────────────────────────────────────────────────
    // GET /customers/export/excel | csv | pdf
    exportCustomers: builder.query({
      query: ({ format, ...params }) => ({
        url: `/customers/export/${format}`,
        method: "GET",
        params,
        responseType: "blob",
      }),
    }),
  }),
});

export const {
  useListCustomersQuery,
  useSearchCustomersQuery,
  useSearchCustomersLiteQuery,
  useGetCustomerOptionsQuery,
  useGetCustomerQuery,
  useGetCustomerCategoryOptionsQuery,
  useGetCustomerTypeOptionsQuery,
  useGetProductCategoryOptionsQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useDeleteCustomerMutation,
  useBulkCreateCustomersMutation,
} = customerApi;
