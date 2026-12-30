import { api } from "@/lib/api";
import { removeById, sortByFullName, updateListCache, upsertById } from "@/lib/rtkCacheHelpers";

const employeesApi = api.injectEndpoints({
  endpoints: (build) => ({
    getEmployees: build.query({
      query: () => "employees",
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: "Employee", id })),
              { type: "Employee", id: "LIST" },
            ]
          : [{ type: "Employee", id: "LIST" }],
    }),
    getEmployee: build.query({
      query: (id) => `employees/${id}`,
      providesTags: (_result, _error, id) => [{ type: "Employee", id }],
    }),
    createEmployee: build.mutation({
      query: (body) => ({
        url: "employees",
        method: "POST",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getEmployees", undefined, (draft) => {
            upsertById(draft, data);
            sortByFullName(draft);
          });
        } catch {
          /* keep cache */
        }
      },
    }),
    updateEmployee: build.mutation({
      query: ({ id, ...body }) => ({
        url: `employees/${id}`,
        method: "PATCH",
        body,
      }),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          updateListCache(dispatch, "getEmployees", undefined, (draft) => {
            upsertById(draft, data);
            sortByFullName(draft);
          });
          dispatch(api.util.updateQueryData("getEmployee", id, () => data));
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteEmployee: build.mutation({
      query: (id) => ({
        url: `employees/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
          updateListCache(dispatch, "getEmployees", undefined, (draft) => {
            removeById(draft, id);
          });
        } catch {
          /* keep cache */
        }
      },
      invalidatesTags: ["Attendance"],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetEmployeesQuery,
  useGetEmployeeQuery,
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
  useDeleteEmployeeMutation,
} = employeesApi;
