"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useGetAttendanceQuery } from "@/features/attendance/attendanceApi";
import { useGetAttendancePolicyQuery } from "@/features/attendance/attendancePolicyApi";
import { calendarKind, displayAttendance } from "@/features/attendance/display";
import { DEFAULT_WEEKLY_OFF_DAYS, isWeeklyOffKey, normalizeWeeklyOffDays } from "@/features/attendance/weeklyOff";
import { isEmployeeEmployedInCalendarMonth } from "@/features/employees/eligibility";
import { useGetEmployeesQuery } from "@/features/employees/employeesApi";
import { useGetHolidaysQuery } from "@/features/holidays/holidaysApi";
import { useGetOrganizationQuery } from "@/features/organization/organizationApi";
import {
  attendancePeriodLabel,
  buildEmployeeAttendanceDays,
  downloadEmployeeAttendanceReportPdf,
} from "@/features/reports/employeeAttendanceReportPdf";
import { apiErrorMessage, localDateKey } from "@/lib/format";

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

// Cards shown after "Average attendance" and "Employees".
const STATUS_CARDS = [
  { key: "present", label: "Present", tone: "text-success" },
  { key: "absent", label: "Absent", tone: "text-absent" },
  { key: "unmarked", label: "Unmarked", tone: "text-muted" },
  { key: "leave", label: "Leave", tone: "text-amber-700" },
  { key: "half-day", label: "Half day", tone: "text-sky-700" },
  { key: "weekly-off", label: "Weekly off", tone: "text-foreground" },
  { key: "paid-holiday", label: "Paid holidays", tone: "text-success" },
  { key: "unpaid-holiday", label: "Unpaid", tone: "text-absent" },
  { key: "holiday-duty", label: "Holiday duty", tone: "text-primary" },
  { key: "weekly-off-duty", label: "Weekly off duty", tone: "text-primary" },
];

// Cards shown in the summary panel (other statuses are still counted, just not shown).
const SUMMARY_KEYS = ["present", "absent", "unmarked", "leave", "half-day", "unpaid-holiday"];

const controlClassName =
  "h-9 rounded-md border border-theme-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary";

function monthName(value) {
  return MONTHS.find((item) => item.value === value)?.label || "";
}

function attendanceRate(counts) {
  const marked = counts.present + counts.absent + counts.leave + counts["half-day"];
  if (marked === 0) return null;
  return Math.round(((counts.present + counts["half-day"] * 0.5) / marked) * 100);
}

function emptyCounts() {
  const counts = {};
  STATUS_CARDS.forEach((item) => {
    counts[item.key] = 0;
  });
  return counts;
}

function holidayTypes(holidays) {
  const types = new Map();
  for (const item of holidays || []) {
    if (typeof item === "string") {
      if (item) types.set(item, "paid");
    } else if (item?.date) {
      types.set(item.date, item.type === "unpaid" ? "unpaid" : "paid");
    }
  }
  return types;
}

function reportMonthCounts(employee, records, holidays, monthKey, today, weeklyOffDays) {
  const counts = emptyCounts();
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  if (!year || month < 1 || month > 12) return counts;

  const last = new Date(year, month, 0).getDate();
  const periodStart = `${monthKey}-01`;
  const periodEnd = `${monthKey}-${String(last).padStart(2, "0")}`;
  const joining = String(employee?.joiningDate || "");
  if (joining && joining > periodEnd) return counts;

  const countedFrom =
    joining && joining >= periodStart && joining <= periodEnd ? joining : periodStart;
  const holidayType = holidayTypes(holidays);

  const byDate = new Map();
  for (const record of records) {
    if (record.employeeId !== employee.id) continue;
    if (!record.date || record.date < countedFrom || record.date > periodEnd) continue;
    byDate.set(record.date, record);
  }

  const startDay = Number(countedFrom.slice(8, 10));
  for (let day = startDay; day <= last; day += 1) {
    const date = `${monthKey}-${String(day).padStart(2, "0")}`;
    if (today && date > today) continue;

    const record = byDate.get(date);
    const status = record?.status || "";
    const offType = holidayType.get(date) || "";
    const weeklyOff = isWeeklyOffKey(date, weeklyOffDays);
    const { kind } = calendarKind(date, holidays, weeklyOffDays);

    if (status === "present" && record?.dutyApproval === "approved") {
      if (offType) counts["holiday-duty"] += 1;
      else if (weeklyOff) counts["weekly-off-duty"] += 1;
    }

    const shown = displayAttendance(status, date, holidays, weeklyOffDays);
    if (shown?.label === "Weekly Off") {
      counts["weekly-off"] += 1;
      continue;
    }

    if (kind === "holiday") {
      if (offType === "unpaid") {
        if (status === "present") {
          counts.present += 1;
          continue;
        }
        if (status === "leave") {
          counts.leave += 1;
          continue;
        }
        if (status === "half-day") {
          counts["half-day"] += 1;
          continue;
        }
        counts["unpaid-holiday"] += 1;
        continue;
      }
      if (status === "present") {
        counts.present += 1;
        continue;
      }
      if (status === "leave") {
        counts.leave += 1;
        continue;
      }
      if (status === "half-day") {
        counts["half-day"] += 1;
        continue;
      }
      counts["paid-holiday"] += 1;
      continue;
    }

    if (weeklyOff) {
      counts["weekly-off"] += 1;
      continue;
    }

    if (status === "present") counts.present += 1;
    else if (status === "leave") counts.leave += 1;
    else if (status === "half-day") counts["half-day"] += 1;
    else if (status === "absent") counts.absent += 1;
    else counts.unmarked += 1;
  }

  return counts;
}

export default function EmployeeAttendanceReportPage() {
  const today = localDateKey();
  const [month, setMonth] = useState(today.slice(5, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [query, setQuery] = useState("");
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(1);
  const [pdfEmployeeId, setPdfEmployeeId] = useState(null);
  const [pdfError, setPdfError] = useState("");
  const monthKey = `${year}-${month}`;
  const monthLabel = monthName(month);
  const defaultYears = useMemo(() => {
    const current = Number(today.slice(0, 4));
    return Array.from({ length: 6 }, (_, index) => current + index);
  }, [today]);

  const {
    data: employeeData,
    isLoading: loadingEmployees,
    isError: employeesFailed,
    error: employeesError,
  } = useGetEmployeesQuery();
  const {
    data: attendance,
    isLoading: loadingAttendance,
    isError: attendanceFailed,
    error: attendanceError,
  } = useGetAttendanceQuery({ month: monthKey });
  const { data: holidays = EMPTY_LIST, isLoading: loadingHolidays } = useGetHolidaysQuery();
  const { data: attendancePolicy } = useGetAttendancePolicyQuery();
  const { data: organization } = useGetOrganizationQuery();
  const weeklyOffDays = useMemo(
    () => normalizeWeeklyOffDays(attendancePolicy?.weeklyOffDays ?? DEFAULT_WEEKLY_OFF_DAYS),
    [attendancePolicy?.weeklyOffDays],
  );

  const employees = employeeData ?? EMPTY_LIST;
  const records = attendance?.records ?? EMPTY_LIST;
  const loading = loadingEmployees || loadingAttendance || loadingHolidays;

  const rows = useMemo(() => {
    return employees
      .filter((employee) => isEmployeeEmployedInCalendarMonth(employee, year, month))
      .map((employee) => {
        const counts = reportMonthCounts(employee, records, holidays, monthKey, today, weeklyOffDays);
        return {
          id: employee.id,
          name: employee.fullName,
          department: employee.department || "",
          designation: employee.designation || "",
          counts,
          percentage: attendanceRate(counts),
        };
      })
      .sort((left, right) => left.name.localeCompare(right.name));
  }, [employees, records, holidays, monthKey, today, weeklyOffDays]);

  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      [row.name, row.department, row.designation].join(" ").toLowerCase().includes(term),
    );
  }, [rows, query]);

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const startIndex = visible.length === 0 ? 0 : (page - 1) * pageSize;
  const pageRows = visible.slice(startIndex, startIndex + pageSize);
  const showingFrom = visible.length === 0 ? 0 : startIndex + 1;
  const showingTo = startIndex + pageRows.length;

  async function downloadRowPdf(row) {
    const employee = employees.find((item) => item.id === row.id);
    if (!employee) return;
    setPdfError("");
    setPdfEmployeeId(row.id);
    try {
      const days = buildEmployeeAttendanceDays(
        employee,
        records,
        holidays,
        monthKey,
        today,
        weeklyOffDays,
      );
      await downloadEmployeeAttendanceReportPdf({
        organization,
        employee,
        periodLabel: attendancePeriodLabel(monthKey),
        monthKey,
        counts: row.counts,
        attendanceRate: row.percentage,
        days,
      });
    } catch (error) {
      setPdfError(error instanceof Error ? error.message : "Could not create PDF");
    } finally {
      setPdfEmployeeId(null);
    }
  }

  const totals = useMemo(() => {
    const counts = emptyCounts();
    rows.forEach((row) => {
      STATUS_CARDS.forEach((item) => {
        counts[item.key] += row.counts[item.key];
      });
    });
    const rated = rows.map((row) => row.percentage).filter((value) => value !== null);
    const average =
      rated.length === 0 ? null : Math.round(rated.reduce((sum, value) => sum + value, 0) / rated.length);
    return { counts, average };
  }, [rows]);

  return (
    <div className="flex flex-col gap-5">
      <header>
        <nav className="mb-3 flex items-center gap-1.5 text-sm text-muted" aria-label="Breadcrumb">
          <Link href="/dashboard" className="font-medium text-primary hover:text-primary-hover">
            Dashboard
          </Link>
          <ChevronIcon />
          <span>Reports</span>
          <ChevronIcon />
          <span className="text-foreground">Employee Attendance</span>
        </nav>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Employee Attendance</h1>
        <p className="mt-1 text-sm text-muted">
          Monthly attendance for the team. A present day counts fully and a half day counts as half.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <SummaryCard
          label="Average attendance"
          period={`${monthLabel} ${year}`}
          value={loading ? "—" : totals.average === null ? "—" : `${totals.average}%`}
          tone="text-primary"
        />
        <SummaryCard
          label="Employees"
          period={`${monthLabel} ${year}`}
          value={loading ? "—" : String(rows.length)}
          tone="text-foreground"
        />
        {STATUS_CARDS.filter((item) => SUMMARY_KEYS.includes(item.key)).map((item) => (
          <SummaryCard
            key={item.key}
            label={item.label}
            period={`${monthLabel} ${year}`}
            value={loading ? "—" : String(totals.counts[item.key])}
            tone={item.tone}
          />
        ))}
      </div>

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
            <select
              value={month}
              onChange={(event) => {
                setMonth(event.target.value);
                setPage(1);
              }}
              className={controlClassName}
              aria-label="Month"
            >
              {MONTHS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <div className="w-28">
              <YearField
                value={year}
                years={defaultYears}
                onChange={(next) => {
                  setYear(next);
                  setPage(1);
                }}
              />
            </div>
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search..."
              aria-label="Search employees"
              className={`${controlClassName} w-full sm:w-52`}
            />
          </div>
        </div>

        {loading ? <p className="p-6 text-sm text-muted">Loading attendance…</p> : null}
        {employeesFailed ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(employeesError, "Could not load employees")}
          </p>
        ) : null}
        {attendanceFailed ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(attendanceError, "Could not load attendance")}
          </p>
        ) : null}
        {!loading && !employeesFailed && rows.length === 0 ? (
          <p className="p-6 text-sm text-muted">
            No employees yet.{" "}
            <Link href="/employees" className="font-medium text-primary">
              Add an employee
            </Link>
          </p>
        ) : null}
        {!loading && rows.length > 0 && visible.length === 0 ? (
          <p className="p-6 text-sm text-muted">No employees match this search.</p>
        ) : null}

        {pdfError ? (
          <p className="border-b border-theme-border px-4 py-2 text-sm text-absent" role="alert">
            {pdfError}
          </p>
        ) : null}
        {visible.length > 0 ? (
          <table className="w-full table-fixed text-left text-xs leading-snug">
            <thead className="text-[10px] tracking-wide text-muted uppercase">
              <tr className="border-b border-theme-border">
                <th className="w-[4%] px-1 py-2 font-semibold">S.No</th>
                <th className="w-[18%] px-1.5 py-2 font-semibold">Employee</th>
                <th className="w-[8%] px-1 py-2 font-semibold">Department</th>
                <th className="w-[5%] px-0.5 py-2 text-center font-semibold">Present</th>
                <th className="w-[5%] px-0.5 py-2 text-center font-semibold">Absent</th>
                <th className="w-[4.5%] px-0.5 py-2 text-center font-semibold">Leave</th>
                <th className="w-[5%] px-0.5 py-2 text-center font-semibold">Half day</th>
                <th className="w-[5%] px-0.5 py-2 text-center font-semibold">Unmarked</th>
                <th className="w-[5.5%] px-0.5 py-2 text-center font-semibold">Weekly Off</th>
                <th className="w-[6%] px-0.5 py-2 text-center font-semibold leading-tight">Paid Holidays</th>
                <th className="w-[6.5%] px-0.5 py-2 text-center font-semibold leading-tight">Unpaid Holidays</th>
                <th className="w-[5.5%] px-0.5 py-2 text-center font-semibold leading-tight">Holiday Duty</th>
                <th className="w-[6%] px-0.5 py-2 text-center font-semibold leading-tight">Weekly Off Duty</th>
                <th className="w-[11.5%] px-1 py-2 font-semibold">Attendance</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((row, index) => (
                <tr key={row.id} className="border-b border-theme-border last:border-b-0">
                  <td className="px-1 py-2 text-muted">{startIndex + index + 1}</td>
                  <td className="px-1.5 py-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                        {initials(row.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{row.name}</p>
                        <p className="truncate text-[11px] text-muted">{row.designation || "No designation"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="truncate px-1 py-2 text-foreground">{row.department || "—"}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-success">{row.counts.present}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-absent">{row.counts.absent}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-amber-700">{row.counts.leave}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-sky-700">{row.counts["half-day"]}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-muted">{row.counts.unmarked}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-foreground">{row.counts["weekly-off"]}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-success">{row.counts["paid-holiday"]}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-absent">{row.counts["unpaid-holiday"]}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-primary">{row.counts["holiday-duty"]}</td>
                  <td className="px-0.5 py-2 text-center font-medium text-primary">{row.counts["weekly-off-duty"]}</td>
                  <td className="px-1 py-2">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <Percentage value={row.percentage} />
                      <button
                      type="button"
                      disabled={pdfEmployeeId === row.id}
                      onClick={() => downloadRowPdf(row)}
                      aria-busy={pdfEmployeeId === row.id}
                      className="inline-flex w-fit items-center gap-1 rounded-md text-[11px] font-medium text-primary hover:text-primary-hover disabled:opacity-50"
                    >
                      <DownloadIcon />
                      {pdfEmployeeId === row.id ? "Preparing…" : "Download PDF"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        <div className="flex flex-col gap-3 border-t border-theme-border px-4 py-3.5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            Showing {showingFrom} to {showingTo} of {visible.length} entries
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
            <PagerButton
              disabled={page >= pageCount}
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </PagerButton>
          </div>
        </div>
      </section>
    </div>
  );
}

function SummaryCard({ label, period, value, tone }) {
  return (
    <article className="rounded-xl border border-theme-border bg-card px-4 py-3 shadow-sm">
      <p className="truncate text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${tone}`}>{value}</p>
      <p className="mt-0.5 truncate text-xs text-muted">{period}</p>
    </article>
  );
}

function Percentage({ value }) {
  if (value === null) {
    return <span className="text-xs text-muted">—</span>;
  }
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <div className="h-1.5 min-w-0 flex-1 max-w-14 overflow-hidden rounded-full bg-sidebar">
        <div className="h-full rounded-full bg-primary" style={{ width: `${value}%` }} />
      </div>
      <span className="shrink-0 text-xs font-medium text-foreground">{value}%</span>
    </div>
  );
}

function initials(name) {
  const letters = String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "");
  return letters.join("") || "—";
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
        className={`${controlClassName} w-full`}
      />
      {open ? (
        <ul
          role="listbox"
          aria-label="Years"
          className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-md border border-theme-border bg-card py-1 shadow-sm"
        >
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

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v10m0 0 3-3m-3 3-3-3M5 18h14" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 text-muted" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
    </svg>
  );
}