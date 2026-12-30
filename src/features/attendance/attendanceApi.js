import { api } from "@/lib/api";

function patchAttendanceDay(dispatch, payload) {
  if (!payload?.date) return;
  dispatch(api.util.updateQueryData("getAttendance", { date: payload.date }, () => payload));
}

function mergeAttendanceMonth(dispatch, payload) {
  if (!payload?.date || !payload.records) return;
  const month = payload.date.slice(0, 7);
  dispatch(
    api.util.updateQueryData("getAttendance", { month }, (draft) => {
      if (!draft?.records) return;
      const day = payload.date;
      draft.records = draft.records.filter((row) => row.date !== day);
      draft.records.push(...payload.records);
    }),
  );
}

function replaceAttendanceRecord(dispatch, record) {
  if (!record?.date) return;
  const month = record.date.slice(0, 7);
  const updateRows = (draft) => {
    if (!draft?.records) return;
    const index = draft.records.findIndex((row) => row.id === record.id);
    if (index >= 0) draft.records[index] = record;
  };
  dispatch(api.util.updateQueryData("getAttendance", { date: record.date }, updateRows));
  dispatch(api.util.updateQueryData("getAttendance", { month }, updateRows));
}

function removeAttendanceRecord(dispatch, record) {
  if (!record?.id || !record?.date) return;
  const month = record.date.slice(0, 7);
  const removeRows = (draft) => {
    if (!draft?.records) return;
    draft.records = draft.records.filter((row) => row.id !== record.id);
  };
  dispatch(api.util.updateQueryData("getAttendance", { date: record.date }, removeRows));
  dispatch(api.util.updateQueryData("getAttendance", { month }, removeRows));
}

const attendanceApi = api.injectEndpoints({
  endpoints: (build) => ({
    getAttendance: build.query({
      query: ({ date, employeeId, month } = {}) => {
        const params = new URLSearchParams();
        if (date) params.set("date", date);
        if (employeeId) params.set("employeeId", employeeId);
        if (month) params.set("month", month);
        return `attendance?${params.toString()}`;
      },
      providesTags: (_result, _error, arg) => [
        { type: "Attendance", id: arg?.date || arg?.month || arg?.employeeId || "LIST" },
      ],
    }),
    saveAttendance: build.mutation({
      query: (body) => ({
        url: "attendance",
        method: "PUT",
        body,
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          patchAttendanceDay(dispatch, data);
          mergeAttendanceMonth(dispatch, data);
        } catch {
          /* keep cache */
        }
      },
    }),
    deleteAttendance: build.mutation({
      query: (id) => ({
        url: `attendance/${id}`,
        method: "DELETE",
      }),
      async onQueryStarted(_id, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (data?.record) removeAttendanceRecord(dispatch, data.record);
        } catch {
          /* keep cache */
        }
      },
    }),
    reviewAttendance: build.mutation({
      query: ({ id, dutyApproval }) => ({
        url: `attendance/${id}`,
        method: "PATCH",
        body: { dutyApproval },
      }),
      async onQueryStarted(_arg, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          replaceAttendanceRecord(dispatch, data);
        } catch {
          /* keep cache */
        }
      },
    }),
  }),
  overrideExisting: true,
});

export const {
  useGetAttendanceQuery,
  useSaveAttendanceMutation,
  useDeleteAttendanceMutation,
  useReviewAttendanceMutation,
} = attendanceApi;