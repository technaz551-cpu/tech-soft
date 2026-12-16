"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { HOLIDAY_TYPES } from "@/features/holidays/types";
import {
  useCreateHolidayMutation,
  useDeleteHolidayMutation,
  useGetHolidaysQuery,
  useUpdateHolidayMutation,
} from "@/features/holidays/holidaysApi";
import { apiErrorMessage, formatDisplayDate, localDateKey } from "@/lib/format";

const PAGE_SIZES = [5, 10, 15, 25, 50];
const controlClassName =
  "h-9 rounded-md border border-theme-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary";
const fieldClassName =
  "rounded-lg border border-theme-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary";

const EMPTY_FORM = { date: "", name: "", type: "paid" };

export default function HolidaysPage() {
  const { data: holidays = [], isLoading, isError, error } = useGetHolidaysQuery();
  const [createHoliday, { isLoading: creating }] = useCreateHolidayMutation();
  const [updateHoliday, { isLoading: updating }] = useUpdateHolidayMutation();
  const [deleteHoliday, { isLoading: deleting }] = useDeleteHolidayMutation();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return holidays.filter((holiday) => {
      const matchesType = !type || holiday.type === type;
      const matchesQuery = !term || holiday.name.toLowerCase().includes(term);
      return matchesType && matchesQuery;
    });
  }, [holidays, query, type]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const startIndex = filtered.length === 0 ? 0 : (page - 1) * pageSize;
  const pageRows = filtered.slice(startIndex, startIndex + pageSize);
  const showingFrom = filtered.length === 0 ? 0 : startIndex + 1;
  const showingTo = startIndex + pageRows.length;

  function openCreate() {
    setFormError("");
    setForm({ ...EMPTY_FORM, date: localDateKey() });
  }

  function openEdit(holiday) {
    setFormError("");
    setForm({ id: holiday.id, date: holiday.date, name: holiday.name, type: holiday.type });
  }

  async function saveHoliday(event) {
    event.preventDefault();
    if (!form) return;
    setFormError("");
    const body = { date: form.date, name: form.name.trim(), type: form.type };
    try {
      if (form.id) {
        await updateHoliday({ id: form.id, ...body }).unwrap();
      } else {
        await createHoliday(body).unwrap();
      }
      setForm(null);
    } catch (failure) {
      setFormError(apiErrorMessage(failure, "Could not save holiday"));
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleteError("");
    try {
      await deleteHoliday(pendingDelete.id).unwrap();
      setPendingDelete(null);
    } catch (failure) {
      setDeleteError(apiErrorMessage(failure, "Could not delete holiday"));
    }
  }

  const saving = creating || updating;

  return (
    <div className="flex flex-col gap-5">
      <header>
        <nav className="mb-3 flex items-center gap-1.5 text-sm text-muted" aria-label="Breadcrumb">
          <Link href="/dashboard" className="font-medium text-primary hover:text-primary-hover">
            Dashboard
          </Link>
          <ChevronIcon />
          <span>Settings</span>
          <ChevronIcon />
          <span className="text-foreground">Holidays</span>
        </nav>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Holidays</h1>
            <p className="mt-1 text-sm text-muted">Add, update, and remove paid or unpaid holidays.</p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex shrink-0 items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            Add Holiday
          </button>
        </div>
      </header>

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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
              className={controlClassName}
              aria-label="Holiday type"
            >
              <option value="">All types</option>
              {HOLIDAY_TYPES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
              placeholder="Search holidays..."
              aria-label="Search holidays"
              className={`${controlClassName} w-full sm:w-52`}
            />
          </div>
        </div>

        {isLoading ? <p className="p-6 text-sm text-muted">Loading holidays…</p> : null}
        {isError ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(error, "Could not load holidays")}
          </p>
        ) : null}
        {!isLoading && !isError && holidays.length === 0 ? (
          <p className="p-6 text-sm text-muted">No holidays yet.</p>
        ) : null}
        {!isLoading && !isError && holidays.length > 0 && filtered.length === 0 ? (
          <p className="p-6 text-sm text-muted">No holidays match these filters.</p>
        ) : null}

        {pageRows.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F5F3FF] text-sm text-muted">
              <tr className="border-b border-theme-border">
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Type</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((holiday) => (
                <tr key={holiday.id} className="border-b border-theme-border last:border-b-0">
                  <td className="whitespace-nowrap px-4 py-3 text-foreground">{formatDisplayDate(holiday.date)}</td>
                  <td className="px-4 py-3 font-medium text-foreground">{holiday.name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        holiday.type === "paid"
                          ? "inline-flex rounded-full bg-success/10 px-2.5 py-1 text-xs font-medium text-success"
                          : "inline-flex rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700"
                      }
                    >
                      {holiday.type === "paid" ? "Paid" : "Unpaid"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEdit(holiday)}
                        className="rounded-lg border border-theme-border bg-card px-3 py-1.5 text-xs font-medium text-primary"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setPendingDelete(holiday);
                        }}
                        className="rounded-md px-2.5 py-1.5 text-xs font-medium text-absent"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        {!isLoading && !isError ? (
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
        ) : null}
      </section>

      {form ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <button
            type="button"
            aria-label="Close holiday form"
            className="absolute inset-0 bg-foreground/40"
            onClick={() => {
              if (!saving) setForm(null);
            }}
          />
          <form
            onSubmit={saveHoliday}
            role="dialog"
            aria-modal="true"
            aria-labelledby="holiday-dialog-title"
            className="relative w-full max-w-lg rounded-2xl border border-theme-border bg-card p-6 shadow-sm"
          >
            <h2 id="holiday-dialog-title" className="text-lg font-semibold text-foreground">
              {form.id ? "Edit holiday" : "Add holiday"}
            </h2>
            <p className="mb-5 text-sm text-muted">Date, name, and whether the holiday is paid.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-foreground">
                  Date<span className="text-absent"> *</span>
                </span>
                <input
                  type="date"
                  required
                  value={form.date}
                  onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))}
                  className={fieldClassName}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-foreground">
                  Type<span className="text-absent"> *</span>
                </span>
                <select
                  required
                  value={form.type}
                  onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))}
                  className={fieldClassName}
                >
                  {HOLIDAY_TYPES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-sm font-medium text-foreground">
                  Name<span className="text-absent"> *</span>
                </span>
                <input
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Independence Day"
                  className={fieldClassName}
                />
              </label>
            </div>
            {formError ? (
              <p className="mt-4 text-sm text-absent" role="alert">
                {formError}
              </p>
            ) : null}
            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setForm(null)}
                disabled={saving}
                className="rounded-xl border border-theme-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-sidebar disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save holiday"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title={`Delete ${pendingDelete.name}?`}
          message={`This removes the holiday on ${formatDisplayDate(pendingDelete.date)}. This cannot be undone.`}
          error={deleteError}
          pending={deleting}
          onCancel={() => {
            if (!deleting) setPendingDelete(null);
          }}
          onConfirm={confirmDelete}
        />
      ) : null}
    </div>
  );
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
