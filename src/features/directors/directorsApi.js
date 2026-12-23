import { api } from "@/lib/api";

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
      invalidatesTags: [{ type: "Director", id: "LIST" }],
    }),
    updateDirector: build.mutation({
      query: ({ id, ...body }) => ({
        url: `directors/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Director", id },
        { type: "Director", id: "LIST" },
      ],
    }),
    deleteDirector: build.mutation({
      query: (id) => ({
        url: `directors/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Director", id },
        { type: "Director", id: "LIST" },
      ],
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