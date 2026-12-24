"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useGetDirectorsQuery } from "@/features/directors/directorsApi";
import {
  useCreateOutRecordMutation,
  useDeleteOutRecordMutation,
  useGetOutRecordsQuery,
  useUpdateOutRecordMutation,
} from "@/features/out/outApi";
import { INCOME_CURRENCIES, INCOME_CURRENCY_DEFAULT, normalizeIncomeCurrency } from "@/features/income/currencies";
import { computeOutShares } from "@/features/out/shares";
import { apiErrorMessage, formatDisplayDate, localDateKey } from "@/lib/format";

const EMPTY_LIST = [];
const PAGE_SIZES = [5, 10, 15, 25, 50];

const controlClassName =
  "h-9 rounded-md border border-theme-border bg-card px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary";

const fieldClassName =
  "w-full rounded-xl border border-theme-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/30";

const iconButtonClassName =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition";

const tableHeadClassName = "px-3 py-2.5 text-xs font-semibold tracking-wide";
const tableCellClassName = "px-3 py-2.5 align-middle text-sm leading-normal whitespace-nowrap";

const emptyFormValues = (today) => ({
  date: today,
  earn: "",
  budget: "",
  currency: INCOME_CURRENCY_DEFAULT,
  directorIds: [],
});

function outCurrency(record) {
  return normalizeIncomeCurrency(record?.currency);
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

const CURRENCY_BREAKDOWN_TONE = {
  PKR: "text-success",
  AUD: "text-primary",
  USD: "text-sky-700",
};

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

// What a director actually receives: earn share minus budget share.
function netShare(line) {
  return round2((Number(line.earnShare) || 0) - (Number(line.budgetShare) || 0));
}

function extraNet(source) {
  return round2((Number(source.extraEarn) || 0) - (Number(source.extraBudget) || 0));
}

function divideLabel(divide, currency = "PKR") {
  if (!divide?.length) return "—";
  return divide.map((item) => `${item.fullName} ${money(netShare(item), currency)}`).join(", ");
}

export default function OutPage() {
  const today = localDateKey();
  const { data: recordsData, isLoading, isError, error } = useGetOutRecordsQuery();
  const records = recordsData ?? EMPTY_LIST;
  const directorsQuery = useGetDirectorsQuery();
  const directors = directorsQuery.data ?? EMPTY_LIST;
  const [createOut, { isLoading: creating }] = useCreateOutRecordMutation();
  const [updateOut, { isLoading: updating }] = useUpdateOutRecordMutation();
  const [deleteOut, { isLoading: deleting }] = useDeleteOutRecordMutation();

  const [dialog, setDialog] = useState(null);
  const [formError, setFormError] = useState("");
  const [query, setQuery] = useState("");
  const [currency, setCurrency] = useState("");
  const [pageSize, setPageSize] = useState(5);
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [viewing, setViewing] = useState(null);

  const saving = creating || updating;

  const allCurrenciesView = !currency;
  const summaryCurrency = currency || INCOME_CURRENCY_DEFAULT;

  const currencyRecords = useMemo(
    () => (currency ? records.filter((record) => outCurrency(record) === currency) : records),
    [records, currency],
  );

  const totalEarn = useMemo(
    () => currencyRecords.reduce((sum, record) => sum + (Number(record.earn) || 0), 0),
    [currencyRecords],
  );
  const totalBudget = useMemo(
    () => currencyRecords.reduce((sum, record) => sum + (Number(record.budget) || 0), 0),
    [currencyRecords],
  );

  // Total divided, Extra and each director's total, all as net amounts (earn share - budget share).
  const totals = useMemo(() => {
    const byDirector = new Map();
    let divided = 0;
    let extra = 0;
    currencyRecords.forEach((record) => {
      (record.divide || []).forEach((line) => {
        const net = netShare(line);
        divided += net;
        const current = byDirector.get(line.id) || { id: line.id, name: line.fullName, total: 0 };
        current.total += net;
        byDirector.set(line.id, current);
      });
      extra += extraNet(record);
    });
    return {
      divided: round2(divided),
      extra: round2(extra),
      directors: [...byDirector.values()].map((item) => ({ ...item, total: round2(item.total) })),
    };
  }, [currencyRecords]);

  const summaryByCurrency = useMemo(() => {
    const earn = emptyCurrencyTotals();
    const budget = emptyCurrencyTotals();
    const divided = emptyCurrencyTotals();
    const extra = emptyCurrencyTotals();
    currencyRecords.forEach((record) => {
      const code = outCurrency(record);
      earn[code] = round2(earn[code] + (Number(record.earn) || 0));
      budget[code] = round2(budget[code] + (Number(record.budget) || 0));
      (record.divide || []).forEach((line) => {
        divided[code] = round2(divided[code] + netShare(line));
      });
      extra[code] = round2(extra[code] + extraNet(record));
    });
    return { earn, budget, divided, extra };
  }, [currencyRecords]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return records.filter((record) => {
      const matchesCurrency = !currency || outCurrency(record) === currency;
      if (!matchesCurrency) return false;
      if (!term) return true;
      return [
        record.date,
        divideLabel(record.divide, outCurrency(record)),
        outCurrency(record),
        String(record.earn),
        String(record.budget),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [records, query, currency]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const startIndex = filtered.length === 0 ? 0 : (page - 1) * pageSize;
  const pageRows = filtered.slice(startIndex, startIndex + pageSize);
  const showingFrom = filtered.length === 0 ? 0 : startIndex + 1;
  const showingTo = startIndex + pageRows.length;

  function updateFilter(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function openCreate() {
    setFormError("");
    setDialog({ mode: "create", values: emptyFormValues(today) });
  }

  function openEdit(record) {
    setFormError("");
    setDialog({
      mode: "edit",
      id: record.id,
      values: {
        date: record.date,
        earn: String(record.earn),
        budget: String(record.budget),
        currency: outCurrency(record),
        directorIds: [...(record.directorIds || [])],
      },
    });
  }

  async function handleSubmit(values) {
    setFormError("");
    const payload = {
      date: values.date,
      earn: values.earn,
      budget: values.budget,
      currency: values.currency,
      directorIds: values.directorIds,
    };
    try {
      if (dialog?.mode === "edit") {
        await updateOut({ id: dialog.id, ...payload }).unwrap();
      } else {
        await createOut(payload).unwrap();
      }
      setDialog(null);
    } catch (saveError) {
      setFormError(apiErrorMessage(saveError, "Could not save out record"));
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleteError("");
    try {
      await deleteOut(pendingDelete.id).unwrap();
      if (dialog?.mode === "edit" && dialog.id === pendingDelete.id) setDialog(null);
      setPendingDelete(null);
    } catch (failure) {
      setDeleteError(apiErrorMessage(failure, "Could not delete out record"));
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
          <span className="text-foreground">Out</span>
        </nav>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Out</h1>
            <p className="mt-1 text-sm text-muted">
              Record outgoing amounts and divide them across directors.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex shrink-0 items-center rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover"
          >
            Add Out
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <SummaryCard
          label="Total earn"
          loading={isLoading}
          value={money(totalEarn, summaryCurrency)}
          currencyTotals={!isLoading && allCurrenciesView ? summaryByCurrency.earn : null}
          allCurrenciesLayout={allCurrenciesView}
          note="Sum of earn on all out records"
        />
        <SummaryCard
          label="Total budget"
          loading={isLoading}
          value={money(totalBudget, summaryCurrency)}
          currencyTotals={!isLoading && allCurrenciesView ? summaryByCurrency.budget : null}
          allCurrenciesLayout={allCurrenciesView}
          note="Sum of budget on all out records"
          tone="text-absent"
        />
        <SummaryCard
          label="Total divided"
          loading={isLoading}
          value={money(totals.divided, summaryCurrency)}
          currencyTotals={!isLoading && allCurrenciesView ? summaryByCurrency.divided : null}
          allCurrenciesLayout={allCurrenciesView}
          note="Given to directors (earn share - budget share)"
          tone="text-success"
        />
        <SummaryCard
          label="Extra"
          loading={isLoading}
          value={money(totals.extra, summaryCurrency)}
          currencyTotals={!isLoading && allCurrenciesView ? summaryByCurrency.extra : null}
          allCurrenciesLayout={allCurrenciesView}
          note="Not given to any director"
          tone="text-primary"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-theme-border px-4 py-3.5 lg:flex-nowrap">
          <label className="flex shrink-0 items-center gap-2 text-sm text-muted">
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
          <div className="ml-auto flex w-full shrink-0 items-center gap-2 sm:w-auto">
            <select
              value={currency}
              onChange={updateFilter(setCurrency)}
              className={`${controlClassName} w-[8.5rem] shrink-0`}
              aria-label="Currency"
            >
              <option value="">All currencies</option>
              {INCOME_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <input
              value={query}
              onChange={updateFilter(setQuery)}
              placeholder="Search..."
              aria-label="Search out records"
              className={`${controlClassName} w-full min-w-0 sm:w-44`}
            />
          </div>
        </div>

        {isLoading ? <p className="p-6 text-sm text-muted">Loading records…</p> : null}
        {isError ? (
          <p className="p-6 text-sm text-absent" role="alert">
            {apiErrorMessage(error, "Could not load out records")}
          </p>
        ) : null}
        {!isLoading && !isError && records.length === 0 ? (
          <p className="p-6 text-sm text-muted">No out records yet. Add the first out record.</p>
        ) : null}
        {!isLoading && !isError && records.length > 0 && filtered.length === 0 ? (
          <p className="p-6 text-sm text-muted">No records match these filters.</p>
        ) : null}

        {pageRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] table-fixed text-left">
              <thead className="text-muted uppercase">
                <tr className="border-b border-theme-border">
                  <th className={`${tableHeadClassName} w-[7%] text-left`}>S.No</th>
                  <th className={`${tableHeadClassName} w-[15%] text-left`}>Date</th>
                  <th className={`${tableHeadClassName} w-[15%] text-left`}>Earn</th>
                  <th className={`${tableHeadClassName} w-[15%] text-left`}>Budget</th>
                  <th className={`${tableHeadClassName} w-[33%] text-left`}>Divide</th>
                  <th className={`${tableHeadClassName} w-[15%] text-left`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((record, index) => (
                  <tr key={record.id} className="border-b border-theme-border last:border-b-0">
                    <td className={`${tableCellClassName} text-muted tabular-nums`}>
                      {startIndex + index + 1}
                    </td>
                    <td className={tableCellClassName}>{formatDisplayDate(record.date)}</td>
                    <td className={`${tableCellClassName} font-medium tabular-nums`}>
                      {money(record.earn, outCurrency(record))}
                    </td>
                    <td className={`${tableCellClassName} font-medium tabular-nums`}>
                      {money(record.budget, outCurrency(record))}
                    </td>
                    <td className="px-3 py-2.5 align-middle text-sm leading-normal">
                      {record.divide?.length ? (
                        <ul className="space-y-0.5">
                          {record.divide.map((line) => (
                            <li key={line.id} className="flex items-baseline gap-2">
                              <span className="truncate text-foreground">{line.fullName}</span>
                              <span className="font-medium whitespace-nowrap text-foreground tabular-nums">
                                {money(netShare(line), outCurrency(record))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className={tableCellClassName}>
                      <div className="flex flex-nowrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(record)}
                          aria-label="View out record"
                          title="View details"
                          className={`${iconButtonClassName} border-primary bg-primary text-white hover:bg-primary-hover`}
                        >
                          <EyeIcon />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(record)}
                          aria-label="Edit out record"
                          title="Edit"
                          className={`${iconButtonClassName} border-theme-border text-primary hover:bg-primary/10`}
                        >
                          <PencilIcon />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError("");
                            setPendingDelete(record);
                          }}
                          aria-label="Delete out record"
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
          </div>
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
        <OutDialog
          key={dialog.mode === "edit" ? dialog.id : "create"}
          title={dialog.mode === "edit" ? "Edit out record" : "Add out record"}
          initialValues={dialog.values}
          directors={directors}
          loadingDirectors={directorsQuery.isLoading}
          directorsError={directorsQuery.isError}
          directorsLoadError={directorsQuery.error}
          pending={saving}
          error={formError}
          onClose={() => {
            if (!saving) setDialog(null);
          }}
          onSubmit={handleSubmit}
        />
      ) : null}

      {viewing ? <OutView record={viewing} onClose={() => setViewing(null)} /> : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Delete out record?"
          message="This removes the saved out record. This cannot be undone."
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

function OutView({ record, onClose }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const lines = record.divide || [];
  const currency = outCurrency(record);
  const remaining = round2((Number(record.earn) || 0) - (Number(record.budget) || 0));
  const divided = round2(lines.reduce((sum, line) => sum + netShare(line), 0));
  const extra = extraNet(record);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        aria-label="Close out details"
        className="absolute inset-0 bg-foreground/40"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="out-view-title"
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-theme-border bg-card p-5 shadow-sm"
      >
        <h2 id="out-view-title" className="text-lg font-semibold text-foreground">
          Out details
        </h2>
        <p className="mt-0.5 text-sm text-muted">{formatDisplayDate(record.date)}</p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <ViewStat label="Earn" value={money(record.earn, currency)} />
          <ViewStat label="Budget" value={money(record.budget, currency)} />
          <ViewStat label="Remaining (Earn - Budget)" value={money(remaining, currency)} />
          <ViewStat label="Given to directors" value={money(divided, currency)} tone="text-success" />
        </div>

        <section className="mt-4">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Divide</h3>
          <div className="overflow-x-auto rounded-xl border border-theme-border">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead className="text-[11px] text-muted uppercase">
                <tr className="border-b border-theme-border">
                  <th className="px-3 py-2 font-semibold">Director</th>
                  <th className="px-3 py-2 text-right font-semibold">%</th>
                  <th className="px-3 py-2 text-right font-semibold">Earn share</th>
                  <th className="px-3 py-2 text-right font-semibold">Budget share</th>
                  <th className="px-3 py-2 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((line) => (
                  <tr key={line.id} className="border-b border-theme-border last:border-b-0">
                    <td className="px-3 py-2 font-medium text-foreground">{line.fullName}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground">
                      {line.percentage}%
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground">
                      {money(line.earnShare, currency)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-foreground">
                      {money(line.budgetShare, currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-foreground">
                      {money(netShare(line), currency)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-primary/5">
                  <td className="px-3 py-2 font-semibold text-foreground">Extra</td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums text-foreground">
                    {record.extraPercentage ?? 0}%
                  </td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums text-primary">
                    {money(record.extraEarn, currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums text-primary">
                    {money(record.extraBudget, currency)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-primary">
                    {money(extra, currency)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted">
            Amount = earn share - budget share. Extra is the part not given to any director.
          </p>
        </section>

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

function ViewStat({ label, value, tone = "text-foreground" }) {
  return (
    <div className="rounded-xl border border-theme-border bg-background/50 px-3 py-2">
      <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">{label}</p>
      <p className={`mt-0.5 text-sm font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

function OutDialog({
  title,
  initialValues,
  directors,
  loadingDirectors,
  directorsError,
  directorsLoadError,
  pending,
  error,
  onClose,
  onSubmit,
}) {
  const [date, setDate] = useState(initialValues.date);
  const [earn, setEarn] = useState(initialValues.earn);
  const [budget, setBudget] = useState(initialValues.budget);
  const [currency, setCurrency] = useState(initialValues.currency || INCOME_CURRENCY_DEFAULT);
  const [directorIds, setDirectorIds] = useState(initialValues.directorIds || []);

  const selectedSet = useMemo(() => new Set(directorIds), [directorIds]);

  const selectedDirectors = useMemo(
    () => directors.filter((director) => selectedSet.has(director.id)),
    [directors, selectedSet],
  );

  const shares = useMemo(
    () => computeOutShares(earn, budget, selectedDirectors),
    [earn, budget, selectedDirectors],
  );

  const percentageBlocked = shares.exceedsPercentageCap;

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape" && !pending) onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, pending]);

  function toggleDirector(id) {
    setDirectorIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return [...next];
    });
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (percentageBlocked) return;
    if (directorIds.length === 0) return;
    onSubmit({ date, earn, budget, currency, directorIds });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        aria-label="Close out form"
        className="absolute inset-0 bg-foreground/40"
        onClick={onClose}
      />
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="out-dialog-title"
        className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-y-auto rounded-2xl border border-theme-border bg-card p-6 shadow-sm"
      >
        <h2 id="out-dialog-title" className="text-lg font-semibold text-foreground">
          {title}
        </h2>
        <p className="mb-5 text-sm text-muted">
          Enter earn and budget, then select one or more directors to divide.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date" required className="sm:col-span-2">
            <input
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={fieldClassName}
            />
          </Field>
          <Field label="Earn" required>
            <input
              type="number"
              required
              min="0"
              step="0.01"
              placeholder="0.00"
              value={earn}
              onChange={(event) => setEarn(event.target.value)}
              className={fieldClassName}
            />
          </Field>
          <Field label="Budget" required>
            <input
              type="number"
              required
              min="0"
              step="0.01"
              placeholder="0.00"
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
              className={fieldClassName}
            />
          </Field>
          <Field label="Currency" required className="sm:col-span-2">
            <select
              required
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              className={fieldClassName}
            >
              {INCOME_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-4">
          <p className="text-sm font-medium text-foreground">
            Divide<span className="text-absent"> *</span>
          </p>
          <p className="mt-1 text-sm text-muted">Select directors who share this out.</p>
          {loadingDirectors ? <p className="mt-3 text-sm text-muted">Loading directors…</p> : null}
          {directorsError ? (
            <p className="mt-3 text-sm text-absent" role="alert">
              {apiErrorMessage(directorsLoadError, "Could not load directors")}
            </p>
          ) : null}
          {!loadingDirectors && !directorsError && directors.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              No directors yet.{" "}
              <Link href="/directors" className="font-medium text-primary hover:text-primary-hover">
                Add directors
              </Link>{" "}
              first.
            </p>
          ) : null}
          {!loadingDirectors && directors.length > 0 ? (
            <ul className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
              {directors.map((director) => {
                const checked = selectedSet.has(director.id);
                const share =
                  Number(director.percentage) % 1 === 0
                    ? String(director.percentage)
                    : Number(director.percentage).toFixed(2);
                return (
                  <li key={director.id}>
                    <label
                      className={
                        checked
                          ? "flex cursor-pointer items-start gap-3 rounded-xl border border-primary bg-primary/5 px-3 py-2.5 transition"
                          : "flex cursor-pointer items-start gap-3 rounded-xl border border-theme-border bg-background px-3 py-2.5 transition hover:border-primary/40"
                      }
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 h-4 w-4 rounded border-theme-border text-primary focus:ring-primary"
                        checked={checked}
                        onChange={() => toggleDirector(director.id)}
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {director.fullName}
                        </span>
                        <span className="text-xs text-muted">{share}% ownership</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        {selectedDirectors.length > 0 && (earn !== "" || budget !== "") ? (
          <div className="mt-4 overflow-hidden rounded-xl border border-theme-border">
            <div className="border-b border-theme-border bg-sidebar/50 px-3 py-2">
              <p className="text-xs font-semibold tracking-wide text-muted uppercase">
                Share breakdown
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Selected ownership:{" "}
                <span
                  className={percentageBlocked ? "font-medium text-absent" : "font-medium text-foreground"}
                >
                  {shares.totalPercentage}%
                </span>
                {percentageBlocked ? " — cannot exceed 100%" : null}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-left text-xs">
                <thead className="text-[10px] text-muted uppercase">
                  <tr className="border-b border-theme-border">
                    <th className="px-3 py-2 font-semibold">Director</th>
                    <th className="px-3 py-2 text-right font-semibold">%</th>
                    <th className="px-3 py-2 text-right font-semibold">Earn share</th>
                    <th className="px-3 py-2 text-right font-semibold">Budget share</th>
                    <th className="px-3 py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {shares.lines.map((line) => (
                    <tr key={line.id} className="border-b border-theme-border last:border-b-0">
                      <td className="px-3 py-2 font-medium text-foreground">{line.fullName}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-foreground">
                        {line.percentage}%
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-foreground">
                        {money(line.earnShare, currency)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-foreground">
                        {money(line.budgetShare, currency)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-foreground">
                        {money(netShare(line), currency)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-primary/5">
                    <td className="px-3 py-2 font-semibold text-foreground">Extra</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums text-foreground">
                      {shares.extraPercentage}%
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-primary">
                      {money(shares.extraEarn, currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-primary">
                      {money(shares.extraBudget, currency)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums text-primary">
                      {money(extraNet(shares), currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {percentageBlocked ? (
          <p className="mt-4 text-sm text-absent" role="alert">
            Combined ownership of selected directors is {shares.totalPercentage}%. Lower your
            selection to 100% or below before saving.
          </p>
        ) : null}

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
            disabled={
              pending || directors.length === 0 || directorIds.length === 0 || percentageBlocked
            }
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save out"}
          </button>
        </div>
      </form>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  note,
  tone = "text-foreground",
  loading = false,
  currencyTotals = null,
  allCurrenciesLayout = false,
}) {
  return (
    <article
      className={
        allCurrenciesLayout
          ? "flex min-h-[4.5rem] min-w-0 flex-col justify-center rounded-xl border border-theme-border bg-card px-3 py-2 shadow-sm"
          : "min-w-0 rounded-xl border border-theme-border bg-card px-3 py-3 shadow-sm"
      }
    >
      <p
        className={
          allCurrenciesLayout
            ? "truncate text-xs font-semibold tracking-wide text-muted uppercase"
            : "truncate text-[10px] font-semibold tracking-wide text-muted uppercase"
        }
      >
        {label}
      </p>
      {loading ? (
        <p className="mt-0.5 text-xs text-muted">—</p>
      ) : currencyTotals ? (
        <CurrencyBreakdown totals={currencyTotals} compact />
      ) : (
        <p className={`mt-0.5 truncate text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
      )}
      {allCurrenciesLayout ? null : (
        <p className="mt-0.5 text-[10px] leading-snug text-muted line-clamp-2">{note}</p>
      )}
    </article>
  );
}

function CurrencyBreakdown({ totals, compact = false }) {
  if (compact) {
    return (
      <div className="mt-0.5 space-y-0.5 text-base leading-snug">
        {INCOME_CURRENCIES.map((code) => (
          <p key={code} className={`font-medium ${CURRENCY_BREAKDOWN_TONE[code]}`}>
            {summaryAmount(totals[code], code)}
          </p>
        ))}
      </div>
    );
  }

  return (
    <p className="mt-0.5 text-sm leading-snug">
      {INCOME_CURRENCIES.map((code, index) => (
        <span key={code}>
          {index > 0 ? <span className="text-muted"> · </span> : null}
          <span className={`font-medium ${CURRENCY_BREAKDOWN_TONE[code]}`}>
            {summaryAmount(totals[code], code)}
          </span>
        </span>
      ))}
    </p>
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