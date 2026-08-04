// src/redux/api/inventoryApi.js
import { baseApi } from "@redux/api/baseApi";

export const inventoryApi = baseApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (builder) => ({
    listInventoryItems: builder.query({
      query: (params) => ({ url: "/inventory", method: "GET", params }),
      providesTags: (result) =>
        result?.data?.data
          ? [
              ...result.data.data.map(({ id }) => ({
                type: "InventoryItems",
                id,
              })),
              { type: "InventoryItems", id: "LIST" },
            ]
          : [{ type: "InventoryItems", id: "LIST" }],
    }),

    getInventoryItem: builder.query({
      query: ({ id, branchId } = {}) => ({
        url: `/inventory/${id}`,
        method: "GET",
        params: branchId ? { branchId } : undefined,
      }),
      providesTags: (result, error, arg) => [
        { type: "InventoryItems", id: arg?.id },
      ],
    }),

    lookupInventoryBySerial: builder.query({
      query: ({ serial, branchId } = {}) => ({
        url: "/inventory/lookup",
        method: "GET",
        params: { serial, branchId },
      }),
    }),

    searchInventorySerials: builder.query({
      query: (params) => ({
        url: "/inventory/serials/search",
        method: "GET",
        params,
      }),
      providesTags: [{ type: "InventorySerials", id: "SEARCH" }],
    }),

    listInventorySerials: builder.query({
      query: ({ id, branchId } = {}) => ({
        url: `/inventory/${id}/serials`,
        method: "GET",
        params: branchId ? { branchId } : undefined,
      }),
      providesTags: (result, error, arg) => [
        { type: "InventorySerials", id: arg?.id },
        { type: "InventoryItems", id: arg?.id },
      ],
    }),

    createInventoryItem: builder.mutation({
      query: (body) => ({ url: "/inventory", method: "POST", body }),
      invalidatesTags: [{ type: "InventoryItems", id: "LIST" }],
    }),

    updateInventoryItem: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/inventory/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
      ],
    }),

    deleteInventoryItem: builder.mutation({
      query: (id) => ({ url: `/inventory/${id}`, method: "DELETE" }),
      invalidatesTags: (result, error, id) => [
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
      ],
    }),

    addInventorySerials: builder.mutation({
      query: ({ id, serialNumbers, branchId }) => ({
        url: `/inventory/${id}/serials`,
        method: "POST",
        body: { serialNumbers, branchId },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "InventorySerials", id },
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
      ],
    }),

    deleteInventorySerial: builder.mutation({
      query: ({ id, serialId }) => ({
        url: `/inventory/${id}/serials/${serialId}`,
        method: "DELETE",
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "InventorySerials", id },
        { type: "InventorySerials", id: "SEARCH" },
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
      ],
    }),

    registerInventorySale: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/inventory/${id}/register-sale`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "InventorySerials", id },
        { type: "InventorySerials", id: "SEARCH" },
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
        "Warranty",
      ],
    }),

    addInventoryStock: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/inventory/${id}/stock/add`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
      ],
    }),

    subtractInventoryStock: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `/inventory/${id}/stock/subtract`,
        method: "POST",
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useListInventoryItemsQuery,
  useGetInventoryItemQuery,
  useLazyLookupInventoryBySerialQuery,
  useSearchInventorySerialsQuery,
  useLazySearchInventorySerialsQuery,
  useListInventorySerialsQuery,
  useCreateInventoryItemMutation,
  useUpdateInventoryItemMutation,
  useDeleteInventoryItemMutation,
  useAddInventorySerialsMutation,
  useDeleteInventorySerialMutation,
  useRegisterInventorySaleMutation,
  useAddInventoryStockMutation,
  useSubtractInventoryStockMutation,
} = inventoryApi;
