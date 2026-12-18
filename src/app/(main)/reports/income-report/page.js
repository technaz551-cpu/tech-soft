"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { INCOME_CATEGORIES } from "@/features/income/categories";
import { useGetIncomeQuery } from "@/features/income/incomeApi";
import { useGetOrganizationQuery } from "@/features/organization/organizationApi";
import {
  buildIncomeReportPdf,
  downloadIncomeReportPdf,
  incomeReportFileName,
} from "@/features/reports/incomeReportPdf";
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

function money(amount) {
  return new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
    minimumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

function monthName(value) {
  return MONTHS.find((item) => item.value === value)?.label || "";
}

function categoryLabel(value) {
  return INCOME_CATEGORIES.find((item) => item.value === value)?.label || "—";
}

function isPending(record) {
  return record.status === "pending";
}

function recordStatus(record) {
  return isPending(record) ? "pending" : "received";
}

function matchesReportFilters(record, category, status) {
  const matchesCategory = !category || record.category === category;
  const matchesStatus = !status || recordStatus(record) === status;
  return matchesCategory && matchesStatus;
}

function recordsYears(records) {
  return records.map((record) => Number(String(record.date || "").slice(0, 4)));
}

function sumByStatus(records) {
  return records.reduce(
    (totals, record) => {
      const amount = Number(record.amount) || 0;
      if (isPending(record)) totals.pending += amount;
      else totals.received += amount;
      return totals;
    },
    { received: 0, pending: 0 },
  );
}

export default function IncomeReportPage() {
  const today = localDateKey();
  const currentMonth = today.slice(5, 7);
  const currentYear = today.slice(0, 4);
  const [month, setMonth] = useState(currentMonth);
  const [year, setYear] = useState(currentYear);
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(1);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState("");
  const [reportPreview, setReportPreview] = useState(null);
  const reportUrlRef = useRef("");
  const reportFrameRef = useRef(null);
  const monthKey = `${year}-${month}`;
  const monthLabel = monthName(month);
  const organizationQuery = useGetOrganizationQuery();
  const incomeQuery = useGetIncomeQuery(monthKey);
  const records = incomeQuery.data ?? EMPTY_LIST;

  const defaultYears = useMemo(() => {
    const current = Number(currentYear);
    const selected = Number(year);
    const fromRecords = recordsYears(records);
    return [...new Set([current, selected, ...fromRecords].filter((value) => isYear(String(value))))].sort(
      (left, right) => left - right,
    );
  }, [records, currentYear, year]);

  const summaryMonthRecords = useMemo(
    () => records.filter((record) => String(record.date || "").startsWith(monthKey)),
    [records, monthKey],
  );
  const monthRecords = useMemo(
    () =>
      summaryMonthRecords
        .filter((record) => matchesReportFilters(record, category, status))
        .sort((left, right) => String(right.date).localeCompare(String(left.date))),
    [summaryMonthRecords, category, status],
  );
  const monthTotals = useMemo(() => sumByStatus(monthRecords), [monthRecords]);

  const yearSummary = useMemo(
    () =>
      MONTHS.map((item) => {
        const key = `${year}-${item.value}`;
        const rows = records.filter(
          (record) => String(record.date || "").startsWith(key) && matchesReportFilters(record, category, status),
        );
        return { ...item, key, count: rows.length, ...sumByStatus(rows) };
      }),
    [records, year, category, status],
  );

  const yearTotals = useMemo(
    () =>
      yearSummary.reduce(
        (totals, item) => ({
          count: totals.count + item.count,
          received: totals.received + item.received,
          pending: totals.pending + item.pending,
        }),
        { count: 0, received: 0, pending: 0 },
      ),
    [yearSummary],
  );

  const categories = useMemo(() => {
    const grouped = new Map();
    monthRecords.forEach((record) => {
      const key = record.category || "";
      const current = grouped.get(key) || { category: key, received: 0, pending: 0, count: 0 };
      const amount = Number(record.amount) || 0;
      if (isPending(record)) current.pending += amount;
      else current.received += amount;
      current.count += 1;
      grouped.set(key, current);
    });
    return [...grouped.values()].sort((left, right) => right.received - left.received || right.pending - left.pending);
  }, [monthRecords]);

  const recordsInMonth = useMemo(
    () => records.filter((record) => String(record.date || "").startsWith(monthKey)),
    [records, monthKey],
  );
  const recordsForTable = useMemo(
    () =>
      recordsInMonth
        .filter((record) => matchesReportFilters(record, category, status))
        .sort((left, right) => String(right.date).localeCompare(String(left.date))),
    [recordsInMonth, category, status],
  );
  const filteredRecords = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return recordsForTable;
    return recordsForTable.filter((record) =>
      [
        record.clientName,
        record.title,
        record.description,
        categoryLabel(record.category),
        recordStatus(record),
        record.recurring ? "yes" : "no",
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }, [recordsForTable, query]);

  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const startIndex = filteredRecords.length === 0 ? 0 : (page - 1) * pageSize;
  const pageRows = filteredRecords.slice(startIndex, startIndex + pageSize);
  const showingFrom = filteredRecords.length === 0 ? 0 : startIndex + 1;
  const showingTo = startIndex + pageRows.length;

  function resetPage(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function updateFilter(setter) {
    return (value) => {
      setter(value);
      setPage(1);
    };
  }

  const filtersNote = useMemo(() => {
    const parts = [];
    if (category) parts.push(`Category: ${categoryLabel(category)}`);
    if (status) parts.push(`Status: ${status === "pending" ? "Pending" : "Received"}`);
    return parts.join("  ·  ");
  }, [category, status]);

  function reportPayload(organization) {
    return {
      organization,
      periodLabel: `${monthLabel} ${year}`,
      year,
      monthValue: month,
      filtersNote,
      monthTotals,
      yearSummary,
      yearTotals,
      categories,
      records: recordsForTable,
      categoryLabel,
    };
  }

  async function resolveOrganization() {
    let organization = organizationQuery.data;
    try {
      const refreshed = await organizationQuery.refetch();
      if (refreshed.data) organization = refreshed.data;
    } catch {
      // Use the organization already loaded on the page.
    }
    return organization;
  }

  async function downloadReport() {
    if (reportBusy) return;
    setReportBusy(true);
    setReportError("");
    try {
      const organization = await resolveOrganization();
      await downloadIncomeReportPdf(reportPayload(organization));
    } catch {
      setReportError("Could not download the income report.");
    } finally {
      setReportBusy(false);
    }
  }

  async function openReportPreview() {
    if (reportBusy) return;
    setReportBusy(true);
    setReportError("");
    try {
      const organization = await resolveOrganization();
      const input = reportPayload(organization);
      const doc = await buildIncomeReportPdf(input);
      const url = URL.createObjectURL(doc.output("blob"));
      if (reportUrlRef.current) URL.revokeObjectURL(reportUrlRef.current);
      reportUrlRef.current = url;
      setReportPreview({
        url,
        doc,
        fileName: incomeReportFileName(input),
        period: input.periodLabel,
      });
    } catch {
      setReportError("Could not open the income report preview.");
    } finally {
      setReportBusy(false);
    }
  }

  function closeReportPreview() {
    if (reportUrlRef.current) URL.revokeObjectURL(reportUrlRef.current);
    reportUrlRef.current = "";
    setReportPreview(null);
  }

  function downloadPreviewFile() {
    if (!reportPreview) return;
    reportPreview.doc.save(reportPreview.fileName);
  }

  function printReport() {
    const frame = reportFrameRef.current;
    if (!frame?.contentWindow) {
      setReportError("Could not print the income report.");
      return;
    }
    setReportError("");
    frame.contentWindow.focus();
    frame.contentWindow.print();
  }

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
          <span className="text-foreground">Income Report</span>
        </nav>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Income Report</h1>
            <p className="mt-1 text-sm text-muted">
              Received and pending income for the selected month, with a yearly summary and category breakdown.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={downloadReport}
              disabled={reportBusy || incomeQuery.isLoading}
              className="rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
            >
              {reportBusy ? "Preparing…" : "Download PDF"}
            </button>
            <button
              type="button"
              onClick={openReportPreview}
              disabled={reportBusy || incomeQuery.isLoading}
              className="rounded-xl border border-theme-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-sidebar disabled:opacity-60"
            >
              Print
            </button>
          </div>
        </div>
      </header>

      {reportError ? (
        <p className="text-sm text-absent" role="alert">
          {reportError}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <SummaryCard
          label="Total received"
          period={`${monthLabel} ${year}`}
          value={incomeQuery.isLoading ? "—" : money(monthTotals.received)}
          tone="text-success"
          note="Collected income for this month"
        />
        <SummaryCard
          label="Total pending"
          period={`${monthLabel} ${year}`}
          value={incomeQuery.isLoading ? "—" : money(monthTotals.pending)}
          tone="text-amber-700"
          note="Not included in received"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-theme-border px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">Monthly income summary</h2>
            <p className="text-sm text-muted">{year}</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-2 lg:flex-nowrap">
            <FilterFields
              month={month}
              year={year}
              years={defaultYears}
              category={category}
              status={status}
              onMonth={updateFilter(setMonth)}
              onYear={updateFilter(setYear)}
              onCategory={updateFilter(setCategory)}
              onStatus={updateFilter(setStatus)}
            />
          </div>
        </div>
        {incomeQuery.isLoading ? <p className="p-6 text-sm text-muted">Loading income…</p> : null}
        {incomeQuery.isError ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(incomeQuery.error, "Could not load income")}
          </p>
        ) : null}
        {!incomeQuery.isLoading && !incomeQuery.isError ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs tracking-wide text-muted uppercase">
                <tr className="border-b border-theme-border">
                  <th className="px-4 py-3 font-semibold">Month</th>
                  <th className="px-4 py-3 font-semibold">Records</th>
                  <th className="px-4 py-3 font-semibold">Received</th>
                  <th className="px-4 py-3 font-semibold">Pending</th>
                </tr>
              </thead>
              <tbody>
                {yearSummary.map((item) => (
                  <tr
                    key={item.key}
                    className={
                      item.value === month
                        ? "border-b border-theme-border bg-sidebar/70 last:border-b-0"
                        : "border-b border-theme-border last:border-b-0"
                    }
                  >
                    <td className="px-4 py-3 font-medium text-foreground">
                      {item.label}
                      {item.value === month ? <span className="ml-2 text-xs font-medium text-primary">Selected</span> : null}
                    </td>
                    <td className="px-4 py-3 text-foreground">{item.count}</td>
                    <td className="px-4 py-3 font-medium text-success">{money(item.received)}</td>
                    <td className="px-4 py-3 font-medium text-amber-700">{money(item.pending)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-theme-border bg-sidebar/50">
                  <td className="px-4 py-3 font-bold text-foreground">Year Total</td>
                  <td className="px-4 py-3 font-bold text-foreground">{yearTotals.count}</td>
                  <td className="px-4 py-3 font-bold text-success">{money(yearTotals.received)}</td>
                  <td className="px-4 py-3 font-bold text-amber-700">{money(yearTotals.pending)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
        <div className="border-b border-theme-border px-4 py-3.5">
          <h2 className="text-base font-semibold text-foreground">Category-wise income</h2>
          <p className="text-sm text-muted">
            {monthLabel} {year}
          </p>
        </div>
        {incomeQuery.isLoading ? <p className="p-6 text-sm text-muted">Loading income…</p> : null}
        {!incomeQuery.isLoading && !incomeQuery.isError && categories.length === 0 ? (
          <p className="p-6 text-sm text-muted">
            {summaryMonthRecords.length > 0 ? "No income matches these filters." : `No income for ${monthLabel} ${year}.`}
          </p>
        ) : null}
        {!incomeQuery.isLoading && categories.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-xs tracking-wide text-muted uppercase">
                <tr className="border-b border-theme-border">
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Records</th>
                  <th className="px-4 py-3 font-semibold">Received</th>
                  <th className="px-4 py-3 font-semibold">Pending</th>
                  <th className="px-4 py-3 font-semibold">Share of received</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((item) => {
                  const share = monthTotals.received > 0 ? Math.round((item.received / monthTotals.received) * 100) : 0;
                  return (
                    <tr key={item.category || "none"} className="border-b border-theme-border last:border-b-0">
                      <td className="px-4 py-3 font-medium text-foreground">{categoryLabel(item.category)}</td>
                      <td className="px-4 py-3 text-foreground">{item.count}</td>
                      <td className="px-4 py-3 font-medium text-success">{money(item.received)}</td>
                      <td className="px-4 py-3 font-medium text-amber-700">{money(item.pending)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-2 w-24 overflow-hidden rounded-full bg-sidebar">
                            <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                          </div>
                          <span className="text-sm font-medium text-foreground">{share}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
        <div className="flex flex-col gap-3 border-b border-theme-border px-4 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-foreground">Income records</h2>
            <p className="text-sm text-muted">
              {monthLabel} {year}
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <label className="flex items-center gap-2 text-sm text-muted">
              Show
              <select
                value={pageSize}
                onChange={resetPage(setPageSize)}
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
            <input
              value={query}
              onChange={resetPage(setQuery)}
              placeholder="Search..."
              aria-label="Search income"
              className={`${controlClassName} w-full sm:w-52`}
            />
          </div>
        </div>
        {incomeQuery.isLoading ? <p className="p-6 text-sm text-muted">Loading income…</p> : null}
        {incomeQuery.isError ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(incomeQuery.error, "Could not load income")}
          </p>
        ) : null}
        {!incomeQuery.isLoading && !incomeQuery.isError && recordsForTable.length === 0 ? (
          <p className="p-6 text-sm text-muted">
            {recordsInMonth.length > 0
              ? "No income matches these filters."
              : `No income for ${monthLabel} ${year}.`}
          </p>
        ) : null}
        {!incomeQuery.isLoading && !incomeQuery.isError && recordsForTable.length > 0 && filteredRecords.length === 0 ? (
          <p className="p-6 text-sm text-muted">No income matches these filters.</p>
        ) : null}
        {pageRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="text-xs tracking-wide text-muted uppercase">
                <tr className="border-b border-theme-border">
                  <th className="px-4 py-3 font-semibold">S.No</th>
                  <th className="px-4 py-3 font-semibold">Client name</th>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Recurring</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((record, index) => (
                  <tr key={record.id} className="border-b border-theme-border last:border-b-0">
                    <td className="px-4 py-3 text-muted">{startIndex + index + 1}</td>
                    <td className="px-4 py-3 font-medium text-foreground">{record.clientName}</td>
                    <td className="px-4 py-3 text-foreground">{record.title}</td>
                    <td className="px-4 py-3 text-foreground">{categoryLabel(record.category)}</td>
                    <td className="px-4 py-3 font-medium text-foreground">{money(record.amount)}</td>
                    <td className="px-4 py-3 text-foreground">{formatDisplayDate(record.date)}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          record.recurring
                            ? "inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                            : "inline-flex rounded-full bg-muted/10 px-2.5 py-1 text-xs font-medium text-muted"
                        }
                      >
                        {record.recurring ? "Yes" : "No"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={record.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        <div className="flex flex-col gap-3 border-t border-theme-border px-4 py-3.5 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>
            Showing {showingFrom} to {showingTo} of {filteredRecords.length} entries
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

      {reportPreview ? (
        <IncomeReportPreview
          period={reportPreview.period}
          url={reportPreview.url}
          frameRef={reportFrameRef}
          error={reportError}
          onClose={closeReportPreview}
          onDownload={downloadPreviewFile}
          onPrint={printReport}
        />
      ) : null}
    </div>
  );
}

function IncomeReportPreview({ period, url, frameRef, error, onClose, onDownload, onPrint }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button type="button" aria-label="Close income report" className="absolute inset-0 bg-foreground/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="income-report-title"
        className="relative flex h-[min(92vh,920px)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-theme-border bg-card shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-theme-border px-4 py-3">
          <div className="min-w-0">
            <h2 id="income-report-title" className="text-lg font-semibold text-foreground">
              Income report
            </h2>
            <p className="truncate text-sm text-muted">{period}</p>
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
              aria-label="Close income report"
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
        <iframe ref={frameRef} title={`Income report for ${period}`} src={url} className="min-h-0 w-full flex-1 bg-white" />
      </div>
    </div>
  );
}

function FilterFields({ month, year, years, category, status, onMonth, onYear, onCategory, onStatus }) {
  return (
    <>
      <select
        value={month}
        onChange={(event) => onMonth(event.target.value)}
        className={`${controlClassName} shrink-0`}
        aria-label="Month"
      >
        {MONTHS.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <div className="w-28 shrink-0">
        <YearField value={year} years={years} onChange={onYear} />
      </div>
      <select
        value={category}
        onChange={(event) => onCategory(event.target.value)}
        className={`${controlClassName} shrink-0`}
        aria-label="Category"
      >
        <option value="">All categories</option>
        {INCOME_CATEGORIES.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
      <select
        value={status}
        onChange={(event) => onStatus(event.target.value)}
        className={`${controlClassName} shrink-0`}
        aria-label="Status"
      >
        <option value="">All statuses</option>
        <option value="received">Received</option>
        <option value="pending">Pending</option>
      </select>
    </>
  );
}

function SummaryCard({ label, period, value, tone, note }) {
  return (
    <article className="rounded-xl border border-theme-border bg-card px-5 py-4 shadow-sm">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-sm text-muted">{period}</p>
      <p className={`mt-1 text-3xl font-semibold ${tone}`}>{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </article>
  );
}

function StatusPill({ status }) {
  const pending = status === "pending";
  return (
    <span
      className={
        pending
          ? "inline-flex rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700"
          : "inline-flex rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success"
      }
    >
      {pending ? "Pending" : "Received"}
    </span>
  );
}

function YearField({ value, years, onChange, label = "Year" }) {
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
        aria-label={label}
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
  if (!/^\d{4}$/.test(String(value))) return false;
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
