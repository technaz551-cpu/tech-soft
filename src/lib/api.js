import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({
    baseUrl: "/api",
    credentials: "include",
  }),
  tagTypes: ["Attendance", "Income", "Expense", "Budget", "Employee", "Salary", "Holiday", "Organization", "LetterTemplate"],
  refetchOnFocus: false,
  endpoints: () => ({}),
});
