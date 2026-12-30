import { api } from "@/lib/api";
import { removeById, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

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
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getHolidays", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    updateHoliday: build.mutation({
      query: ({ id, ...body }) => ({
        url: `holidays/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getHolidays", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteHoliday: build.mutation({
      query: (id) => ({
        url: `holidays/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          updateListCache(dispatch, "getHolidays", undefined, (draft) => {
            removeById(draft, id);
          });
        } catch {
          /* keep cache */
        }
      },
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
