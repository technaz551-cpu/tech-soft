import { api } from "@/lib/api";
import { patchIncomeCaches, removeById, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

const incomeApi = api.injectEndpoints({
  endpoints: (build) => ({
    getIncomeById: build.query({
      query: (id) => `income/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Income", id }],
    }),
    getIncome: build.query({
      query: (month) => (month ? `income?month=${encodeURIComponent(month)}` : "income"),
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: "Income", id })),
              { type: "Income", id: "LIST" },
            ]
          : [{ type: "Income", id: "LIST" }],
    }),
    createIncome: build.mutation({
      query: (body) => ({
        url: "income",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const monthKey = String(data.date || "").slice(0, 7);
          patchIncomeCaches(dispatch, monthKey, (draft) => {
            upsertById(draft, data);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    updateIncome: build.mutation({
      query: ({ id, ...body }) => ({
        url: `income/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const monthKey = String(data.date || "").slice(0, 7);
          patchIncomeCaches(dispatch, monthKey, (draft) => {
            upsertById(draft, data);
          });
          dispatch(api.util.updateQueryData("getIncomeById", id, () => data));
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteIncome: build.mutation({
      query: (id) => ({
        url: `income/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled, getState }) {
        try {
          await queryFulfilled;
          for (const arg of api.util.selectCachedArgsForQuery(getState(), "getIncome")) {
            updateListCache(dispatch, "getIncome", arg, (draft) => {
              removeById(draft, id);
            });
          }
        } catch {
          /* keep cache */
        }
      },
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetIncomeQuery,
  useGetIncomeByIdQuery,
  useCreateIncomeMutation,
  useUpdateIncomeMutation,
  useDeleteIncomeMutation,
} = incomeApi;
