"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useGetAttendanceQuery } from "@/features/attendance/attendanceApi";
import DutyReview from "@/features/attendance/DutyReview";
import { countedStatus, displayAttendance, offDatesInMonth } from "@/features/attendance/display";
import { DEFAULT_WEEKLY_OFF_DAYS, normalizeWeeklyOffDays } from "@/features/attendance/weeklyOff";
import { useGetHolidaysQuery } from "@/features/holidays/holidaysApi";
import {
  useDeleteEmployeeMutation,
  useGetEmployeeQuery,
} from "@/features/employees/employeesApi";
import { buildEmployeeLetterPdf, employmentTypeLabel, letterFileName, letterTitle, workLocationLabel } from "@/features/employees/employeeLetter";
import { useGetLetterTemplatesQuery } from "@/features/letters/letterTemplatesApi";
import { useGetOrganizationQuery } from "@/features/organization/organizationApi";
import { calculateSalary, monthName, netSalary, previousPeriod } from "@/features/salaries/calculate";
import { useGetSalariesQuery } from "@/features/salaries/salariesApi";
import ConfirmDialog from "@/components/ConfirmDialog";
import { apiErrorMessage, formatDisplayDate, localDateKey } from "@/lib/format";

const LETTER_TYPES = [
  { value: "appointment", label: "Appointment / Offer Letter" },
  { value: "experience", label: "Experience Letter" },
  { value: "salary", label: "Salary Certificate" },
];
const PAGE_SIZES = [5, 10, 15, 25, 50];
const ATTENDANCE_PAGE_SIZES = [5, 10, 15, 25, 50];
const selectClassName =
  "h-9 rounded-md border border-theme-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary";

const ATTENDANCE_META = [
  { status: "present", label: "Present", tone: "text-success", pill: "bg-success/10 text-success" },
  { status: "absent", label: "Absent", tone: "text-absent", pill: "bg-absent/10 text-absent" },
  { status: "leave", label: "Leave", tone: "text-amber-700", pill: "bg-amber-500/10 text-amber-700" },
  { status: "half-day", label: "Half Day", tone: "text-sky-700", pill: "bg-sky-500/10 text-sky-700" },
];

export default function EmployeeDetailPage() {
  const params = useParams();
  const id = params.id;
  const router = useRouter();
  const { data: employee, isLoading, isError, error } = useGetEmployeeQuery(id, {
    skip: !id,
  });
  const { data: attendance, isLoading: loadingAttendance } = useGetAttendanceQuery(
    { employeeId: id },
    { skip: !id, refetchOnMountOrArgChange: true },
  );
  const { data: salaries, isLoading: loadingSalaries } = useGetSalariesQuery(undefined, {
    skip: !id,
    refetchOnMountOrArgChange: true,
  });
  const { data: holidays = [], isLoading: loadingHolidays } = useGetHolidaysQuery();
  const organizationQuery = useGetOrganizationQuery();
  const weeklyOffDays = useMemo(
    () => normalizeWeeklyOffDays(organizationQuery.data?.weeklyOffDays ?? DEFAULT_WEEKLY_OFF_DAYS),
    [organizationQuery.data?.weeklyOffDays],
  );
  const templatesQuery = useGetLetterTemplatesQuery();
  const [deleteEmployee, { isLoading: deleting }] = useDeleteEmployeeMutation();
  const [deleteError, setDeleteError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [letterOpen, setLetterOpen] = useState(false);
  const [letterType, setLetterType] = useState(LETTER_TYPES[0].value);
  const [letterBusy, setLetterBusy] = useState(false);
  const [letterError, setLetterError] = useState("");
  const [letterPreview, setLetterPreview] = useState(null);
  const letterUrlRef = useRef("");
  const letterFrameRef = useRef(null);
  const today = localDateKey();
  const [monthKey, setMonthKey] = useState(today.slice(0, 7));
  const [attendancePageSize, setAttendancePageSize] = useState(5);
  const [attendancePage, setAttendancePage] = useState(1);
  const [salaryPageSize, setSalaryPageSize] = useState(5);
  const [salaryPage, setSalaryPage] = useState(1);
  const monthChosen = useRef(false);
  const seededEmployee = useRef("");
  const monthOptions = useMemo(
    () => monthChoices(
      attendance?.records || [],
      (salaries || []).filter((record) => record.employeeId === id),
      today.slice(0, 7),
      holidays,
      today,
    ),
    [attendance, salaries, id, today, holidays],
  );

  useEffect(() => {
    return () => {
      if (letterUrlRef.current) URL.revokeObjectURL(letterUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (seededEmployee.current !== id) {
      monthChosen.current = false;
      seededEmployee.current = id || "";
    }
    if (monthChosen.current || loadingSalaries || !id) return;
    const mine = (salaries || []).filter((record) => record.employeeId === id);
    monthChosen.current = true;
    if (!mine.length) return;
    const latest = [...mine].sort((left, right) => periodKey(right.year, right.month).localeCompare(periodKey(left.year, left.month)))[0];
    const attendanceKey = latest.attendanceMonth || previousPeriod(latest.year, latest.month)?.key || "";
    if (!attendanceKey || attendanceKey === monthKey) return;
    const [year, month] = monthKey.split("-");
    const pay = nextMonthKey(year, month);
    const currentHasSalary = mine.some(
      (record) => record.attendanceMonth === monthKey || periodKey(record.year, record.month) === pay,
    );
    if (currentHasSalary) return;
    setMonthKey(attendanceKey);
    setAttendancePage(1);
    setSalaryPage(1);
  }, [loadingSalaries, salaries, id, monthKey]);

  async function confirmDelete() {
    if (!employee) return;
    try {
      await deleteEmployee(id).unwrap();
      router.push("/employees");
      router.refresh();
    } catch (deleteFailure) {
      setDeleteError(apiErrorMessage(deleteFailure, "Could not delete employee"));
      setConfirming(false);
    }
  }

  async function continueLetter() {
    if (!employee || letterBusy) return;
    const type = letterType;
    setLetterBusy(true);
    setLetterError("");
    try {
      let organization = organizationQuery.data;
      try {
        const refreshed = await organizationQuery.refetch();
        if (refreshed.data) organization = refreshed.data;
      } catch {
        // Use the organization already loaded on the page.
      }
      let template;
      try {
        const refreshedTemplates = await templatesQuery.refetch();
        template = refreshedTemplates.data?.templates?.find((item) => item.type === type)?.body;
      } catch {
        template = templatesQuery.data?.templates?.find((item) => item.type === type)?.body;
      }
      const doc = await buildEmployeeLetterPdf({ employee, organization, type, template });
      const url = URL.createObjectURL(doc.output("blob"));
      if (letterUrlRef.current) URL.revokeObjectURL(letterUrlRef.current);
      letterUrlRef.current = url;
      setLetterPreview({
        url,
        fileName: letterFileName(employee, type),
        doc,
        title: letterTitle(type),
        name: employee.fullName,
      });
      setLetterOpen(false);
    } catch {
      setLetterError("Could not open the letter preview.");
    } finally {
      setLetterBusy(false);
    }
  }

  function closeLetterPreview() {
    if (letterUrlRef.current) URL.revokeObjectURL(letterUrlRef.current);
    letterUrlRef.current = "";
    setLetterPreview(null);
  }

  function downloadLetter() {
    if (!letterPreview) return;
    letterPreview.doc.save(letterPreview.fileName);
  }

  function printLetter() {
    const frame = letterFrameRef.current;
    if (!frame?.contentWindow) return;
    frame.contentWindow.focus();
    frame.contentWindow.print();
  }

  if (isLoading) {
    return <p className="text-sm text-muted">Loading employee…</p>;
  }

  if (isError || !employee) {
    return (
      <section className="rounded-xl border border-theme-border bg-card p-6 shadow-sm">
        <p className="text-sm text-absent" role="alert">
          {apiErrorMessage(error, "Employee not found")}
        </p>
        <Link href="/employees" className="mt-4 inline-block text-sm font-medium text-primary">
          Back to employees
        </Link>
      </section>
    );
  }

  const history = attendance?.records || [];
  const salaryHistory = (salaries || []).filter((record) => record.employeeId === id);
  const [attendanceYear, attendanceMonth] = monthKey.split("-");
  const payKey = nextMonthKey(attendanceYear, attendanceMonth);
  const payYear = payKey.slice(0, 4);
  const payMonth = payKey.slice(5, 7);
  const savedMonthAttendance = history.filter((record) => String(record.date || "").startsWith(monthKey));
  const monthAttendance = attendanceHistory(
    savedMonthAttendance,
    monthKey,
    holidays,
    employee.joiningDate,
    today,
    weeklyOffDays,
  );
  const salaryRows = [...salaryHistory].sort((left, right) =>
    periodKey(right.year, right.month).localeCompare(periodKey(left.year, left.month)),
  );
  const salaryRecord =
    salaryRows.find((record) => record.attendanceMonth === monthKey)
    || salaryRows.find((record) => periodKey(record.year, record.month) === payKey)
    || null;
  const calculated = calculateSalary({
    employee,
    year: payYear,
    month: payMonth,
    records: history,
    holidays,
    weeklyOffDays,
  });
  const periodCounts = salaryPeriodCounts(salaryRecord, calculated);
  const counts = Object.fromEntries(
    ATTENDANCE_META.map((item) => [
      item.status,
      monthAttendance.filter((record) => countedStatus(record.status, record.date, holidays, weeklyOffDays) === item.status)
        .length,
    ]),
  );
  const salaryFigures = salaryCardFigures(salaryRecord);
  const attendancePageCount = Math.max(1, Math.ceil(monthAttendance.length / attendancePageSize));
  const attendancePageNumber = Math.min(attendancePage, attendancePageCount);
  const attendanceStart = monthAttendance.length === 0 ? 0 : (attendancePageNumber - 1) * attendancePageSize;
  const attendanceRows = monthAttendance.slice(attendanceStart, attendanceStart + attendancePageSize);
  const salaryPageCount = Math.max(1, Math.ceil(salaryRows.length / salaryPageSize));
  const salaryPageNumber = Math.min(salaryPage, salaryPageCount);
  const salaryStart = salaryRows.length === 0 ? 0 : (salaryPageNumber - 1) * salaryPageSize;
  const salaryPageRows = salaryRows.slice(salaryStart, salaryStart + salaryPageSize);
  const attendanceLabel = `${monthName(attendanceMonth)} ${attendanceYear}`;
  const salaryLabel = payKey ? `${monthName(payMonth)} ${payYear}` : "the next month";

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        <Link href="/employees" className="font-medium text-primary">
          Employees
        </Link>
        <span> / {employee.fullName}</span>
      </p>

      <section className="rounded-xl border border-theme-border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar name={employee.fullName} src={employee.profileImage} />
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-semibold text-foreground">{employee.fullName}</h2>
              <p className="mt-1 text-sm text-muted">{employee.designation || "No designation"}</p>
              <div className="mt-2">
                <StatusPill status={employee.status} />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={`Letter for ${employee.fullName}`}
              title="Letter"
              onClick={() => {
                setLetterType(LETTER_TYPES[0].value);
                setLetterError("");
                setLetterOpen(true);
              }}
              className="inline-flex items-center rounded-lg border border-theme-border bg-card px-3 py-2 text-sm font-medium text-primary transition hover:bg-sidebar"
            >
              Letter
            </button>
            <Link
              href={`/employees/${employee.id}/edit`}
              aria-label={`Edit ${employee.fullName}`}
              title="Edit employee"
              className="inline-flex items-center gap-2 rounded-lg border border-theme-border bg-card px-3 py-2 text-sm font-medium text-primary transition hover:bg-sidebar"
            >
              <PencilIcon />
              Edit
            </Link>
            <button
              type="button"
              onClick={() => {
                setDeleteError("");
                setConfirming(true);
              }}
              className="rounded-lg border border-absent px-4 py-2 text-sm font-medium text-absent"
            >
              Delete employee
            </button>
          </div>
        </div>
      </section>

      {deleteError ? (
        <p className="text-sm text-absent" role="alert">
          {deleteError}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <InfoCard title="Personal information" subtitle="Contact and identity details.">
          <Detail label="Father name" value={employee.fatherName || "—"} />
          <Detail label="CNIC number" value={employee.cnicNumber || "—"} />
          <Detail label="Email" value={employee.email} />
          <Detail label="Phone" value={employee.phone || "—"} />
          <Detail label="Gender" value={formatGender(employee.gender)} />
          <Detail label="Date of birth" value={formatDisplayDate(employee.dateOfBirth)} />
          <Detail label="Address" value={employee.address || "—"} className="sm:col-span-2" />
        </InfoCard>
        <InfoCard title="Job information" subtitle="Role and employment details.">
          <Detail label="Designation" value={employee.designation || "—"} />
          <Detail label="Department" value={employee.department || "—"} />
          <Detail label="Joining date" value={formatDisplayDate(employee.joiningDate)} />
          <Detail label="Employment type" value={employmentTypeLabel(employee.employmentType) || "—"} />
          <Detail label="Work location" value={workLocationLabel(employee.workLocation) || "—"} />
          <Detail
            label="Status"
            value={employee.status === "active" ? "Active" : "Inactive"}
            tone={employee.status === "active" ? "text-success" : "text-muted"}
          />
          <Detail label="Current salary" value={formatMoney(employee.currentSalary)} />
          <Detail label="Increment salary" value={formatMoney(employee.incrementSalary)} />
          <Detail label="Increment date" value={formatDisplayDate(employee.incrementDate)} />
          <Detail
            label="Updated salary"
            value={formatMoney(employee.updatedSalary)}
            tone="text-primary"
          />
        </InfoCard>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-theme-border bg-card px-6 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-foreground">Attendance and salary</h3>
          <p className="text-sm text-muted">
            {attendanceLabel} attendance is paid in {salaryLabel}.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Month
          <select
            value={monthKey}
            onChange={(event) => {
              const nextKey = event.target.value;
              monthChosen.current = true;
              const pay = nextMonthKey(nextKey.slice(0, 4), nextKey.slice(5, 7));
              const index = salaryRows.findIndex(
                (record) => record.attendanceMonth === nextKey || periodKey(record.year, record.month) === pay,
              );
              setMonthKey(nextKey);
              setAttendancePage(1);
              setSalaryPage(index < 0 ? 1 : Math.floor(index / salaryPageSize) + 1);
            }}
            aria-label="Attendance month"
            className="h-9 rounded-md border border-theme-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary"
          >
            {monthOptions.map((key) => (
              <option key={key} value={key}>
                {monthName(key.slice(5, 7))} {key.slice(0, 4)}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <CalendarIcon />
            </span>
            <h3 className="text-lg font-semibold text-foreground">Attendance</h3>
          </div>
          <p className="text-sm font-medium text-muted">{attendanceLabel}</p>
        </div>
        <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-3 xl:grid-cols-6">
          <SummaryTile
            label="Present"
            value={loadingAttendance || loadingHolidays ? "—" : counts.present}
            cardClass="border-primary/15 bg-primary/5"
            iconClass="bg-primary"
            icon={<CheckIcon />}
          />
          <SummaryTile
            label="Absent"
            value={loadingAttendance || loadingHolidays ? "—" : counts.absent}
            cardClass="border-red-100 bg-red-50"
            iconClass="bg-absent"
            icon={<CrossIcon />}
          />
          <SummaryTile
            label="Leave"
            value={loadingAttendance || loadingHolidays ? "—" : counts.leave}
            cardClass="border-emerald-100 bg-emerald-50"
            iconClass="bg-success"
            icon={<PlaneIcon />}
          />
          <SummaryTile
            label="Half Day"
            value={loadingAttendance || loadingHolidays ? "—" : counts["half-day"]}
            cardClass="border-amber-100 bg-amber-50"
            iconClass="bg-amber-500"
            icon={<ClockIcon />}
          />
          <SummaryTile
            label="Unmarked"
            value={loadingAttendance || loadingHolidays || loadingSalaries ? "—" : periodCounts.unmarked}
            cardClass="border-red-100 bg-red-50"
            iconClass="bg-absent"
            icon={<UnmarkedIcon />}
          />
          <SummaryTile
            label="Unpaid"
            value={loadingAttendance || loadingHolidays || loadingSalaries ? "—" : periodCounts.unpaid}
            cardClass="border-red-100 bg-red-50"
            iconClass="bg-absent"
            icon={<UnpaidIcon />}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F3FF] px-5 py-3">
          <h4 className="text-sm font-semibold text-foreground">Attendance Days</h4>
          <EntriesSelect
            pageSize={attendancePageSize}
            sizes={ATTENDANCE_PAGE_SIZES}
            label="Attendance entries per page"
            onChange={(size) => {
              setAttendancePageSize(size);
              setAttendancePage(1);
            }}
          />
        </div>
        {loadingAttendance || loadingHolidays ? <p className="px-5 py-6 text-sm text-muted">Loading attendance…</p> : null}
        {!loadingAttendance && !loadingHolidays && monthAttendance.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">No attendance marked for {attendanceLabel}.</p>
        ) : null}
        {!loadingHolidays && monthAttendance.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F5F3FF] text-sm text-muted">
              <tr className="border-y border-theme-border">
                <th className="px-5 py-3 font-semibold">Date</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Approval</th>
                <th className="px-5 py-3 font-semibold">Note</th>
              </tr>
            </thead>
            <tbody>
              {attendanceRows.map((record) => {
                const display = displayAttendance(record.status, record.date, holidays, weeklyOffDays);
                const meta = ATTENDANCE_META.find((item) => item.status === record.status);
                return (
                  <tr key={record.id} className="border-b border-theme-border last:border-b-0">
                    <td className="whitespace-nowrap px-5 py-3 text-foreground">{formatDisplayDate(record.date)}</td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                          display?.pill || meta?.pill || "bg-sidebar text-muted"
                        }`}
                      >
                        {display?.label || meta?.label || record.status}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <DutyReview record={record} holidays={holidays} weeklyOffDays={weeklyOffDays} readOnly />
                    </td>
                    <td className="px-5 py-3 text-muted">{record.note || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
        {!loadingAttendance && !loadingHolidays ? (
          <TablePager
            page={attendancePageNumber}
            pageCount={attendancePageCount}
            total={monthAttendance.length}
            pageSize={attendancePageSize}
            noun="days"
            onPage={setAttendancePage}
          />
        ) : null}
      </section>

      <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <WalletIcon />
            </span>
            <h3 className="text-lg font-semibold text-foreground">Salary</h3>
          </div>
          <p className="text-sm text-muted">
            Based on {attendanceLabel} attendance, paid in {salaryLabel}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-3 xl:grid-cols-5">
          <SummaryTile
            label="Amount"
            value={loadingSalaries ? "—" : salaryMoney(salaryFigures?.amount)}
            cardClass="border-primary/15 bg-primary/5"
            iconClass="bg-primary"
            icon={<BagIcon />}
          />
          <SummaryTile
            label="Extra"
            value={loadingSalaries ? "—" : salaryMoney(salaryFigures?.extra)}
            cardClass="border-emerald-100 bg-emerald-50"
            iconClass="bg-success"
            icon={<PlusIcon />}
          />
          <SummaryTile
            label="Deduction"
            value={loadingSalaries ? "—" : salaryMoney(salaryFigures?.deduction)}
            cardClass="border-red-100 bg-red-50"
            iconClass="bg-absent"
            icon={<MinusIcon />}
          />
          <SummaryTile
            label="Net Salary"
            value={loadingSalaries ? "—" : salaryMoney(salaryFigures?.net)}
            cardClass="border-primary/15 bg-primary/5"
            iconClass="bg-primary"
            icon={<CalcIcon />}
          />
          <SummaryTile
            label="Status"
            value={loadingSalaries ? "—" : salaryStatusLabel(salaryFigures)}
            cardClass={salaryFigures?.status === "paid" ? "border-emerald-100 bg-emerald-50" : "border-amber-100 bg-amber-50"}
            iconClass={salaryFigures?.status === "paid" ? "bg-success" : "bg-amber-500"}
            icon={<CheckIcon />}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F3FF] px-5 py-3">
          <h4 className="text-sm font-semibold text-foreground">Salary History</h4>
          <EntriesSelect
            pageSize={salaryPageSize}
            label="Salary entries per page"
            onChange={(size) => {
              const index = salaryRows.findIndex((record) => record.year === payYear && record.month === payMonth);
              setSalaryPageSize(size);
              setSalaryPage(index < 0 ? 1 : Math.floor(index / size) + 1);
            }}
          />
        </div>
        {loadingSalaries ? <p className="px-5 py-6 text-sm text-muted">Loading salaries…</p> : null}
        {!loadingSalaries && salaryRows.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted">No salary records yet.</p>
        ) : null}
        {salaryRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px] leading-tight whitespace-nowrap">
              <thead className="bg-[#F5F3FF] text-muted">
                <tr className="border-y border-theme-border">
                  <th className="px-2 py-2 font-semibold">Salary Month</th>
                  <th className="px-1.5 py-2 text-center font-semibold">Present</th>
                  <th className="px-1.5 py-2 text-center font-semibold">Absent</th>
                  <th className="px-1.5 py-2 text-center font-semibold" title="Unmarked working days">Unmarked</th>
                  <th className="px-1.5 py-2 text-center font-semibold" title="Unpaid holidays">Unpaid</th>
                  <th className="px-1.5 py-2 text-center font-semibold">Leave</th>
                  <th className="px-1.5 py-2 text-center font-semibold">Half Day</th>
                  <th className="px-2 py-2 font-semibold">Amount</th>
                  <th className="px-2 py-2 font-semibold">Extra</th>
                  <th className="px-2 py-2 font-semibold">Deduction</th>
                  <th className="px-2 py-2 font-semibold">Net</th>
                  <th className="px-2 py-2 font-semibold">Status</th>
                  <th className="px-2 py-2 font-semibold">Payment Date</th>
                </tr>
              </thead>
              <tbody>
                {salaryPageRows.map((record) => {
                  const selected = record.year === payYear && record.month === payMonth;
                  const worked = salaryAttendanceLabel(record);
                  const counted = historyCounts(
                    record,
                    employee,
                    history,
                    holidays,
                    !loadingAttendance && !loadingHolidays,
                    weeklyOffDays,
                  );
                  return (
                    <tr
                      key={record.id}
                      className={selected ? "border-b border-theme-border bg-[#F5F3FF] last:border-b-0" : "border-b border-theme-border last:border-b-0"}
                    >
                      <td className="px-2 py-2">
                        <p className="text-xs font-medium text-foreground">
                          {monthName(record.month)} {record.year}
                        </p>
                        {worked ? <p className="text-[10px] text-muted">Attendance: {worked}</p> : null}
                        {record.note ? (
                          <p className="max-w-[9rem] truncate text-[10px] text-muted" title={record.note}>
                            {record.note}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-1.5 py-2 text-center text-foreground">{record.present}</td>
                      <td className="px-1.5 py-2 text-center text-foreground">{record.absent}</td>
                      <td className="px-1.5 py-2 text-center text-absent">{counted.unmarked}</td>
                      <td className="px-1.5 py-2 text-center text-absent">{counted.unpaid}</td>
                      <td className="px-1.5 py-2 text-center text-foreground">{record.leave}</td>
                      <td className="px-1.5 py-2 text-center text-foreground">{record.halfDay}</td>
                      <td className="px-2 py-2 text-foreground">{formatMoney(record.amount)}</td>
                      <td className="px-2 py-2 text-foreground">
                        <p>{formatMoney(record.extra)}</p>
                        {record.dutyPay > 0 ? (
                          <p className="text-[10px] text-success">Duty {formatMoney(record.dutyPay)}</p>
                        ) : null}
                      </td>
                      <td className="px-2 py-2 text-foreground">{formatMoney(record.deduction)}</td>
                      <td className="px-2 py-2 font-medium text-foreground">{formatMoney(record.net)}</td>
                      <td className="px-2 py-2">
                        <span
                          className={
                            record.status === "paid"
                              ? "inline-flex rounded-full bg-success/10 px-2 py-0.5 text-[11px] font-medium text-success"
                              : "inline-flex rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700"
                          }
                        >
                          {record.status === "paid" ? "Paid" : "Pending"}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-foreground">{formatDisplayDate(record.paymentDate)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
        {!loadingSalaries ? (
          <TablePager
            page={salaryPageNumber}
            pageCount={salaryPageCount}
            total={salaryRows.length}
            pageSize={salaryPageSize}
            noun="records"
            onPage={setSalaryPage}
          />
        ) : null}
      </section>

      {letterOpen ? (
        <LetterDialog
          name={employee.fullName}
          type={letterType}
          error={letterError}
          pending={letterBusy}
          onType={setLetterType}
          onCancel={() => {
            if (!letterBusy) setLetterOpen(false);
          }}
          onContinue={continueLetter}
        />
      ) : null}

      {letterPreview ? (
        <LetterPreview
          title={letterPreview.title}
          name={letterPreview.name}
          url={letterPreview.url}
          frameRef={letterFrameRef}
          onClose={closeLetterPreview}
          onDownload={downloadLetter}
          onPrint={printLetter}
        />
      ) : null}

      {confirming ? (
        <ConfirmDialog
          title={`Delete ${employee.fullName}?`}
          message="This removes the employee and their attendance. This cannot be undone."
          error={deleteError}
          pending={deleting}
          onCancel={() => {
            if (!deleting) setConfirming(false);
          }}
          onConfirm={confirmDelete}
        />
      ) : null}
    </div>
  );
}

function LetterDialog({ name, type, error, pending, onType, onCancel, onContinue }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && !pending) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, pending]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Cancel" className="absolute inset-0 bg-foreground/40" onClick={onCancel} disabled={pending} />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="letter-dialog-title"
        className="relative w-full max-w-md overflow-hidden rounded-2xl border border-theme-border bg-card shadow-sm"
        onSubmit={(event) => {
          event.preventDefault();
          onContinue();
        }}
      >
        <div className="bg-[#F5F3FF] px-6 py-4">
          <h2 id="letter-dialog-title" className="text-lg font-semibold text-foreground">
            Letter
          </h2>
          <p className="mt-1 text-sm text-muted">Choose a letter for {name}.</p>
        </div>
        <div className="p-6">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-foreground">Letter type</span>
            <select
              value={type}
              onChange={(event) => onType(event.target.value)}
              disabled={pending}
              className="w-full rounded-lg border border-theme-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:opacity-60"
            >
              {LETTER_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {error ? (
            <p className="mt-3 text-sm text-absent" role="alert">
              {error}
            </p>
          ) : null}
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              disabled={pending}
              className="rounded-lg border border-theme-border bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:bg-sidebar disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
            >
              {pending ? "Opening…" : "Continue"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function LetterPreview({ title, name, url, frameRef, onClose, onDownload, onPrint }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button type="button" aria-label="Close letter" className="absolute inset-0 bg-foreground/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="employee-letter-title"
        className="relative flex h-[min(92vh,920px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-theme-border bg-card shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-border bg-[#F5F3FF] px-4 py-3">
          <div className="min-w-0">
            <h2 id="employee-letter-title" className="text-lg font-semibold text-foreground">
              {title}
            </h2>
            <p className="truncate text-sm text-muted">{name}</p>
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
              aria-label="Close letter"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-theme-border bg-card text-lg text-foreground transition hover:bg-sidebar"
            >
              ×
            </button>
          </div>
        </div>
        <iframe ref={frameRef} title={`${title} for ${name}`} src={url} className="min-h-0 w-full flex-1 bg-white" />
      </div>
    </div>
  );
}

function Avatar({ name, src }) {
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="h-20 w-20 shrink-0 rounded-full border border-theme-border object-cover"
      />
    );
  }
  return (
    <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-theme-border bg-primary/10 text-lg font-semibold text-primary">
      {initials(name)}
    </span>
  );
}

function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || "");
  return letters.join("") || "—";
}

function StatusPill({ status }) {
  const active = status === "active";
  return (
    <span
      className={
        active
          ? "inline-flex rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success"
          : "inline-flex rounded-full bg-muted/10 px-2.5 py-1 text-xs font-medium text-muted"
      }
    >
      {active ? "Active" : "Inactive"}
    </span>
  );
}

function InfoCard({ title, subtitle, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
      <div className="bg-[#F5F3FF] px-5 py-3">
        <h3 className="text-lg font-semibold text-foreground">{title}</h3>
      </div>
      <div className="p-6">
        <p className="mb-4 text-sm text-muted">{subtitle}</p>
        <dl className="grid gap-4 sm:grid-cols-2">{children}</dl>
      </div>
    </section>
  );
}

function SummaryTile({ label, value, cardClass, iconClass, icon }) {
  return (
    <article className={`flex items-center gap-2.5 rounded-xl border px-3 py-3 ${cardClass}`}>
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white ${iconClass}`}>
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs text-muted">{label}</p>
        <p className="truncate text-lg font-semibold text-foreground" title={String(value)}>
          {value}
        </p>
      </div>
    </article>
  );
}

function EntriesSelect({ pageSize, onChange, label, sizes = PAGE_SIZES }) {
  return (
    <label className="flex items-center gap-2 text-sm text-muted">
      Show
      <select
        value={pageSize}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-label={label}
        className={selectClassName}
      >
        {sizes.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
      entries
    </label>
  );
}

function TablePager({ page, pageCount, total, pageSize, onPage, noun }) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const unit = total === 1 ? noun.slice(0, -1) : noun;
  const numbers = pageList(page, pageCount);
  return (
    <div className="flex flex-col gap-3 border-t border-theme-border px-5 py-3.5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
      <p>
        Showing {total === 0 ? 0 : `${from}–${to}`} of {total} {unit}
      </p>
      <div className="flex items-center gap-1">
        <PagerButton disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </PagerButton>
        {numbers.map((number, index) =>
          number === "…" ? (
            <span key={`gap-${index}`} className="px-1 text-muted">
              …
            </span>
          ) : (
            <button
              key={number}
              type="button"
              onClick={() => onPage(number)}
              aria-current={number === page ? "page" : undefined}
              className={
                number === page
                  ? "h-8 min-w-8 rounded-md bg-primary px-2.5 text-sm font-medium text-white"
                  : "h-8 min-w-8 rounded-md px-2.5 text-sm font-medium text-foreground hover:bg-sidebar"
              }
            >
              {number}
            </button>
          ),
        )}
        <PagerButton disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
          Next
        </PagerButton>
      </div>
    </div>
  );
}

function pageList(page, pageCount) {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const visible = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...visible].filter((number) => number >= 1 && number <= pageCount).sort((left, right) => left - right);
  const items = [];
  sorted.forEach((number, index) => {
    if (index > 0 && number - sorted[index - 1] > 1) items.push("…");
    items.push(number);
  });
  return items;
}

function PagerButton({ children, disabled, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-md border border-theme-border bg-card px-3 py-1.5 text-sm font-medium text-muted transition hover:bg-sidebar disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function historyCounts(record, employee, attendanceRecords, holidays, attendanceReady, weeklyOffDays) {
  const locked = record.status === "paid" || record.adjusted === true;
  if (locked || !attendanceReady) {
    return {
      unmarked: Number(record.unmarked) || 0,
      unpaid: Number(record.unpaidHoliday) || 0,
    };
  }
  const calculated = calculateSalary({
    employee,
    year: record.year,
    month: record.month,
    records: attendanceRecords,
    holidays,
    weeklyOffDays,
  });
  return {
    unmarked: Number(calculated.unmarked) || 0,
    unpaid: Number(calculated.unpaidHoliday) || 0,
  };
}

function salaryPeriodCounts(record, calculated) {
  const locked = record && (record.status === "paid" || record.adjusted === true);
  if (locked) {
    return {
      unmarked: Number(record.unmarked) || 0,
      unpaid: Number(record.unpaidHoliday) || 0,
    };
  }
  return {
    unmarked: Number(calculated.unmarked) || 0,
    unpaid: Number(calculated.unpaidHoliday) || 0,
  };
}

function salaryStatusLabel(record) {
  if (!record) return "—";
  return record.status === "paid" ? "Paid" : "Pending";
}

function salaryCardFigures(record) {
  if (!record) return null;
  const amount = Number(record.amount) || 0;
  const extra = (Number(record.extra) || 0) + (Number(record.dutyPay) || 0);
  const deduction = Number(record.deduction) || 0;
  return {
    amount,
    extra,
    deduction,
    net: record.net == null ? netSalary(amount, extra, deduction) : Number(record.net) || 0,
    status: record.status === "paid" ? "paid" : "pending",
  };
}

function periodKey(year, month) {
  const monthNumber = String(month || "").padStart(2, "0");
  return `${year}-${monthNumber}`;
}

function salaryAttendanceLabel(record) {
  const key = String(record.attendanceMonth || "");
  if (/^\d{4}-\d{2}$/.test(key)) return monthName(key.slice(5, 7));
  const previous = previousPeriod(record.year, record.month);
  return previous ? monthName(previous.month) : "";
}

function Glyph({ children }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {children}
    </svg>
  );
}

function CalendarIcon() {
  return (
    <Glyph>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path strokeLinecap="round" d="M8 3.5v3M16 3.5v3M3.5 10h17" />
    </Glyph>
  );
}

function WalletIcon() {
  return (
    <Glyph>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path strokeLinecap="round" d="M3 10h18M16 14.5h2" />
    </Glyph>
  );
}

function CheckIcon() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 12.5 11 15l4.5-5" />
    </Glyph>
  );
}

function CrossIcon() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path strokeLinecap="round" d="M9 9l6 6M15 9l-6 6" />
    </Glyph>
  );
}

function UnmarkedIcon() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path strokeLinecap="round" d="M8.5 12h7" />
    </Glyph>
  );
}

function UnpaidIcon() {
  return (
    <Glyph>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path strokeLinecap="round" d="M8 3.5v3M16 3.5v3M4 9h16M8 14l8 4M16 14l-8 4" />
    </Glyph>
  );
}

function PlaneIcon() {
  return (
    <Glyph>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 12 20 5l-6 14-2.5-5.5L4 12z" />
    </Glyph>
  );
}

function ClockIcon() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path strokeLinecap="round" d="M12 8v4.5L15 15" />
    </Glyph>
  );
}

function BagIcon() {
  return (
    <Glyph>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 8V7a4 4 0 0 1 8 0v1" />
      <rect x="4" y="8" width="16" height="12" rx="2" />
      <path strokeLinecap="round" d="M12 12v4" />
    </Glyph>
  );
}

function PlusIcon() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path strokeLinecap="round" d="M12 8.5v7M8.5 12h7" />
    </Glyph>
  );
}

function MinusIcon() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="8" />
      <path strokeLinecap="round" d="M8.5 12h7" />
    </Glyph>
  );
}

function CalcIcon() {
  return (
    <Glyph>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <path strokeLinecap="round" d="M8 8h8M8 12h2M12 12h2M16 12h.01M8 16h2M12 16h2M16 16h.01" />
    </Glyph>
  );
}

function attendanceHistory(records, monthKey, holidays, joiningDate, today, weeklyOffDays) {
  const byDate = new Map(records.map((record) => [record.date, record]));
  for (const date of offDatesInMonth(monthKey, holidays, joiningDate, today, weeklyOffDays)) {
    if (!byDate.has(date)) {
      byDate.set(date, { id: `off-${date}`, date, status: "", note: "" });
    }
  }
  return [...byDate.values()].sort((left, right) => String(right.date).localeCompare(String(left.date)));
}

function salaryMoney(amount) {
  if (amount == null) return "—";
  return formatMoney(amount);
}

function monthChoices(attendanceRecords, salaryRecords, currentKey, holidays, today) {
  const keys = new Set([currentKey]);
  for (const record of attendanceRecords || []) {
    const date = String(record.date || "");
    if (date.length >= 7) keys.add(date.slice(0, 7));
  }
  for (const holiday of holidays || []) {
    const date = String(holiday.date || "");
    if (date.length >= 7 && (!today || date <= today)) keys.add(date.slice(0, 7));
  }
  for (const record of salaryRecords || []) {
    const previous = previousPeriod(record.year, record.month);
    if (previous) keys.add(previous.key);
  }
  return [...keys].sort((left, right) => right.localeCompare(left));
}

function nextMonthKey(year, month) {
  const yearNumber = Number(year);
  const monthNumber = Number(month);
  if (!Number.isInteger(yearNumber) || monthNumber < 1 || monthNumber > 12) return "";
  const date = new Date(yearNumber, monthNumber, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMoney(amount) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

function formatGender(gender) {
  if (gender === "male") return "Male";
  if (gender === "female") return "Female";
  if (gender === "other") return "Other";
  return "—";
}

function Detail({ label, value, tone = "text-foreground", className = "" }) {
  return (
    <div className={className}>
      <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</dt>
      <dd className={`mt-1 text-sm font-medium whitespace-pre-wrap ${tone}`}>{value}</dd>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 20h9" />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z"
      />
    </svg>
  );
}