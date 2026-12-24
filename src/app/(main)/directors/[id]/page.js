"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo } from "react";
import { useGetDirectorQuery } from "@/features/directors/directorsApi";
import { INCOME_CURRENCIES, normalizeIncomeCurrency } from "@/features/income/currencies";
import { useGetOutRecordsQuery } from "@/features/out/outApi";
import { apiErrorMessage, formatDisplayDate } from "@/lib/format";

const EMPTY_LIST = [];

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

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function netShare(line) {
  return round2((Number(line.earnShare) || 0) - (Number(line.budgetShare) || 0));
}

function emptyCurrencyTotals() {
  return Object.fromEntries(INCOME_CURRENCIES.map((code) => [code, 0]));
}

function plainAmount(amount) {
  return new Intl.NumberFormat("en", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

function summaryAmount(amount, code) {
  const figures = plainAmount(amount);
  if (code === "AUD") return `AUD A$${figures}`;
  if (code === "USD") return `USD $${figures}`;
  return `PKR ${figures}`;
}

function compactCurrencyLine(totals) {
  return INCOME_CURRENCIES.map((code) => summaryAmount(totals[code], code)).join(" · ");
}

function money(amount, currency = "PKR") {
  const value = Number(amount) || 0;
  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
    }).format(value);
  } catch {
    return new Intl.NumberFormat("en-PK", {
      style: "currency",
      currency: "PKR",
      minimumFractionDigits: 2,
    }).format(value);
  }
}

function directorOutShareRows(records, directorId) {
  const key = String(directorId || "");
  const rows = [];
  for (const record of records) {
    const line = (record.divide || []).find((item) => String(item.id) === key);
    if (!line) continue;
    rows.push({
      id: record.id,
      date: record.date,
      currency: normalizeIncomeCurrency(record.currency),
      earnShare: round2(line.earnShare),
      budgetShare: round2(line.budgetShare),
      netShare: netShare(line),
    });
  }
  rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return rows;
}

function sumSharesByCurrency(rows, pick) {
  const totals = emptyCurrencyTotals();
  for (const row of rows) {
    totals[row.currency] = round2(totals[row.currency] + pick(row));
  }
  return totals;
}

export default function DirectorDetailPage() {
  const params = useParams();
  const id = params.id;
  const { data: director, isLoading, isError, error } = useGetDirectorQuery(id, { skip: !id });
  const { data: outData, isLoading: loadingOut } = useGetOutRecordsQuery(undefined, { skip: !id });
  const outRecords = outData ?? EMPTY_LIST;

  const shareRows = useMemo(() => directorOutShareRows(outRecords, id), [outRecords, id]);
  const totalEarnByCurrency = useMemo(
    () => sumSharesByCurrency(shareRows, (row) => row.earnShare),
    [shareRows],
  );
  const totalBudgetByCurrency = useMemo(
    () => sumSharesByCurrency(shareRows, (row) => row.budgetShare),
    [shareRows],
  );
  const totalNetByCurrency = useMemo(
    () => sumSharesByCurrency(shareRows, (row) => row.netShare),
    [shareRows],
  );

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

      <section className="rounded-xl border border-theme-border bg-card p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-foreground">Total Divided Amount</h3>
        <p className="mb-4 text-sm text-muted">
          This director&apos;s saved earn and budget shares from each Out record.
        </p>
        {loadingOut ? (
          <p className="text-sm text-muted">Loading out shares…</p>
        ) : shareRows.length === 0 ? (
          <p className="text-sm text-muted">No Out records include this director yet.</p>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-theme-border">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs text-muted uppercase">
                  <tr className="border-b border-theme-border">
                    <th className="px-3 py-2.5 font-semibold">Date</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Earn share</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Budget share</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Net share</th>
                    <th className="px-3 py-2.5 font-semibold">Currency</th>
                  </tr>
                </thead>
                <tbody>
                  {shareRows.map((row) => (
                    <tr key={row.id} className="border-b border-theme-border last:border-b-0">
                      <td className="px-3 py-2.5 text-foreground">{formatDisplayDate(row.date)}</td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums text-foreground">
                        {money(row.earnShare, row.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums text-absent">
                        {money(row.budgetShare, row.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-success">
                        {money(row.netShare, row.currency)}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-foreground">{row.currency}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-4 grid gap-4 border-t border-theme-border pt-4">
              <TotalCurrencyRow label="Total earn share" totals={totalEarnByCurrency} />
              <TotalCurrencyRow label="Total budget share" totals={totalBudgetByCurrency} />
              <TotalCurrencyRow label="Total net share" totals={totalNetByCurrency} />
            </dl>
          </>
        )}
      </section>
    </div>
  );
}

function TotalCurrencyRow({ label, totals }) {
  return (
    <div>
      <dt className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</dt>
      <dd className="mt-1 text-sm font-medium leading-snug text-foreground">
        {compactCurrencyLine(totals)}
      </dd>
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