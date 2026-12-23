"use client";

import { DUTY_APPROVAL, displayAttendance, dutyApprovalState } from "@/features/attendance/display";

export default function DutyReview({ record, holidays, weeklyOffDays, onReview, busy, readOnly = false }) {
  const display = displayAttendance(record?.status, record?.date, holidays, weeklyOffDays);
  if (!display?.duty || !record?.id || String(record.id).startsWith("off-")) {
    return <span className="text-muted">—</span>;
  }
  const state = dutyApprovalState(record);
  const meta = DUTY_APPROVAL[state];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${meta.pill}`}>
        {meta.label}
      </span>
      {!readOnly && state !== "approved" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onReview(record.id, "approved")}
          className="rounded-md px-2 py-1 text-xs font-medium text-success disabled:opacity-40"
        >
          Approve
        </button>
      ) : null}
      {!readOnly && state !== "rejected" ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => onReview(record.id, "rejected")}
          className="rounded-md px-2 py-1 text-xs font-medium text-absent disabled:opacity-40"
        >
          Reject
        </button>
      ) : null}
    </div>
  );
}
