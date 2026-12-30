import { api } from "@/lib/api";
import { removeById, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

const expensesApi = api.injectEndpoints({
  endpoints: (build) => ({
    getExpenseById: build.query({
      query: (id) => `expenses/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Expense", id }],
    }),
    getExpenses: build.query({
      query: () => "expenses",
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: "Expense", id })),
              { type: "Expense", id: "LIST" },
            ]
          : [{ type: "Expense", id: "LIST" }],
    }),
    createExpense: build.mutation({
      query: (body) => ({
        url: "expenses",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getExpenses", undefined, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache; user can refresh */
        }
      },
      invalidatesTags: [{ type: "Budget", id: "LIST" }],
    }),
    updateExpense: build.mutation({
      query: ({ id, ...body }) => ({
        url: `expenses/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getExpenses", undefined, (draft) => {
            upsertById(draft, data);
          });
          dispatch(api.util.updateQueryData("getExpenseById", id, () => data));
        } catch {
          /* keep cache */
        }
      },
      invalidatesTags: [{ type: "Budget", id: "LIST" }],
    }),
    deleteExpense: build.mutation({
      query: (id) => ({
        url: `expenses/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          updateListCache(dispatch, "getExpenses", undefined, (draft) => {
            removeById(draft, id);
          });
        } catch {
          /* keep cache */
        }
      },
      invalidatesTags: [{ type: "Budget", id: "LIST" }],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetExpensesQuery,
  useGetExpenseByIdQuery,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
  useDeleteExpenseMutation,
} = expensesApi;
