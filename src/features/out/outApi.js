import { api } from "@/lib/api";
import { removeById, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

const outApi = api.injectEndpoints({
  endpoints: (build) => ({
    getOutRecords: build.query({
      query: () => "out",
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: "Out", id })),
              { type: "Out", id: "LIST" },
            ]
          : [{ type: "Out", id: "LIST" }],
    }),
    getOutRecord: build.query({
      query: (id) => `out/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Out", id }],
    }),
    createOutRecord: build.mutation({
      query: (body) => ({
        url: "out",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getOutRecords", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    updateOutRecord: build.mutation({
      query: ({ id, ...body }) => ({
        url: `out/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getOutRecords", undefined, (draft) => {
            upsertById(draft, data);
          });
          dispatch(api.util.updateQueryData("getOutRecord", id, () => data));
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteOutRecord: build.mutation({
      query: (id) => ({
        url: `out/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          updateListCache(dispatch, "getOutRecords", undefined, (draft) => {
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
  useGetOutRecordsQuery,
  useGetOutRecordQuery,
  useCreateOutRecordMutation,
  useUpdateOutRecordMutation,
  useDeleteOutRecordMutation,
} = outApi;