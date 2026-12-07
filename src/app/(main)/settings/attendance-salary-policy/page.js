import Link from "next/link";

const ATTENDANCE_RULES = [
  {
    label: "Present",
    effect: "Full day paid. Nothing is deducted.",
    tone: "border-primary/15 bg-primary/5 text-primary",
  },
  {
    label: "Leave",
    effect: "Paid day. Nothing is deducted.",
    tone: "border-emerald-100 bg-emerald-50 text-success",
  },
  {
    label: "Absent",
    effect: "One full day is deducted from the monthly salary.",
    tone: "border-red-100 bg-red-50 text-absent",
  },
  {
    label: "Half Day",
    effect: "Half a day is deducted from the monthly salary.",
    tone: "border-amber-100 bg-amber-50 text-amber-700",
  },
];

export default function AttendanceSalaryPolicyPage() {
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

      <PolicyCard title="Pay month">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="Attendance month">
            The month you select is the month of work. Its marked days are the attendance used for pay.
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
          Days with no attendance mark are not deducted. Only absent days and half days reduce the monthly salary.
        </p>
      </PolicyCard>

      <PolicyCard title="Salary amount">
        <ol className="grid gap-3 text-sm text-foreground">
          <li className="rounded-xl border border-theme-border px-4 py-3">
            The monthly salary is the updated salary when it is greater than zero. Otherwise it is the current salary.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            One day equals the monthly salary divided by 30.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            Amount = monthly salary − (one day × absent days) − (one day × half days × 0.5). The amount cannot be below zero.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            Net salary = Amount + Extra + approved duty pay − Deduction. Net salary cannot be negative.
          </li>
          <li className="rounded-xl border border-theme-border px-4 py-3">
            Each approved Holiday Duty or Sunday Duty adds one day at monthly salary ÷ 30. Pending and rejected duty are not paid. Refresh replaces this duty pay and does not add it again.
          </li>
        </ol>
      </PolicyCard>

      <PolicyCard title="Joining date">
        <ul className="grid gap-3 text-sm text-foreground sm:grid-cols-2">
          <PolicyPoint title="Joined during the month">
            Attendance before the joining date is ignored. Days with no mark, including days before joining, are not deducted.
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
          <PolicyPoint title="Pending">
            Extra, deduction, and a manual amount can be changed. Refresh from Attendance updates the counts and does not replace a saved manual amount.
          </PolicyPoint>
          <PolicyPoint title="Paid">
            Mark Paid sets the status to Paid and the payment date to today. A paid salary stays locked.
          </PolicyPoint>
          <PolicyPoint title="Adjusted">
            A manual amount shows an Adjusted badge. Reset to Auto restores the attendance calculation.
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
