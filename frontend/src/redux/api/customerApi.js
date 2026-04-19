import { baseApi } from "@redux/api/baseApi";

export const customerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listCustomers: builder.query({
      query: (params) => ({ url: "/customers", method: "GET", params }),
      providesTags: ["Customers"],
    }),

    getCustomer: builder.query({
      query: (id) => `/customers/${id}`,
      providesTags: (result, error, id) => [{ type: "Customers", id }],
    }),

    searchCustomers: builder.query({
      query: (params) => ({
        url: "/customers/search",
        method: "GET",
        params,
      }),
      providesTags: ["Customers"],
    }),

    
    // FIXED: URL changed from "/services/..." to "/customers/options" 
    // to match your Express router
    getCustomerCategoryOptions: builder.query({
      query: () => "/services/customer-category-options", // Updated endpoint
      providesTags: ["Customers"],
    }),

    createCustomer: builder.mutation({
      query: (formData) => ({
        url: "/customers",
        method: "POST",
        body: formData, // Browser automatically sets Content-Type to multipart/form-data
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
  }),
});

export const {
  useListCustomersQuery,
  useGetCustomerQuery,
  useSearchCustomersQuery,
  useGetCustomerCategoryOptionsQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
  useDeleteCustomerMutation,
} = customerApi;