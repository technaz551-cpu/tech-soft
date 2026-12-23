import { api } from "@/lib/api";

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
      invalidatesTags: [{ type: "Out", id: "LIST" }],
    }),
    updateOutRecord: build.mutation({
      query: ({ id, ...body }) => ({
        url: `out/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Out", id },
        { type: "Out", id: "LIST" },
      ],
    }),
    deleteOutRecord: build.mutation({
      query: (id) => ({
        url: `out/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Out", id },
        { type: "Out", id: "LIST" },
      ],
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