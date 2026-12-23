import { api } from "@/lib/api";

const holidaysApi = api.injectEndpoints({
  endpoints: (build) => ({
    getHolidays: build.query({
      query: () => "holidays",
      keepUnusedDataFor: 600,
      providesTags: (result) =>
        result
          ? [...result.map(({ id }) => ({ type: "Holiday", id })), { type: "Holiday", id: "LIST" }]
          : [{ type: "Holiday", id: "LIST" }],
    }),
    createHoliday: build.mutation({
      query: (body) => ({
        url: "holidays",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Holiday", id: "LIST" }],
    }),
    updateHoliday: build.mutation({
      query: ({ id, ...body }) => ({
        url: `holidays/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Holiday", id },
        { type: "Holiday", id: "LIST" },
      ],
    }),
    deleteHoliday: build.mutation({
      query: (id) => ({
        url: `holidays/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Holiday", id },
        { type: "Holiday", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetHolidaysQuery,
  useCreateHolidayMutation,
  useUpdateHolidayMutation,
  useDeleteHolidayMutation,
} = holidaysApi;
