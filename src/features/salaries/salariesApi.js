import { api } from "@/lib/api";

const salariesApi = api.injectEndpoints({
  endpoints: (build) => ({
    getSalaries: build.query({
      query: () => "salaries",
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: "Salary", id })),
              { type: "Salary", id: "LIST" },
            ]
          : [{ type: "Salary", id: "LIST" }],
    }),
    createSalary: build.mutation({
      query: (body) => ({
        url: "salaries",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Salary", id: "LIST" }],
    }),
    updateSalary: build.mutation({
      query: ({ id, ...body }) => ({
        url: `salaries/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Salary", id },
        { type: "Salary", id: "LIST" },
      ],
    }),
    deleteSalary: build.mutation({
      query: (id) => ({
        url: `salaries/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_result, _error, id) => [
        { type: "Salary", id },
        { type: "Salary", id: "LIST" },
      ],
    }),
    refreshSalaries: build.mutation({
      query: (body) => ({
        url: "salaries/refresh",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Salary", id: "LIST" }],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetSalariesQuery,
  useCreateSalaryMutation,
  useUpdateSalaryMutation,
  useDeleteSalaryMutation,
  useRefreshSalariesMutation,
} = salariesApi;
