"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useGetAttendanceQuery } from "@/features/attendance/attendanceApi";
import { isEmployeeEligibleForPayrollMonth } from "@/features/employees/eligibility";
import { useGetEmployeesQuery } from "@/features/employees/employeesApi";
import { useGetHolidaysQuery } from "@/features/holidays/holidaysApi";
import { useGetOrganizationQuery } from "@/features/organization/organizationApi";
import {
  SALARY_DAY_DIVISOR,
  calculateSalary,
  monthName,
  monthlySalary,
  netSalary,
  previousPeriod,
} from "@/features/salaries/calculate";
import { DEFAULT_WEEKLY_OFF_DAYS, normalizeWeeklyOffDays } from "@/features/attendance/weeklyOff";
import { buildSalarySlipPdf, slipFileName, weeklyOffDays as countWeeklyOffDays } from "@/features/salaries/salarySlip";
import {
  useCreateSalaryMutation,
  useDeleteSalaryMutation,
  useGetSalariesQuery,
  useRefreshSalariesMutation,
  useUpdateSalaryMutation,
} from "@/features/salaries/salariesApi";
import { apiErrorMessage, formatDisplayDate, localDateKey } from "@/lib/format";

const EMPTY_LIST = [];
const PAGE_SIZES = [5, 10, 15, 25, 50];
const MONTHS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
];

const controlClassName =
  "h-9 rounded-md border border-theme-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary";

const cellInputClassName =
  "h-7 w-full max-w-[3.75rem] rounded-md border border-theme-border bg-background px-1.5 text-xs text-foreground outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/30 disabled:opacity-50";

const iconButtonClassName =
  "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition disabled:opacity-40";

function money(amount) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

function plainMoney(amount) {
  return new Intl.NumberFormat("en-PK", { maximumFractionDigits: 2 }).format(Number(amount) || 0);
}

export default function SalariesPage() {
  const { data, isLoading: loadingSalaries, isError, error } = useGetSalariesQuery();
  const employeesQuery = useGetEmployeesQuery();
  const records = data ?? EMPTY_LIST;
  const employees = employeesQuery.data ?? EMPTY_LIST;
  const [createSalary] = useCreateSalaryMutation();
  const [updateSalary, { isLoading: updating }] = useUpdateSalaryMutation();
  const [deleteSalary, { isLoading: deleting }] = useDeleteSalaryMutation();
  const [refreshSalaries, { isLoading: refreshing }] = useRefreshSalariesMutation();
  const today = localDateKey();
  const [month, setMonth] = useState(today.slice(5, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState({});
  const [localSaved, setLocalSaved] = useState({});
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [viewingId, setViewingId] = useState(null);
  const [pendingPaidId, setPendingPaidId] = useState(null);
  const [paidError, setPaidError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [savingIds, setSavingIds] = useState({});
  const [adjustingId, setAdjustingId] = useState(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustNote, setAdjustNote] = useState("");
  const [adjustError, setAdjustError] = useState("");
  const [slipId, setSlipId] = useState("");
  const [slipPreview, setSlipPreview] = useState(null);
  const [slipError, setSlipError] = useState("");
  const slipUrlRef = useRef("");
  const slipFrameRef = useRef(null);
  const chains = useRef({});
  const savedRef = useRef({ savedByEmployee: new Map(), localSaved: {}, year: "", month: "" });
  const previous = useMemo(() => previousPeriod(year, month), [year, month]);
  const attendanceQuery = useGetAttendanceQuery(
    { month: previous?.key },
    { skip: !previous },
  );
  const holidaysQuery = useGetHolidaysQuery();
  const organizationQuery = useGetOrganizationQuery();
  const weeklyOffDays = useMemo(
    () => normalizeWeeklyOffDays(organizationQuery.data?.weeklyOffDays ?? DEFAULT_WEEKLY_OFF_DAYS),
    [organizationQuery.data?.weeklyOffDays],
  );
  const holidays = holidaysQuery.data ?? EMPTY_LIST;
  const holidaysReady = !holidaysQuery.isLoading && !holidaysQuery.isFetching && !holidaysQuery.isError;
  const attendanceReady = !attendanceQuery.isLoading && !attendanceQuery.isFetching && !attendanceQuery.isError && holidaysReady;
  const attendanceRecords = attendanceQuery.data?.records ?? EMPTY_LIST;

  const monthLabel = monthName(month);
  const defaultYears = useMemo(() => {
    const current = Number(today.slice(0, 4));
    return Array.from({ length: 6 }, (_, index) => current + index);
  }, [today]);

  useEffect(() => {
    setDrafts({});
    setLocalSaved({});
    setMessage("");
    setFormError("");
    setPage(1);
    setSlipPreview(null);
    setSlipError("");
    if (slipUrlRef.current) {
      URL.revokeObjectURL(slipUrlRef.current);
      slipUrlRef.current = "";
    }
  }, [year, month]);

  useEffect(() => {
    return () => {
      if (slipUrlRef.current) URL.revokeObjectURL(slipUrlRef.current);
    };
  }, []);

  const savedByEmployee = useMemo(() => {
    const map = new Map();
    for (const record of records) {
      if (record.month === month && record.year === year) map.set(record.employeeId, record);
    }
    return map;
  }, [records, month, year]);

  const rows = useMemo(() => {
    return employees
      .filter(
        (employee) =>
          savedByEmployee.has(employee.id) ||
          isEmployeeEligibleForPayrollMonth(employee, year, month),
      )
      .map((employee) => {
        const local = localSaved[`${year}|${month}|${employee.id}`];
        const server = savedByEmployee.get(employee.id);
        const saved = newerSalary(server, local);
        const calculated = calculateSalary({
          employee,
          year,
          month,
          records: attendanceRecords,
          holidays,
          weeklyOffDays,
        });
        const paid = saved?.status === "paid";
        const adjusted = saved?.adjusted === true;
        const noSalary = !paid && !adjusted && Boolean(calculated.firstSalary);
        const draft = drafts[employee.id] || {};
        const canCalculate = attendanceReady || calculated.firstSalary;
        const live = !paid && !adjusted && canCalculate;
        const amount = live ? calculated.amount : saved ? Number(saved.amount) || 0 : null;
        const extra = paid ? saved.extra : draft.extra ?? (saved ? saved.extra : 0);
        const deduction = paid ? saved.deduction : draft.deduction ?? (saved ? saved.deduction : 0);
        const dutyPay = paid || !canCalculate ? Number(saved?.dutyPay) || 0 : calculated.dutyPay || 0;
        const dutyDays = paid || !canCalculate ? Number(saved?.dutyDays) || 0 : calculated.dutyDays || 0;
        const note = saved?.note || "";
        return {
          employee,
          saved,
          calculated,
          paid,
          noSalary,
          adjusted,
          autoAmount: paid
            ? (saved?.autoAmount ?? (Number(saved?.amount) || 0))
            : canCalculate
              ? calculated.amount
              : (saved?.autoAmount ?? null),
          adjustmentNote: saved?.adjustmentNote || "",
          present: live ? calculated.present : saved ? saved.present : null,
          absent: live ? calculated.absent : saved ? saved.absent : null,
          unmarked: live ? calculated.unmarked : saved ? saved.unmarked : null,
          unpaidHoliday: live ? calculated.unpaidHoliday : saved ? saved.unpaidHoliday : null,
          beforeJoining: live ? calculated.beforeJoining : saved ? saved.beforeJoining : null,
          leave: live ? calculated.leave : saved ? saved.leave : null,
          halfDay: live ? calculated.halfDay : saved ? saved.halfDay : null,
          amount,
          extra,
          deduction,
          dutyPay,
          dutyDays,
          note,
          net: amount == null ? null : netSalary(amount, (Number(extra) || 0) + dutyPay, deduction),
          status: paid ? "paid" : noSalary ? "none" : "pending",
          paymentDate: saved?.paymentDate || "",
          attendanceMonth: live ? calculated.attendanceMonth : saved?.attendanceMonth || calculated.attendanceMonth,
        };
      });
  }, [employees, savedByEmployee, localSaved, year, month, attendanceRecords, attendanceReady, drafts, holidays, weeklyOffDays]);

  const paidTotal = rows.reduce((sum, row) => (row.status === "paid" ? sum + (Number(row.net) || 0) : sum), 0);
  const pendingTotal = rows.reduce((sum, row) => (row.status === "pending" ? sum + (Number(row.net) || 0) : sum), 0);
  const total = paidTotal + pendingTotal;
  const cardsReady = !employeesQuery.isLoading && !loadingSalaries && (attendanceReady || rows.every((row) => row.saved));

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesStatus = !status || row.status === status;
      const matchesQuery =
        !term ||
        [row.employee.fullName, row.employee.department, row.employee.designation, row.note]
          .join(" ")
          .toLowerCase()
          .includes(term);
      return matchesStatus && matchesQuery;
    });
  }, [rows, query, status]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const startIndex = filtered.length === 0 ? 0 : (page - 1) * pageSize;
  const pageRows = filtered.slice(startIndex, startIndex + pageSize);
  const showingFrom = filtered.length === 0 ? 0 : startIndex + 1;
  const showingTo = startIndex + pageRows.length;
  const viewing = rows.find((row) => row.employee.id === viewingId) || null;
  const pendingPaid = rows.find((row) => row.employee.id === pendingPaidId) || null;
  const adjusting = rows.find((row) => row.employee.id === adjustingId) || null;

  function updateFilter(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function setDraft(employeeId, field, value) {
    setDrafts((current) => ({
      ...current,
      [employeeId]: { ...current[employeeId], [field]: value },
    }));
  }

  savedRef.current = { savedByEmployee, localSaved, year, month };

  function remember(record) {
    if (!record?.employeeId) return;
    const key = `${record.year}|${record.month}|${record.employeeId}`;
    const nextLocal = { ...savedRef.current.localSaved, [key]: record };
    savedRef.current = { ...savedRef.current, localSaved: nextLocal };
    setLocalSaved(nextLocal);
  }

  function enqueue(employeeId, task) {
    const previousTask = chains.current[employeeId] || Promise.resolve();
    const run = previousTask.then(task, task);
    chains.current[employeeId] = run.then(
      () => {},
      () => {},
    );
    return run;
  }

  function payloadFor(row, overrides = {}) {
    const extra = overrides.extra ?? row.extra;
    const deduction = overrides.deduction ?? row.deduction;
    const note = overrides.note ?? row.note;
    const amount = overrides.amount ?? row.amount;
    const adjusted = overrides.adjusted ?? row.adjusted;
    const autoAmount = overrides.autoAmount ?? row.autoAmount ?? row.calculated?.amount ?? amount;
    const adjustmentNote = overrides.adjustmentNote ?? row.adjustmentNote ?? "";
    return {
      employeeId: row.employee.id,
      month,
      year,
      amount,
      autoAmount,
      adjusted: adjusted === true,
      adjustmentNote,
      extra,
      deduction,
      present: row.present || 0,
      absent: row.absent || 0,
      unmarked: row.unmarked || 0,
      unpaidHoliday: row.unpaidHoliday || 0,
      beforeJoining: row.beforeJoining || 0,
      leave: row.leave || 0,
      halfDay: row.halfDay || 0,
      dutyDays: row.dutyDays || 0,
      dutyPay: row.dutyPay || 0,
      attendanceMonth: row.attendanceMonth || "",
      status: overrides.status || (row.status === "paid" ? "paid" : "pending"),
      paymentDate: overrides.paymentDate ?? row.paymentDate ?? "",
      note,
    };
  }

  async function persist(row, overrides = {}) {
    if (row.paid && overrides.status !== "paid") return null;
    if (row.amount == null) {
      const message = "Attendance is still loading.";
      setFormError(message);
      return { error: message };
    }
    const body = payloadFor(row, overrides);
    if (netSalary(body.amount, (Number(body.extra) || 0) + (Number(body.dutyPay) || 0), body.deduction) < 0) {
      const message = "Net salary cannot be negative";
      setFormError(message);
      return { error: message };
    }
    const employeeId = row.employee.id;
    return enqueue(employeeId, async () => {
      setSavingIds((current) => ({ ...current, [employeeId]: true }));
      setFormError("");
      try {
        const latest = savedRef.current;
        const existing = newerSalary(
          latest.savedByEmployee.get(employeeId),
          latest.localSaved[`${latest.year}|${latest.month}|${employeeId}`],
        );
        const saved = existing?.id
          ? await updateSalary({ id: existing.id, ...body }).unwrap()
          : await createSalary(body).unwrap();
        remember(saved);
        return saved;
      } catch (saveError) {
        const message = apiErrorMessage(saveError, "Could not save salary");
        setFormError(message);
        return { error: message };
      } finally {
        setSavingIds((current) => ({ ...current, [employeeId]: false }));
      }
    });
  }

  function baseline(row, field) {
    if (row.saved) return String(row.saved[field] ?? 0);
    return "0";
  }

  function commitField(row, field) {
    if (row.paid || row.noSalary || row.amount == null) return;
    const current = String(row[field] ?? "");
    const savedValue = baseline(row, field);
    const changed = (Number(current) || 0) !== (Number(savedValue) || 0);
    if (!changed) return;
    persist(row);
  }

  function slipInput(row) {
    return {
      row: {
        ...row,
        weeklyOff: attendanceReady
          ? countWeeklyOffDays({
              attendanceMonth: row.attendanceMonth,
              joiningDate: row.employee.joiningDate,
              records: attendanceRecords,
              holidays,
              employeeId: row.employee.id,
              weeklyOffDays,
            })
          : null,
      },
      breakdown: salaryBreakdown(row),
      period: `${monthLabel} ${year}`,
      organization: organizationQuery.data,
    };
  }

  async function openSlip(row) {
    if (row.amount == null || slipId) return;
    setSlipId(row.employee.id);
    setFormError("");
    setSlipError("");
    try {
      let organization = organizationQuery.data;
      try {
        const refreshed = await organizationQuery.refetch();
        if (refreshed.data) organization = refreshed.data;
      } catch {
        // Keep the organization already loaded on the page.
      }
      const input = { ...slipInput(row), organization };
      const doc = await buildSalarySlipPdf(input);
      const url = URL.createObjectURL(doc.output("blob"));
      if (slipUrlRef.current) URL.revokeObjectURL(slipUrlRef.current);
      slipUrlRef.current = url;
      setSlipPreview({
        url,
        fileName: slipFileName(input),
        doc,
        name: row.employee.fullName,
        period: input.period,
      });
    } catch {
      setFormError("Could not create the salary slip.");
    } finally {
      setSlipId("");
    }
  }

  function closeSlip() {
    if (slipUrlRef.current) URL.revokeObjectURL(slipUrlRef.current);
    slipUrlRef.current = "";
    setSlipPreview(null);
    setSlipError("");
  }

  function downloadSlipFile() {
    if (!slipPreview) return;
    slipPreview.doc.save(slipPreview.fileName);
  }

  function printSlip() {
    const frame = slipFrameRef.current;
    if (!frame?.contentWindow) {
      setSlipError("Could not print the salary slip.");
      return;
    }
    setSlipError("");
    frame.contentWindow.focus();
    frame.contentWindow.print();
  }

  function openAdjust(row) {
    setAdjustError("");
    setAdjustAmount(String(row.adjusted ? row.amount : row.autoAmount ?? row.amount ?? ""));
    setAdjustNote(row.note || "");
    setAdjustingId(row.employee.id);
  }

  async function saveAdjustment(reset) {
    if (!adjusting || adjusting.paid || adjusting.noSalary) return;
    setAdjustError("");
    const auto = adjusting.autoAmount;
    if (auto == null) {
      setAdjustError("Attendance is still loading.");
      return;
    }
    if (reset && !adjusting.saved) {
      setAdjustingId(null);
      return;
    }
    const amount = reset ? auto : Number(adjustAmount);
    if (!reset && (!Number.isFinite(amount) || amount < 0)) {
      setAdjustError("Adjusted amount cannot be negative");
      return;
    }
    const saved = await persist(adjusting, {
      amount,
      adjusted: !reset,
      autoAmount: auto,
      adjustmentNote: "",
      note: reset ? adjusting.note : adjustNote.trim(),
    });
    if (saved?.id) setAdjustingId(null);
    else setAdjustError(saved?.error || (reset ? "Could not reset amount" : "Could not save adjustment"));
  }

  async function confirmMarkPaid() {
    if (!pendingPaid || pendingPaid.paid) return;
    setPaidError("");
    const saved = await persist(pendingPaid, { status: "paid", paymentDate: localDateKey() });
    if (saved?.id) setPendingPaidId(null);
    else setPaidError(saved?.error || "Could not mark salary as paid");
  }

  async function confirmDelete() {
    if (!pendingDelete?.saved?.id) return;
    setDeleteError("");
    try {
      await deleteSalary(pendingDelete.saved.id).unwrap();
      setLocalSaved((current) => {
        const next = { ...current };
        delete next[`${year}|${month}|${pendingDelete.employee.id}`];
        return next;
      });
      setPendingDelete(null);
    } catch (failure) {
      setDeleteError(apiErrorMessage(failure, "Could not delete salary"));
    }
  }

  async function refreshFromAttendance() {
    setFormError("");
    setMessage("");
    try {
      const result = await refreshSalaries({ year, month }).unwrap();
      setDrafts({});
      setLocalSaved({});
      const changed = (result.created || 0) + (result.updated || 0);
      const kept = result.keptAdjusted || 0;
      setMessage(
        `Refreshed ${changed} pending ${changed === 1 ? "salary" : "salaries"}. ${kept} manual ${kept === 1 ? "adjustment was" : "adjustments were"} kept. ${result.skippedPaid || 0} paid ${result.skippedPaid === 1 ? "record was" : "records were"} left unchanged.`,
      );
      if (result.error) setFormError(result.error);
    } catch (refreshError) {
      setFormError(apiErrorMessage(refreshError, "Could not refresh salaries"));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <nav className="mb-3 flex items-center gap-1.5 text-sm text-muted" aria-label="Breadcrumb">
          <Link href="/dashboard" className="font-medium text-primary hover:text-primary-hover">
            Dashboard
          </Link>
          <ChevronIcon />
          <span>Payroll</span>
          <ChevronIcon />
          <span className="text-foreground">Salaries</span>
        </nav>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Salaries</h1>
            <p className="mt-1 text-sm text-muted">
              {monthLabel} {year} salaries use {previous ? previous.label : "the previous month"} attendance.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshFromAttendance}
            disabled={refreshing}
            className="inline-flex shrink-0 items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
          >
            {refreshing ? "Refreshing…" : "Refresh from Attendance"}
          </button>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard label="Total salaries" period={`${monthLabel} ${year}`} value={cardsReady ? money(total) : "—"} tone="text-primary" />
        <SummaryCard label="Paid" period={`${monthLabel} ${year}`} value={cardsReady ? money(paidTotal) : "—"} tone="text-success" />
        <SummaryCard label="Pending" period={`${monthLabel} ${year}`} value={cardsReady ? money(pendingTotal) : "—"} tone="text-amber-700" />
      </div>

      {message ? <p className="text-sm font-medium text-success">{message}</p> : null}
      {formError ? (
        <p className="text-sm text-absent" role="alert">
          {formError}
        </p>
      ) : null}

      <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-theme-border px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <label className="flex items-center gap-2 text-sm text-muted">
            Show
            <select
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
              className={controlClassName}
              aria-label="Entries per page"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            entries
          </label>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <select value={month} onChange={updateFilter(setMonth)} className={controlClassName} aria-label="Month">
              {MONTHS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <YearField
              value={year}
              years={defaultYears}
              onChange={(next) => {
                setYear(next);
                setPage(1);
              }}
            />
            <select value={status} onChange={updateFilter(setStatus)} className={controlClassName} aria-label="Status">
              <option value="">All statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
            </select>
            <input
              value={query}
              onChange={updateFilter(setQuery)}
              placeholder="Search..."
              aria-label="Search salaries"
              className={`${controlClassName} w-full sm:w-52`}
            />
          </div>
        </div>

        {employeesQuery.isLoading || loadingSalaries ? <p className="p-6 text-sm text-muted">Loading salaries…</p> : null}
        {employeesQuery.isError ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(employeesQuery.error, "Could not load employees")}
          </p>
        ) : null}
        {isError ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(error, "Could not load salaries")}
          </p>
        ) : null}
        {attendanceQuery.isError ? (
          <p className="px-6 pb-2 text-sm text-absent" role="alert">
            {apiErrorMessage(attendanceQuery.error, "Could not load attendance")}
          </p>
        ) : null}
        {!employeesQuery.isLoading && !employeesQuery.isError && rows.length === 0 ? (
          <p className="p-6 text-sm text-muted">No active employees to show.</p>
        ) : null}
        {!employeesQuery.isLoading && rows.length > 0 && filtered.length === 0 ? (
          <p className="p-6 text-sm text-muted">No salaries match these filters.</p>
        ) : null}

        {pageRows.length > 0 ? (
            <table className="w-full table-fixed text-left text-xs leading-snug">
              <thead className="text-[10px] tracking-wide text-muted uppercase">
                <tr className="border-b border-theme-border">
                  <th className="w-[4%] px-0.5 py-2 text-center font-semibold">S.No</th>
                  <th className="w-[11%] px-2 py-2 font-semibold">Employee</th>
                  <th className="w-[4.5%] px-0.5 py-2 text-center font-semibold">Present</th>
                  <th className="w-[4.5%] px-0.5 py-2 text-center font-semibold">Absent</th>
                  <th className="w-[5.5%] px-0.5 py-2 text-center font-semibold leading-tight" title="Unmarked working days">
                    Unmarked
                  </th>
                  <th className="w-[5%] px-0.5 py-2 text-center font-semibold leading-tight" title="Unpaid holidays">
                    Unpaid
                  </th>
                  <th className="w-[4%] px-0.5 py-2 text-center font-semibold">Leave</th>
                  <th className="w-[4%] px-0.5 py-2 text-center font-semibold">Half</th>
                  <th className="w-[8%] px-1 py-2 font-semibold">Amount</th>
                  <th className="w-[9%] px-1 py-2 font-semibold">Extra</th>
                  <th className="w-[8%] px-1 py-2 font-semibold">Deduction</th>
                  <th className="w-[8%] px-1 py-2 font-semibold leading-tight">Net Salary</th>
                  <th className="w-[7%] px-1 py-2 font-semibold">Status</th>
                  <th className="w-[17%] px-1 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row, index) => {
                  const busy = Boolean(savingIds[row.employee.id]);
                  const locked = busy || row.amount == null || row.noSalary;
                  return (
                    <tr key={row.employee.id} className="border-b border-theme-border last:border-b-0">
                      <td className="px-0.5 py-2 text-center text-muted tabular-nums">
                        {startIndex + index + 1}
                      </td>
                      <td className="px-2 py-2">
                        <p className="truncate font-medium text-foreground" title={row.employee.fullName}>
                          {row.employee.fullName}
                        </p>
                        <p
                          className="truncate text-[11px] text-muted"
                          title={[row.employee.designation, row.employee.department].filter(Boolean).join(" · ") || "—"}
                        >
                          {[row.employee.designation, row.employee.department].filter(Boolean).join(" · ") || "—"}
                        </p>
                        {row.noSalary ? <p className="text-[11px] leading-tight text-muted">First salary next month</p> : null}
                      </td>
                      <CountCell value={row.present} tone="text-success" />
                      <CountCell value={row.absent} tone="text-absent" />
                      <CountCell value={row.unmarked} tone="text-absent" />
                      <CountCell value={row.unpaidHoliday} tone="text-absent" />
                      <CountCell value={row.leave} tone="text-amber-700" />
                      <CountCell value={row.halfDay} tone="text-sky-700" />
                      <td className="px-1 py-2 tabular-nums">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">{row.amount == null ? "—" : money(row.amount)}</span>
                          {row.adjusted ? <AdjustedBadge /> : null}
                        </div>
                      </td>
                      <td className="px-1 py-2 tabular-nums">
                        {row.paid ? (
                          <span className="text-foreground">{money(row.extra)}</span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Extra for ${row.employee.fullName}`}
                            value={row.extra}
                            disabled={locked}
                            onChange={(event) => setDraft(row.employee.id, "extra", event.target.value)}
                            onBlur={() => commitField(row, "extra")}
                            className={cellInputClassName}
                          />
                        )}
                        {row.dutyPay > 0 ? (
                          <p className="mt-0.5 text-[10px] leading-tight text-success" title={`Duty pay ${money(row.dutyPay)}`}>
                            Duty {plainMoney(row.dutyPay)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-1 py-2 tabular-nums">
                        {row.paid ? (
                          <span className="text-foreground">{money(row.deduction)}</span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Deduction for ${row.employee.fullName}`}
                            value={row.deduction}
                            disabled={locked}
                            onChange={(event) => setDraft(row.employee.id, "deduction", event.target.value)}
                            onBlur={() => commitField(row, "deduction")}
                            className={cellInputClassName}
                          />
                        )}
                      </td>
                      <td
                        className={`px-1 py-2 font-medium tabular-nums ${
                          row.net != null && row.net < 0 ? "text-absent" : "text-foreground"
                        }`}
                      >
                        {row.net == null ? "—" : money(row.net)}
                      </td>
                      <td className="px-1 py-2">
                        <StatusPill status={row.status} />
                      </td>
                      <td className="px-1 py-2">
                        <div className="flex flex-wrap items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => openSlip(row)}
                            disabled={row.amount == null || slipId === row.employee.id}
                            aria-label={`Preview salary slip for ${row.employee.fullName}`}
                            title="Preview salary slip"
                            className="inline-flex h-6 shrink-0 items-center justify-center rounded-full border border-primary px-1.5 text-[10px] font-semibold text-primary transition hover:bg-primary/10 disabled:opacity-40"
                          >
                            {slipId === row.employee.id ? "…" : "Slip"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingId(row.employee.id)}
                            aria-label={`View ${row.employee.fullName} salary`}
                            title="View details"
                            className={`${iconButtonClassName} border-primary bg-primary text-white hover:bg-primary-hover`}
                          >
                            <EyeIcon />
                          </button>
                          {!row.paid && !row.noSalary ? (
                            <button
                              type="button"
                              onClick={() => openAdjust(row)}
                              disabled={busy || row.amount == null}
                              aria-label={`Adjust amount for ${row.employee.fullName}`}
                              title="Adjust amount and note"
                              className={`${iconButtonClassName} border-theme-border text-primary hover:bg-primary/10`}
                            >
                              <PencilIcon />
                            </button>
                          ) : null}
                          {!row.paid && !row.noSalary ? (
                            <button
                              type="button"
                              onClick={() => {
                                setPaidError("");
                                setPendingPaidId(row.employee.id);
                              }}
                              aria-label={`Mark ${row.employee.fullName} salary as paid`}
                              title="Mark paid"
                              className={`${iconButtonClassName} border-success/40 text-success hover:bg-success/10`}
                            >
                              <CheckIcon />
                            </button>
                          ) : null}
                          {row.saved && !row.paid ? (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError("");
                                setPendingDelete(row);
                              }}
                              aria-label={`Delete ${row.employee.fullName} salary`}
                              title="Delete salary"
                              className={`${iconButtonClassName} border-absent/40 text-absent hover:bg-absent/10`}
                            >
                              <TrashIcon />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
        ) : null}

        <div className="flex flex-col gap-3 border-t border-theme-border px-4 py-3.5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            Showing {showingFrom} to {showingTo} of {filtered.length} entries
          </p>
          <div className="flex items-center gap-1">
            <PagerButton disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
              Previous
            </PagerButton>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((number) => (
              <button
                key={number}
                type="button"
                onClick={() => setPage(number)}
                aria-current={number === page ? "page" : undefined}
                className={
                  number === page
                    ? "h-8 min-w-8 rounded-md bg-primary px-2.5 text-sm font-medium text-white"
                    : "h-8 min-w-8 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-sidebar"
                }
              >
                {number}
              </button>
            ))}
            <PagerButton disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>
              Next
            </PagerButton>
          </div>
        </div>
      </section>

      {slipPreview ? (
        <SlipPreview
          name={slipPreview.name}
          period={slipPreview.period}
          url={slipPreview.url}
          frameRef={slipFrameRef}
          error={slipError}
          onClose={closeSlip}
          onDownload={downloadSlipFile}
          onPrint={printSlip}
        />
      ) : null}

      {pendingPaid ? (
        <ConfirmDialog
          title={`Mark ${pendingPaid.employee.fullName}'s salary as paid?`}
          message={`This sets the ${monthLabel} ${year} salary to paid and uses today’s date as the payment date.`}
          confirmLabel="Mark paid"
          pendingLabel="Saving…"
          error={paidError}
          pending={Boolean(savingIds[pendingPaid.employee.id]) || updating}
          onCancel={() => {
            if (!savingIds[pendingPaid.employee.id]) setPendingPaidId(null);
          }}
          onConfirm={confirmMarkPaid}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title={`Delete ${pendingDelete.employee.fullName}'s salary?`}
          message={`This removes the saved ${monthLabel} ${year} salary. The employee stays in the list. This cannot be undone.`}
          error={deleteError}
          pending={deleting}
          onCancel={() => {
            if (!deleting) setPendingDelete(null);
          }}
          onConfirm={confirmDelete}
        />
      ) : null}

      {adjusting ? (
        <AdjustDialog
          name={adjusting.employee.fullName}
          autoAmount={adjusting.autoAmount}
          amount={adjustAmount}
          note={adjustNote}
          canReset={adjusting.adjusted}
          error={adjustError}
          pending={Boolean(savingIds[adjusting.employee.id])}
          onAmount={setAdjustAmount}
          onNote={setAdjustNote}
          onCancel={() => {
            if (!savingIds[adjusting.employee.id]) setAdjustingId(null);
          }}
          onSave={() => saveAdjustment(false)}
          onReset={() => saveAdjustment(true)}
        />
      ) : null}

      {viewing ? <SalaryView row={viewing} period={`${monthLabel} ${year}`} onClose={() => setViewingId(null)} /> : null}
    </div>
  );
}

function newerSalary(server, local) {
  if (!server) return local || null;
  if (!local) return server;
  return Date.parse(local.updatedAt || 0) > Date.parse(server.updatedAt || 0) ? local : server;
}

function salaryBreakdown(row) {
  const attendanceMonth = row.attendanceMonth || row.calculated?.attendanceMonth || "";
  const fromPeriod =
    attendanceMonth && row.employee
      ? monthlySalary(row.employee, attendanceMonth)
      : 0;
  const candidates = [row.calculated?.baseSalary, fromPeriod, row.employee.currentSalary];
  const base = Number(candidates.find((value) => Number(value) > 0)) || 0;
  const daily = base / SALARY_DAY_DIVISOR;
  const absentDays = Number(row.absent) || 0;
  const unmarkedDays = Number(row.unmarked) || 0;
  const unpaidHolidayDays = Number(row.unpaidHoliday) || 0;
  const beforeJoiningDays = Number(row.beforeJoining) || 0;
  const halfDays = Number(row.halfDay) || 0;
  const absentCut = absentDays * daily;
  const unmarkedCut = unmarkedDays * daily;
  const unpaidCut = unpaidHolidayDays * daily;
  const beforeJoiningCut = beforeJoiningDays * daily;
  const halfCut = halfDays * (daily / 2);
  const totalCut =
    row.noSalary || row.autoAmount == null || base <= 0
      ? row.noSalary
        ? 0
        : absentCut + unmarkedCut + unpaidCut + beforeJoiningCut + halfCut
      : Math.max(0, base - Number(row.autoAmount));
  return {
    base,
    daily,
    absentDays,
    unmarkedDays,
    unpaidHolidayDays,
    beforeJoiningDays,
    halfDays,
    absentCut,
    unmarkedCut,
    unpaidCut,
    beforeJoiningCut,
    halfCut,
    totalCut,
  };
}

function CountCell({ value, tone }) {
  return (
    <td className={`px-0.5 py-2 text-center text-xs font-medium ${tone}`}>{value == null ? "—" : value}</td>
  );
}

function SummaryCard({ label, period, value, tone }) {
  return (
    <article className="rounded-xl border border-theme-border bg-card px-5 py-4 shadow-sm">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-sm text-muted">{period}</p>
      <p className={`mt-1 text-3xl font-semibold ${tone}`}>{value}</p>
    </article>
  );
}

function StatusPill({ status }) {
  if (status === "none") {
    return (
      <span className="inline-flex rounded-full bg-sidebar px-2 py-0.5 text-[10px] font-medium leading-tight text-muted">
        No salary
      </span>
    );
  }
  const pending = status !== "paid";
  return (
    <span
      className={
        pending
          ? "inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium leading-tight text-amber-700"
          : "inline-flex rounded-full bg-success/10 px-2 py-0.5 text-[10px] font-medium leading-tight text-success"
      }
    >
      {pending ? "Pending" : "Paid"}
    </span>
  );
}

function SlipPreview({ name, period, url, frameRef, error, onClose, onDownload, onPrint }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button type="button" aria-label="Close salary slip" className="absolute inset-0 bg-foreground/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="salary-slip-title"
        className="relative flex h-[min(92vh,920px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-theme-border bg-card shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-border px-4 py-3">
          <div className="min-w-0">
            <h2 id="salary-slip-title" className="text-lg font-semibold text-foreground">
              Salary slip
            </h2>
            <p className="truncate text-sm text-muted">
              {name} · {period}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDownload}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover"
            >
              Download PDF
            </button>
            <button
              type="button"
              onClick={onPrint}
              className="rounded-xl border border-theme-border bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:bg-sidebar"
            >
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close salary slip"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border text-lg text-foreground transition hover:bg-sidebar"
            >
              ×
            </button>
          </div>
        </div>
        {error ? (
          <p className="px-4 py-2 text-sm text-absent" role="alert">
            {error}
          </p>
        ) : null}
        <iframe ref={frameRef} title={`Salary slip for ${name}`} src={url} className="min-h-0 w-full flex-1 bg-white" />
      </div>
    </div>
  );
}

function AdjustedBadge() {
  return (
    <span className="inline-flex w-fit rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-primary uppercase">
      Adjusted
    </span>
  );
}

function AdjustDialog({
  name,
  autoAmount,
  amount,
  note,
  canReset,
  error,
  pending,
  onAmount,
  onNote,
  onCancel,
  onSave,
  onReset,
}) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && !pending) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, pending]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close amount adjustment" className="absolute inset-0 bg-foreground/40" onClick={onCancel} disabled={pending} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="adjust-amount-title"
        className="relative w-full max-w-md rounded-2xl border border-theme-border bg-card p-6 shadow-sm"
      >
        <h2 id="adjust-amount-title" className="text-lg font-semibold text-foreground">
          Adjust amount for {name}
        </h2>
        <p className="mt-1 text-sm text-muted">The auto amount comes from attendance. Paid salaries stay locked.</p>
        <div className="mt-4 rounded-xl border border-theme-border bg-background px-3 py-2.5">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Auto amount</p>
          <p className="mt-1 text-lg font-semibold text-foreground">{autoAmount == null ? "—" : money(autoAmount)}</p>
        </div>
        <label className="mt-4 flex flex-col gap-1.5">
          <span className="text-sm font-medium text-foreground">Adjusted amount</span>
          <input
            type="number"
            min="0"
            step="0.01"
            required
            autoFocus
            value={amount}
            onChange={(event) => onAmount(event.target.value)}
            className="w-full rounded-md border border-theme-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
        </label>
        <label className="mt-4 flex flex-col gap-1.5">
          <span className="text-sm font-medium text-foreground">Note</span>
          <textarea
            value={note}
            maxLength={500}
            rows={3}
            onChange={(event) => onNote(event.target.value)}
            placeholder="Write a note about this salary"
            className="w-full rounded-md border border-theme-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
        </label>
        {error ? (
          <p className="mt-2 text-sm text-absent" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          {canReset ? (
            <button
              type="button"
              onClick={onReset}
              disabled={pending}
              className="rounded-xl px-3 py-2.5 text-sm font-medium text-primary transition hover:bg-primary/10 disabled:opacity-60"
            >
              Reset to Auto
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="rounded-xl border border-theme-border bg-card px-5 py-2.5 text-sm font-medium text-foreground disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending || autoAmount == null}
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
            >
              {pending ? "Saving…" : "Save adjustment"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function SalaryView({ row, period, onClose }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const attendanceLabel = row.attendanceMonth
    ? `${monthName(row.attendanceMonth.slice(5, 7))} ${row.attendanceMonth.slice(0, 4)}`
    : "—";
  const statusLabel = row.status === "paid" ? "Paid" : row.status === "none" ? "No salary" : "Pending";
  const breakdown = salaryBreakdown(row);
  const dayText = (count) => `${count} day${count === 1 ? "" : "s"}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close salary details" className="absolute inset-0 bg-foreground/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="salary-view-title"
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-theme-border bg-card p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 id="salary-view-title" className="text-lg font-semibold text-foreground">
                Salary details
              </h2>
              {row.adjusted ? <AdjustedBadge /> : null}
            </div>
            <p className="mt-0.5 text-sm text-muted">
              {[row.employee.fullName, row.employee.designation, row.employee.department].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="text-right text-xs text-muted">
            <p>
              Salary month: <span className="font-medium text-foreground">{period}</span>
            </p>
            <p>
              Attendance month: <span className="font-medium text-foreground">{attendanceLabel}</span>
            </p>
          </div>
        </div>

        <ViewSection title={`${attendanceLabel} attendance`}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <AttendanceStat label="Present" value={row.present} tone="text-success" />
            <AttendanceStat label="Absent" value={row.absent} tone="text-absent" />
            <AttendanceStat label="Unmarked" value={row.unmarked} tone="text-absent" />
            <AttendanceStat label="Unpaid holiday" value={row.unpaidHoliday} tone="text-absent" />
            <AttendanceStat label="Leave" value={row.leave} tone="text-amber-700" />
            <AttendanceStat label="Half day" value={row.halfDay} tone="text-sky-700" />
          </div>
        </ViewSection>

        <ViewSection title="Salary calculation">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
            <ViewItem label="Base salary" value={money(breakdown.base)} />
            <ViewItem label="Daily rate (÷ 30)" value={money(breakdown.daily)} />
            <ViewItem
              label={`Before Joining Cut (${dayText(breakdown.beforeJoiningDays)})`}
              value={`- ${money(breakdown.beforeJoiningCut)}`}
              tone="text-absent"
            />
            <ViewItem
              label={`Absent cut (${dayText(breakdown.absentDays)})`}
              value={`- ${money(breakdown.absentCut)}`}
              tone="text-absent"
            />
            <ViewItem
              label={`Unmarked cut (${dayText(breakdown.unmarkedDays)})`}
              value={`- ${money(breakdown.unmarkedCut)}`}
              tone="text-absent"
            />
            <ViewItem
              label={`Unpaid holiday cut (${dayText(breakdown.unpaidHolidayDays)})`}
              value={`- ${money(breakdown.unpaidCut)}`}
              tone="text-absent"
            />
            <ViewItem
              label={`Half day cut (${dayText(breakdown.halfDays)})`}
              value={`- ${money(breakdown.halfCut)}`}
              tone="text-absent"
            />
            <ViewItem label="Total attendance cut" value={`- ${money(breakdown.totalCut)}`} tone="text-absent" />
            <ViewItem label="Auto amount" value={row.autoAmount == null ? "—" : money(row.autoAmount)} />
            <ViewItem label="Amount" value={row.amount == null ? "—" : money(row.amount)} strong />
          </dl>
        </ViewSection>

        <ViewSection title="Payment">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
            <ViewItem label="Extra" value={money(row.extra)} />
            <ViewItem
              label="Duty pay"
              value={row.dutyPay > 0 ? `${money(row.dutyPay)} (${dayText(row.dutyDays)})` : money(0)}
            />
            <ViewItem label="Deduction" value={money(row.deduction)} />
            <ViewItem label="Net salary" value={row.net == null ? "—" : money(row.net)} strong tone="text-primary" />
            <ViewItem label="Status" value={statusLabel} />
            <ViewItem label="Payment date" value={formatDisplayDate(row.paymentDate)} />
            <div className="col-span-2 sm:col-span-3">
              <ViewItem label="Note" value={row.note || "—"} />
            </div>
          </dl>
        </ViewSection>

        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-primary px-5 py-2 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function ViewSection({ title, children }) {
  return (
    <section className="mt-4">
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      <div className="rounded-xl border border-theme-border bg-background/50 p-3">{children}</div>
    </section>
  );
}

function ViewItem({ label, value, tone = "text-foreground", strong = false }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 text-sm ${strong ? "font-semibold" : "font-medium"} ${tone}`}>{value}</dd>
    </div>
  );
}

function AttendanceStat({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-theme-border bg-card px-3 py-1.5">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className={`text-lg font-semibold ${tone}`}>{value == null ? "—" : value}</p>
    </div>
  );
}

function YearField({ value, years, onChange }) {
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(value);

  useEffect(() => {
    setText(value);
  }, [value]);

  useEffect(() => {
    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, []);

  const suggestions = useMemo(() => suggestionYears(text, value, years), [text, value, years]);

  function commit(next) {
    const yearText = String(next);
    setText(yearText);
    onChange(yearText);
    setOpen(false);
  }

  function commitText() {
    const term = text.trim();
    if (isYear(term)) {
      commit(Number(term));
      return;
    }
    setText(value);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="relative">
      <input
        value={text}
        aria-label="Year"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        inputMode="numeric"
        onMouseDown={() => setOpen(true)}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value.replace(/\D/g, "").slice(0, 4));
          setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            if (suggestions.length === 1) commit(suggestions[0]);
            else commitText();
          }
          if (event.key === "Escape") {
            setText(value);
            setOpen(false);
          }
        }}
        onBlur={(event) => {
          if (rootRef.current?.contains(event.relatedTarget)) return;
          commitText();
        }}
        className={`${controlClassName} w-28`}
      />
      {open ? (
        <ul role="listbox" aria-label="Years" className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-theme-border bg-card py-1 shadow-sm">
          {suggestions.map((item) => (
            <li key={item}>
              <button
                type="button"
                role="option"
                aria-selected={String(item) === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => commit(item)}
                className={
                  String(item) === value
                    ? "w-full bg-primary px-3 py-1.5 text-left text-sm font-medium text-white"
                    : "w-full px-3 py-1.5 text-left text-sm text-foreground hover:bg-sidebar"
                }
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function suggestionYears(text, selected, defaults) {
  const term = text.trim();
  const editing = term !== String(selected);
  const matches = editing ? defaults.filter((item) => String(item).startsWith(term)) : [...defaults];
  const chosen = Number(selected);
  if (!editing && Number.isInteger(chosen) && !matches.includes(chosen)) matches.push(chosen);
  if (isYear(term) && !matches.includes(Number(term))) matches.push(Number(term));
  return matches.sort((left, right) => left - right);
}

function isYear(value) {
  if (!/^\d{4}$/.test(value)) return false;
  const year = Number(value);
  return year >= 1000 && year <= 9999;
}

function PagerButton({ children, disabled, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-md px-2.5 py-1.5 text-sm font-medium text-foreground transition hover:bg-sidebar disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 20h9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7h16M10 11v6M14 11v6" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
    </svg>
  );
}