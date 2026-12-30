import { api } from "@/lib/api";
import { removeById, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

const directorsApi = api.injectEndpoints({
  endpoints: (build) => ({
    getDirectors: build.query({
      query: () => "directors",
      keepUnusedDataFor: 600,
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: "Director", id })),
              { type: "Director", id: "LIST" },
            ]
          : [{ type: "Director", id: "LIST" }],
    }),
    getDirector: build.query({
      query: (id) => `directors/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Director", id }],
    }),
    createDirector: build.mutation({
      query: (body) => ({
        url: "directors",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getDirectors", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    updateDirector: build.mutation({
      query: ({ id, ...body }) => ({
        url: `directors/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getDirectors", undefined, (draft) => {
            upsertById(draft, data);
          });
          dispatch(api.util.updateQueryData("getDirector", id, () => data));
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteDirector: build.mutation({
      query: (id) => ({
        url: `directors/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          updateListCache(dispatch, "getDirectors", undefined, (draft) => {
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
  useGetDirectorsQuery,
  useGetDirectorQuery,
  useCreateDirectorMutation,
  useUpdateDirectorMutation,
  useDeleteDirectorMutation,
} = directorsApi;