import { api } from "@/lib/api";
import { removeById, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

const budgetApi = api.injectEndpoints({
  endpoints: (build) => ({
    getBudgetById: build.query({
      query: (id) => `budget/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Budget", id }],
    }),
    getBudgets: build.query({
      query: () => "budget",
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: "Budget", id })),
              { type: "Budget", id: "LIST" },
            ]
          : [{ type: "Budget", id: "LIST" }],
    }),
    createBudget: build.mutation({
      query: (body) => ({
        url: "budget",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getBudgets", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    updateBudget: build.mutation({
      query: ({ id, ...body }) => ({
        url: `budget/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getBudgets", undefined, (draft) => {
            upsertById(draft, data);
          });
          dispatch(api.util.updateQueryData("getBudgetById", id, () => data));
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteBudget: build.mutation({
      query: (id) => ({
        url: `budget/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          updateListCache(dispatch, "getBudgets", undefined, (draft) => {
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
  useGetBudgetsQuery,
  useGetBudgetByIdQuery,
  useCreateBudgetMutation,
  useUpdateBudgetMutation,
  useDeleteBudgetMutation,
} = budgetApi;
