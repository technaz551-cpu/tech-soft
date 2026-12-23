"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import {
  useCreateDirectorMutation,
  useDeleteDirectorMutation,
  useGetDirectorsQuery,
  useUpdateDirectorMutation,
} from "@/features/directors/directorsApi";
import { apiErrorMessage } from "@/lib/format";

const PAGE_SIZES = [5, 10, 15, 25, 50];

const controlClassName =
  "h-9 rounded-md border border-theme-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary";

const fieldClassName =
  "w-full rounded-xl border border-theme-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/30";

const iconButtonClassName =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition";

const tableHeadClassName = "px-2 py-2.5 text-xs font-semibold tracking-wide";
const tableCellClassName = "px-2 py-2.5 align-middle text-sm leading-normal whitespace-nowrap";

const emptyForm = {
  fullName: "",
  fatherName: "",
  cnicNumber: "",
  email: "",
  phone: "",
  gender: "",
  dateOfBirth: "",
  percentage: "",
};

function genderLabel(value) {
  if (value === "male") return "Male";
  if (value === "female") return "Female";
  if (value === "other") return "Other";
  return "—";
}

function formatPercentage(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  const text = amount % 1 === 0 ? String(amount) : amount.toFixed(2);
  return `${text}%`;
}

export default function DirectorsPage() {
  const { data: directors = [], isLoading, isError, error } = useGetDirectorsQuery();
  const [createDirector, { isLoading: creating }] = useCreateDirectorMutation();
  const [updateDirector, { isLoading: updating }] = useUpdateDirectorMutation();
  const [deleteDirector, { isLoading: deleting }] = useDeleteDirectorMutation();
  const [query, setQuery] = useState("");
  const [gender, setGender] = useState("");
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [formError, setFormError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");

  const totalPercentage = useMemo(
    () => directors.reduce((sum, director) => sum + (Number(director.percentage) || 0), 0),
    [directors],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return directors.filter((director) => {
      const matchesQuery =
        !term ||
        [
          director.fullName,
          director.fatherName,
          director.cnicNumber,
          director.email,
          director.phone,
        ]
          .join(" ")
          .toLowerCase()
          .includes(term);
      const matchesGender = !gender || director.gender === gender;
      return matchesQuery && matchesGender;
    });
  }, [directors, query, gender]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const startIndex = filtered.length === 0 ? 0 : (page - 1) * pageSize;
  const pageRows = filtered.slice(startIndex, startIndex + pageSize);
  const showingFrom = filtered.length === 0 ? 0 : startIndex + 1;
  const showingTo = startIndex + pageRows.length;
  const saving = creating || updating;

  function updateFilter(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function openCreate() {
    setFormError("");
    setDialog({ mode: "create", values: { ...emptyForm } });
  }

  function openEdit(record) {
    setFormError("");
    setDialog({
      mode: "edit",
      id: record.id,
      values: {
        fullName: record.fullName,
        fatherName: record.fatherName || "",
        cnicNumber: record.cnicNumber || "",
        email: record.email,
        phone: record.phone || "",
        gender: record.gender || "",
        dateOfBirth: record.dateOfBirth || "",
        percentage: String(record.percentage ?? ""),
      },
    });
  }

  async function handleSubmit(values) {
    setFormError("");
    const payload = {
      fullName: values.fullName,
      fatherName: values.fatherName,
      cnicNumber: values.cnicNumber,
      email: values.email,
      phone: values.phone,
      gender: values.gender,
      dateOfBirth: values.dateOfBirth,
      percentage: values.percentage,
    };
    try {
      if (dialog?.mode === "edit") {
        await updateDirector({ id: dialog.id, ...payload }).unwrap();
      } else {
        await createDirector(payload).unwrap();
      }
      setDialog(null);
    } catch (saveError) {
      setFormError(apiErrorMessage(saveError, "Could not save director"));
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleteError("");
    try {
      await deleteDirector(pendingDelete.id).unwrap();
      setPendingDelete(null);
    } catch (failure) {
      setDeleteError(apiErrorMessage(failure, "Could not delete director"));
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
          <span>Account</span>
          <ChevronIcon />
          <span className="text-foreground">Directors</span>
        </nav>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Directors</h1>
            <p className="mt-1 text-sm text-muted">
              Manage company directors and their ownership percentage.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex shrink-0 items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            Add Director
          </button>
        </div>
      </header>

      <article className="rounded-xl border border-theme-border bg-card px-5 py-4 shadow-sm">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Total share</p>
        <p className="mt-1 text-sm text-muted">Sum of all director percentages</p>
        <p className="mt-1 text-3xl font-semibold text-foreground">
          {isLoading ? "—" : formatPercentage(Math.round(totalPercentage * 100) / 100)}
        </p>
      </article>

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
              value={gender}
              onChange={updateFilter(setGender)}
              className={controlClassName}
              aria-label="Gender"
            >
              <option value="">All genders</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
            <input
              value={query}
              onChange={updateFilter(setQuery)}
              placeholder="Search..."
              aria-label="Search directors"
              className={`${controlClassName} w-full sm:w-52`}
            />
          </div>
        </div>

        {isLoading ? <p className="p-6 text-sm text-muted">Loading directors…</p> : null}
        {isError ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(error, "Could not load directors")}
          </p>
        ) : null}
        {!isLoading && !isError && directors.length === 0 ? (
          <p className="p-6 text-sm text-muted">No directors yet. Add the first director.</p>
        ) : null}
        {!isLoading && !isError && directors.length > 0 && filtered.length === 0 ? (
          <p className="p-6 text-sm text-muted">No directors match these filters.</p>
        ) : null}

        {pageRows.length > 0 ? (
          <table className="w-full table-fixed text-left">
            <thead className="text-muted uppercase">
              <tr className="border-b border-theme-border">
                <th className={`${tableHeadClassName} w-[6%] text-center`}>S.No</th>
                <th className={`${tableHeadClassName} w-[23%] text-left`}>Full name</th>
                <th className={`${tableHeadClassName} w-[17%] text-left`}>CNIC</th>
                <th className={`${tableHeadClassName} w-[15%] text-left`}>Phone</th>
                <th className={`${tableHeadClassName} w-[10%] text-left`}>Gender</th>
                <th className={`${tableHeadClassName} w-[10%] text-right`}>Percentage</th>
                <th className={`${tableHeadClassName} w-[19%] text-left`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((director, index) => (
                <tr key={director.id} className="border-b border-theme-border last:border-b-0">
                  <td className={`${tableCellClassName} text-center text-muted tabular-nums`}>
                    {startIndex + index + 1}
                  </td>
                  <td className={tableCellClassName}>
                    <span className="block truncate font-medium text-foreground" title={director.fullName}>
                      {director.fullName}
                    </span>
                  </td>
                  <td className={tableCellClassName}>
                    <span className="block truncate text-foreground" title={director.cnicNumber || "—"}>
                      {director.cnicNumber || "—"}
                    </span>
                  </td>
                  <td className={tableCellClassName}>
                    <span className="block truncate text-foreground" title={director.phone || "—"}>
                      {director.phone || "—"}
                    </span>
                  </td>
                  <td className={tableCellClassName}>
                    <span className="block truncate text-foreground" title={genderLabel(director.gender)}>
                      {genderLabel(director.gender)}
                    </span>
                  </td>
                  <td className={`${tableCellClassName} text-right font-medium tabular-nums text-foreground`}>
                    {formatPercentage(director.percentage)}
                  </td>
                  <td className={tableCellClassName}>
                    <div className="flex flex-nowrap items-center gap-1">
                      <Link
                        href={`/directors/${director.id}`}
                        aria-label={`View ${director.fullName}`}
                        title="View"
                        className={`${iconButtonClassName} border-primary bg-primary text-white hover:bg-primary-hover`}
                      >
                        <EyeIcon />
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEdit(director)}
                        aria-label={`Edit ${director.fullName}`}
                        title="Edit"
                        className={`${iconButtonClassName} border-theme-border text-primary hover:bg-primary/10`}
                      >
                        <PencilIcon />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError("");
                          setPendingDelete(director);
                        }}
                        aria-label={`Delete ${director.fullName}`}
                        title="Delete"
                        className={`${iconButtonClassName} border-absent/40 text-absent hover:bg-absent/10`}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}

        {filtered.length > 0 ? (
          <div className="flex flex-col gap-3 border-t border-theme-border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted">
              Showing {showingFrom} to {showingTo} of {filtered.length} entries
            </p>
            <div className="flex items-center gap-1">
              <PagerButton disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
                Previous
              </PagerButton>
              <span className="px-2 text-sm text-muted">
                Page {page} of {pageCount}
              </span>
              <PagerButton
                disabled={page >= pageCount}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </PagerButton>
            </div>
          </div>
        ) : null}
      </section>

      {dialog ? (
        <DirectorDialog
          title={dialog.mode === "edit" ? "Edit director" : "Add director"}
          initialValues={dialog.values}
          pending={saving}
          error={formError}
          onClose={() => {
            if (!saving) setDialog(null);
          }}
          onSubmit={handleSubmit}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title={`Delete ${pendingDelete.fullName}?`}
          message="This removes the director from the list. This cannot be undone."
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

function DirectorDialog({ title, initialValues, pending, error, onClose, onSubmit }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && !pending) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  function handleSubmit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSubmit({
      fullName: form.get("fullName"),
      fatherName: form.get("fatherName"),
      cnicNumber: form.get("cnicNumber"),
      email: form.get("email"),
      phone: form.get("phone"),
      gender: form.get("gender"),
      dateOfBirth: form.get("dateOfBirth"),
      percentage: form.get("percentage"),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        aria-label="Close director form"
        className="absolute inset-0 bg-foreground/40"
        onClick={onClose}
      />
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="director-dialog-title"
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-y-auto rounded-2xl border border-theme-border bg-card p-6 shadow-sm"
      >
        <h2 id="director-dialog-title" className="text-lg font-semibold text-foreground">
          {title}
        </h2>
        <p className="mb-5 text-sm text-muted">Director details and ownership percentage (0–100).</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" required>
            <input
              name="fullName"
              required
              placeholder="Full legal name"
              defaultValue={initialValues.fullName}
              className={fieldClassName}
            />
          </Field>
          <Field label="Father name">
            <input
              name="fatherName"
              placeholder="Father name"
              defaultValue={initialValues.fatherName}
              className={fieldClassName}
            />
          </Field>
          <Field label="CNIC">
            <input
              name="cnicNumber"
              placeholder="42101-1234567-1"
              maxLength={20}
              defaultValue={initialValues.cnicNumber}
              className={fieldClassName}
            />
          </Field>
          <Field label="Email" required>
            <input
              name="email"
              type="email"
              required
              placeholder="director@company.com"
              defaultValue={initialValues.email}
              className={fieldClassName}
            />
          </Field>
          <Field label="Phone">
            <input
              name="phone"
              type="tel"
              placeholder="+92 300 0000000"
              defaultValue={initialValues.phone}
              className={fieldClassName}
            />
          </Field>
          <Field label="Gender">
            <select name="gender" defaultValue={initialValues.gender} className={fieldClassName}>
              <option value="">Select gender</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Date of birth">
            <input
              name="dateOfBirth"
              type="date"
              defaultValue={initialValues.dateOfBirth}
              className={fieldClassName}
            />
          </Field>
          <Field label="Percentage" required>
            <input
              name="percentage"
              type="number"
              required
              min="0"
              max="100"
              step="0.01"
              placeholder="0"
              defaultValue={initialValues.percentage}
              className={fieldClassName}
            />
          </Field>
        </div>
        {error ? (
          <p
            className="mt-4 rounded-xl border border-absent/30 bg-card px-4 py-3 text-sm text-absent"
            role="alert"
          >
            {error}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="rounded-xl border border-theme-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-sidebar disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save director"}
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, required, className = "", children }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-sm font-medium text-foreground">
        {label}
        {required ? <span className="text-absent"> *</span> : null}
      </span>
      {children}
    </label>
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
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 text-muted"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
    </svg>
  );
}

function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 6V4h8v2" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 6l-1 14H6L5 6" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M10 11v6M14 11v6" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 20h9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z" />
    </svg>
  );
}

