// Product catalog CRUD lives under /inventory (same REST paths).
// Stock add/out and serials are inventory operations on a product.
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

    searchInventoryItems: builder.query({
      query: (params) => ({
        url: "/inventory/products/search",
        method: "GET",
        params,
      }),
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
        { type: "InventorySerials", id: "SEARCH" },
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

    updateInventorySerial: builder.mutation({
      query: ({ id, serialId, serialNumber }) => ({
        url: `/inventory/${id}/serials/${serialId}`,
        method: "PATCH",
        body: { serialNumber },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: "InventorySerials", id },
        { type: "InventorySerials", id: "SEARCH" },
        { type: "InventoryItems", id },
        { type: "InventoryItems", id: "LIST" },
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
        { type: "InventorySerials", id },
        { type: "InventorySerials", id: "SEARCH" },
      ],
    }),

    outInventoryStock: builder.mutation({
      query: ({ id, ...body }) =>
        id
          ? {
              url: `/inventory/${id}/stock/out`,
              method: "POST",
              body,
            }
          : {
              url: "/inventory/stock/out",
              method: "POST",
              body,
            },
      invalidatesTags: (result, error, arg) => {
        const itemId = arg?.id || result?.data?.item?.id;
        return [
          { type: "InventorySerials", id: "SEARCH" },
          { type: "InventoryItems", id: "LIST" },
          ...(itemId
            ? [
                { type: "InventoryItems", id: itemId },
                { type: "InventorySerials", id: itemId },
              ]
            : []),
          "Warranty",
        ];
      },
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
  useSearchInventoryItemsQuery,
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
  useUpdateInventorySerialMutation,
  useAddInventoryStockMutation,
  useOutInventoryStockMutation,
  useSubtractInventoryStockMutation,
} = inventoryApi;
