"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  useGetAttendancePolicyQuery,
  useUpdateAttendancePolicyMutation,
} from "@/features/attendance/attendancePolicyApi";
import {
  DEFAULT_WEEKLY_OFF_DAYS,
  WEEKDAY_OPTIONS,
  formatWeeklyOffDayLabels,
  normalizeWeeklyOffDays,
} from "@/features/attendance/weeklyOff";
import { apiErrorMessage } from "@/lib/format";

const ATTENDANCE_RULES = [
  {
    label: "Present",
    effect: "Full day paid. Nothing is deducted.",
    tone: "border-primary/15 bg-primary/5 text-primary",
  },
  {
    label: "Leave",
    effect: "Approved leave is a paid day. Nothing is deducted.",
    tone: "border-emerald-100 bg-emerald-50 text-success",
  },
  {
    label: "Absent",
    effect: "One day is deducted. One day is monthly salary ÷ 30.",
    tone: "border-red-100 bg-red-50 text-absent",
  },
  {
    label: "Unmarked",
    effect: "A working day with no mark is deducted the same as Absent. One day is monthly salary ÷ 30.",
    tone: "border-orange-100 bg-orange-50 text-orange-700",
  },
  {
    label: "Half Day",
    effect: "Half the day is paid. Half a day is deducted, at half of monthly salary ÷ 30.",
    tone: "border-amber-100 bg-amber-50 text-amber-700",
  },
];

export default function AttendanceSalaryPolicyPage() {
  const { data: policy, isLoading } = useGetAttendancePolicyQuery();
  const [updatePolicy, { isLoading: saving }] = useUpdateAttendancePolicyMutation();
  const [selectedDays, setSelectedDays] = useState(() => [...DEFAULT_WEEKLY_OFF_DAYS]);
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");

  const savedDays = useMemo(
    () => normalizeWeeklyOffDays(policy?.weeklyOffDays ?? DEFAULT_WEEKLY_OFF_DAYS),
    [policy?.weeklyOffDays],
  );

  useEffect(() => {
    setSelectedDays(savedDays);
  }, [savedDays]);

  const weeklyOffLabel = formatWeeklyOffDayLabels(selectedDays);

  async function saveWeeklyOff(event) {
    event.preventDefault();
    setFormError("");
    setMessage("");
    try {
      await updatePolicy({ weeklyOffDays: selectedDays }).unwrap();
      setMessage("Weekly off days saved.");
    } catch (error) {
      setFormError(apiErrorMessage(error, "Could not save weekly off days"));
    }
  }

  function toggleDay(value) {
    setSelectedDays((current) => {
      const set = new Set(current);
      if (set.has(value)) set.delete(value);
      else set.add(value);
      return normalizeWeeklyOffDays([...set]);
    });
    setMessage("");
  }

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
          <span className="text-foreground">Attendance & Salary Policy</span>
        </nav>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Attendance & Salary Policy</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Salary is paid in the month after the attendance month. December attendance is paid as the January salary.
        </p>
      </header>

      <PolicyCard title="Weekly off days">
        <p className="mb-4 text-sm text-muted">
          Choose which weekdays repeat as Weekly Off every week in Attendance, Salaries, and Reports. Public holidays stay separate and are managed under Settings → Holidays.
        </p>
        {isLoading ? <p className="text-sm text-muted">Loading weekly off settings…</p> : null}
        <form onSubmit={saveWeeklyOff} className="flex flex-col gap-4">
          <fieldset>
            <legend className="sr-only">Weekly off days</legend>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {WEEKDAY_OPTIONS.map((item) => (
                <label
                  key={item.value}
                  className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-theme-border px-4 py-3 text-sm text-foreground transition hover:bg-sidebar"
                >
                  <input
                    type="checkbox"
                    checked={selectedDays.includes(item.value)}
                    onChange={() => toggleDay(item.value)}
                    disabled={isLoading || saving}
                    className="h-4 w-4 rounded border-theme-border text-primary focus:ring-primary"
                  />
                  <span className="font-medium">{item.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="text-sm text-muted">
            Selected: <span className="font-medium text-foreground">{weeklyOffLabel}</span>
          </p>
          {formError ? (
            <p className="text-sm text-absent" role="alert">
              {formError}
            </p>
          ) : null}
          {message ? <p className="text-sm font-medium text-success">{message}</p> : null}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isLoading || saving}
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save weekly off days"}
            </button>
          </div>
        </form>
      </PolicyCard>

      <PolicyCard title="Pay month">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="Attendance month">
            The month you select is the month of work. Pay uses that month’s attendance, including working days that have no mark.
          </PolicyPoint>
          <PolicyPoint title="Salary month">
            Pay is recorded in the next calendar month. November attendance becomes the December salary, and December attendance becomes the January salary.
          </PolicyPoint>
        </ul>
      </PolicyCard>

      <PolicyCard title="Attendance">
        <div className="grid gap-3 sm:grid-cols-2">
          {ATTENDANCE_RULES.map((rule) => (
            <article key={rule.label} className={`rounded-xl border px-4 py-3 ${rule.tone}`}>
              <p className="text-sm font-semibold">{rule.label}</p>
              <p className="mt-1 text-sm text-foreground">{rule.effect}</p>
            </article>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">
          Only Present, approved Leave, Half Day, Weekly Off, and Paid Holidays are paid. Half Day is paid at 50%. Unmarked working days are deducted the same as Absent. Configured Weekly Off days and Paid Holidays are not deducted.
        </p>
      </PolicyCard>

      <PolicyCard title="Weekly off">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="Weekly Off">
            On selected weekly off days, an employee who is unmarked or absent is shown as Weekly Off and cannot be marked Absent. Weekly Off is paid and is not deducted.
          </PolicyPoint>
          <PolicyPoint title="Weekly Off Duty">
            An employee who works on a weekly off day can be marked Present. That day is shown as Present (Weekly Off Duty).
          </PolicyPoint>
        </ul>
      </PolicyCard>

      <PolicyCard title="Holidays">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="Paid or Unpaid">
            A holiday has a date, a name, and a type of Paid or Unpaid. Both types are shown the same way in attendance. A paid holiday is not deducted. An unpaid holiday is deducted as one day, monthly salary ÷ 30, including when it falls on a weekly off day, unless that day is Present, approved Leave, or Half Day. An approved duty day pays the same extra day for either type.
          </PolicyPoint>
          <PolicyPoint title="Holiday">
            On that date, an employee who is unmarked or absent is shown as Holiday instead of Absent or Unmarked, and cannot be marked Absent.
          </PolicyPoint>
          <PolicyPoint title="Holiday Duty">
            An employee who works can be marked Present. That day is shown as Present (Holiday Duty). A public holiday takes priority over Weekly Off on the same date.
          </PolicyPoint>
          <PolicyPoint title="Other marks">
            Leave and Half Day saved on a weekly off day or holiday stay as Leave and Half Day. They are paid the same way as on a working day: Leave in full, Half Day at 50%.
          </PolicyPoint>
        </ul>
      </PolicyCard>

      <PolicyCard title="Duty approval">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="Pending">
            Present (Holiday Duty) and Present (Weekly Off Duty) start as Pending. Pending duty is not paid.
          </PolicyPoint>
          <PolicyPoint title="Approved or Rejected">
            Approve and Reject are available on the Attendance page. Employee Attendance History shows only the status. Rejected duty is not paid.
          </PolicyPoint>
        </ul>
      </PolicyCard>

      <PolicyCard title="Salary amount">
        <ol className="grid gap-3 text-sm text-foreground">
          <li className="rounded-xl border border-theme-border px-4 py-3">
            The monthly salary is the updated salary when it is greater than zero. Otherwise it is the current salary.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            One day is always monthly salary ÷ 30. Absent, unmarked working days, unpaid holidays, days before joining, half day, and approved duty all use this fixed day, not the number of calendar days in the month.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            Amount = monthly salary − (one day × absent days) − (one day × unmarked working days) − (one day × unpaid holiday days) − (one day × days before joining) − (one day × half days × 0.5). Present, approved Leave, Weekly Off, and Paid Holidays on or after the joining date are not deducted. The amount cannot be below zero.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            Each approved Holiday Duty or Weekly Off Duty day adds one extra day, monthly salary ÷ 30. The salary page shows this as Duty pay.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            Net salary = Amount + Extra + approved duty pay − Deduction. Net salary cannot be negative. Refresh replaces duty pay and does not add it again.
          </li>
        </ol>
      </PolicyCard>

      <PolicyCard title="Joining date">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="Joined during the month">
            Each day from the first of the attendance month through the day before the joining date is deducted at monthly salary ÷ 30. Salary Details shows this as Before Joining Cut. Those days are not counted as Absent or Unmarked. Days on or after the joining date follow the normal attendance rules.
          </PolicyPoint>
          <PolicyPoint title="Joined after the attendance month">
            The salary amount is zero and the note is “First salary next month”.
          </PolicyPoint>
        </ul>
      </PolicyCard>

      <PolicyCard title="Saved salaries">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="One record">
            Each employee has one salary for a month. The Salaries page lists active employees.
          </PolicyPoint>
          <PolicyPoint title="Manual adjustment">
            A pending salary can change Extra, Deduction, and Amount. A changed amount shows an Adjusted badge. Refresh from Attendance updates the attendance counts and duty pay, and does not replace the saved manual amount. Reset to Auto restores the calculated amount.
          </PolicyPoint>
          <PolicyPoint title="Paid">
            Mark Paid sets the status to Paid and the payment date to today. A paid salary stays locked.
          </PolicyPoint>
        </ul>
      </PolicyCard>
    </div>
  );
}

function PolicyCard({ title, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
      <div className="bg-[#F5F3FF] px-5 py-3">
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function PolicyPoint({ title, children }) {
  return (
    <li className="rounded-xl border border-theme-border px-4 py-3">
      <p className="font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-muted">{children}</p>
    </li>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
    </svg>
  );
}