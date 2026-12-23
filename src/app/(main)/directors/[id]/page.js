"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useGetDirectorQuery } from "@/features/directors/directorsApi";
import { apiErrorMessage, formatDisplayDate } from "@/lib/format";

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

export default function DirectorDetailPage() {
  const params = useParams();
  const id = params.id;
  const { data: director, isLoading, isError, error } = useGetDirectorQuery(id, { skip: !id });

  if (isLoading) {
    return <p className="text-sm text-muted">Loading director…</p>;
  }

  if (isError || !director) {
    return (
      <section className="rounded-xl border border-theme-border bg-card p-6 shadow-sm">
        <p className="text-sm text-absent" role="alert">
          {apiErrorMessage(error, "Director not found")}
        </p>
        <Link href="/directors" className="mt-4 inline-block text-sm font-medium text-primary">
          Back to directors
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <nav className="flex items-center gap-1.5 text-sm text-muted" aria-label="Breadcrumb">
        <Link href="/dashboard" className="font-medium text-primary hover:text-primary-hover">
          Dashboard
        </Link>
        <ChevronIcon />
        <Link href="/directors" className="font-medium text-primary hover:text-primary-hover">
          Directors
        </Link>
        <ChevronIcon />
        <span className="text-foreground">{director.fullName}</span>
      </nav>

      <section className="rounded-xl border border-theme-border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="truncate text-2xl font-semibold text-foreground">{director.fullName}</h2>
            {director.fatherName ? (
              <p className="mt-1 text-sm text-muted">S/O {director.fatherName}</p>
            ) : null}
            <p className="mt-2 text-2xl font-semibold text-primary">
              {formatPercentage(director.percentage)}
            </p>
            <p className="mt-1 text-sm text-muted">Ownership share</p>
          </div>
          <Link
            href="/directors"
            className="inline-flex shrink-0 items-center rounded-lg border border-theme-border bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:bg-sidebar"
          >
            Back to list
          </Link>
        </div>
      </section>

      <section className="rounded-xl border border-theme-border bg-card p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-foreground">Director details</h3>
        <p className="mb-4 text-sm text-muted">Full record saved for this director.</p>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Full name" value={director.fullName} />
          <Detail label="Father name" value={director.fatherName || "—"} />
          <Detail label="CNIC" value={director.cnicNumber || "—"} />
          <Detail label="Email" value={director.email} />
          <Detail label="Phone" value={director.phone || "—"} />
          <Detail label="Gender" value={genderLabel(director.gender)} />
          <Detail label="Date of birth" value={formatDisplayDate(director.dateOfBirth)} />
          <Detail label="Percentage" value={formatPercentage(director.percentage)} />
        </dl>
      </section>
    </div>
  );
}

function Detail({ label, value, className = "" }) {
  return (
    <div className={className}>
      <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-sm font-medium break-all text-foreground">{value}</dd>
    </div>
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