import { api } from "@/lib/api";
import { removeById, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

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
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getSalaries", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    updateSalary: build.mutation({
      query: ({ id, ...body }) => ({
        url: `salaries/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getSalaries", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteSalary: build.mutation({
      query: (id) => ({
        url: `salaries/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          updateListCache(dispatch, "getSalaries", undefined, (draft) => {
            removeById(draft, id);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    refreshSalaries: build.mutation({
      query: (body) => ({
        url: "salaries/refresh",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (!Array.isArray(data?.records)) return;
          dispatch(api.util.updateQueryData("getSalaries", undefined, () => data.records));
        } catch {
          /* keep cache */
        }
      },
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
