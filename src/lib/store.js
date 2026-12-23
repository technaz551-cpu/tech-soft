import { configureStore } from "@reduxjs/toolkit";
import { api } from "@/lib/api";
import "@/features/employees/employeesApi";
import "@/features/attendance/attendanceApi";
import "@/features/salaries/salariesApi";
import "@/features/income/incomeApi";
import "@/features/expenses/expensesApi";
import "@/features/budget/budgetApi";
import "@/features/holidays/holidaysApi";
import "@/features/organization/organizationApi";
import "@/features/attendance/attendancePolicyApi";
import "@/features/letters/letterTemplatesApi";
import "@/features/directors/directorsApi";
import "@/features/out/outApi";

export function makeStore() {
  return configureStore({
    reducer: {
      [api.reducerPath]: api.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware().concat(api.middleware),
  });
}
