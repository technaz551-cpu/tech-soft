import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api",
    credentials: "include",
  }),
  tagTypes: [
    "Attendance",
    "AttendancePolicy",
    "Income",
    "Expense",
    "Budget",
    "Employee",
    "Salary",
    "Holiday",
    "Organization",
    "LetterTemplate",
    "Director",
    "Out",
  ],
  refetchOnFocus: false,
  refetchOnReconnect: true,
  /** Keep list data warm while navigating between sidebar pages. */
  keepUnusedDataFor: 300,
  /** Refetch on revisit only when cache is older than this (seconds). */
  refetchOnMountOrArgChange: 60,
  endpoints: () => ({}),
});
