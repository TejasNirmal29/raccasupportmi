// src/redux/api/catalogApi.js
import { baseApi } from "@redux/api/baseApi";

// ─── Tag types to register on baseApi: ───────────────────────────────────────
//   "ProductCategories" | "CustomerCategories" | "CustomerTypes"

export const catalogApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // ══════════════════════════════════════════════════════════════════════════
    // PRODUCT CATEGORIES   →  /productCategories
    // ══════════════════════════════════════════════════════════════════════════

    listProductCategories: builder.query({
      query: (params) => ({ url: "/productCategories", method: "GET", params }),
      providesTags: ["ProductCategories"],
    }),

    getProductCategoryOptions: builder.query({
      query: () => ({ url: "/productCategories/options", method: "GET" }),
      providesTags: ["ProductCategories"],
    }),

    getProductCategory: builder.query({
      query: (id) => `/productCategories/${id}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, id) => [{ type: "ProductCategories", id }],
    }),

    createProductCategory: builder.mutation({
      query: (body) => ({ url: "/productCategories", method: "POST", body }),
      invalidatesTags: ["ProductCategories"],
    }),

    updateProductCategory: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/productCategories/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        "ProductCategories",
        { type: "ProductCategories", id },
      ],
    }),

    deleteProductCategory: builder.mutation({
      query: (id) => ({ url: `/productCategories/${id}`, method: "DELETE" }),
      invalidatesTags: ["ProductCategories"],
    }),

    // ══════════════════════════════════════════════════════════════════════════
    // CUSTOMER CATEGORIES   →  /customerCategories
    // ══════════════════════════════════════════════════════════════════════════

    listCustomerCategories: builder.query({
      query: (params) => ({
        url: "/customerCategories",
        method: "GET",
        params,
      }),
      providesTags: ["CustomerCategories"],
    }),

    getCustomerCategoryOptions: builder.query({
      query: () => ({ url: "/customerCategories/options", method: "GET" }),
      providesTags: ["CustomerCategories"],
    }),

    getCustomerCategory: builder.query({
      query: (id) => `/customerCategories/${id}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, id) => [{ type: "CustomerCategories", id }],
    }),

    createCustomerCategory: builder.mutation({
      query: (body) => ({ url: "/customerCategories", method: "POST", body }),
      invalidatesTags: ["CustomerCategories"],
    }),

    updateCustomerCategory: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/customerCategories/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        "CustomerCategories",
        { type: "CustomerCategories", id },
      ],
    }),

    deleteCustomerCategory: builder.mutation({
      query: (id) => ({ url: `/customerCategories/${id}`, method: "DELETE" }),
      invalidatesTags: ["CustomerCategories"],
    }),
    // ══════════════════════════════════════════════════════════════════════════
    // CUSTOMER TYPES   →  /customerTypes
    // ══════════════════════════════════════════════════════════════════════════

    listCustomerTypes: builder.query({
      query: (params) => ({
        url: "/customerTypes",
        method: "GET",
        params,
      }),
      providesTags: ["CustomerTypes"],
    }),

    getCustomerTypeOptions: builder.query({
      query: () => ({ url: "/customerTypes/options", method: "GET" }),
      providesTags: ["CustomerTypes"],
    }),

    getCustomerType: builder.query({
      query: (id) => `/customerTypes/${id}`,
      transformResponse: (res) => res.data,
      providesTags: (result, error, id) => [{ type: "CustomerTypes", id }],
    }),

    createCustomerType: builder.mutation({
      query: (body) => ({ url: "/customerTypes", method: "POST", body }),
      invalidatesTags: ["CustomerTypes"],
    }),

    updateCustomerType: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/customerTypes/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        "CustomerTypes",
        { type: "CustomerTypes", id },
      ],
    }),

    deleteCustomerType: builder.mutation({
      query: (id) => ({ url: `/customerTypes/${id}`, method: "DELETE" }),
      invalidatesTags: ["CustomerTypes"],
    }),
  }),
});

export const {
  // Product Categories
  useListProductCategoriesQuery,
  useGetProductCategoryOptionsQuery,
  useGetProductCategoryQuery,
  useCreateProductCategoryMutation,
  useUpdateProductCategoryMutation,
  useDeleteProductCategoryMutation,
  // Customer Categories
  useListCustomerCategoriesQuery,
  useGetCustomerCategoryOptionsQuery,
  useGetCustomerCategoryQuery,
  useCreateCustomerCategoryMutation,
  useUpdateCustomerCategoryMutation,
  useDeleteCustomerCategoryMutation,
  // Customer Types
  useListCustomerTypesQuery,
  useGetCustomerTypeOptionsQuery,
  useGetCustomerTypeQuery,
  useCreateCustomerTypeMutation,
  useUpdateCustomerTypeMutation,
  useDeleteCustomerTypeMutation,
} = catalogApi;
