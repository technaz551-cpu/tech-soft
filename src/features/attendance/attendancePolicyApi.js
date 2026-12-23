import { api } from "@/lib/api";

const attendancePolicyApi = api.injectEndpoints({
  endpoints: (build) => ({
    getAttendancePolicy: build.query({
      query: () => "attendance-policy",
      providesTags: [{ type: "AttendancePolicy", id: "CURRENT" }],
    }),
    updateAttendancePolicy: build.mutation({
      query: (body) => ({
        url: "attendance-policy",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        { type: "AttendancePolicy", id: "CURRENT" },
        { type: "Organization", id: "CURRENT" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const { useGetAttendancePolicyQuery, useUpdateAttendancePolicyMutation } = attendancePolicyApi;