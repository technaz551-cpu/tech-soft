import { isSundayKey } from "@/features/attendance/sunday";

export const FIRST_SALARY_NOTE = "First salary next month";

const MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];

export function monthName(value) {
  const names = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];
  const index = MONTHS.indexOf(String(value || ""));
  return index >= 0 ? names[index] : "";
}

export function previousPeriod(year, month) {
  const yearNumber = Number(year);
  const monthNumber = Number(month);
  if (!Number.isInteger(yearNumber) || monthNumber < 1 || monthNumber > 12) return null;
  const date = new Date(yearNumber, monthNumber - 2, 1);
  const nextYear = String(date.getFullYear());
  const nextMonth = String(date.getMonth() + 1).padStart(2, "0");
  const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return {
    year: nextYear,
    month: nextMonth,
    key: `${nextYear}-${nextMonth}`,
    days,
    label: `${monthName(nextMonth)} ${nextYear}`,
  };
}

export function monthlySalary(employee) {
  const updated = Number(employee?.updatedSalary) || 0;
  const current = Number(employee?.currentSalary) || 0;
  return updated > 0 ? updated : Math.max(0, current);
}

export function netSalary(amount, extra, deduction) {
  const net = (Number(amount) || 0) + (Number(extra) || 0) - (Number(deduction) || 0);
  return Math.round(net * 100) / 100;
}

export function calculateSalary({ employee, year, month, records, holidays }) {
  const previous = previousPeriod(year, month);
  const empty = {
    present: 0,
    absent: 0,
    leave: 0,
    halfDay: 0,
    dutyDays: 0,
    dutyPay: 0,
    amount: 0,
    attendanceMonth: previous?.key || "",
    note: "",
    firstSalary: false,
  };
  if (!previous) return empty;

  const joining = String(employee?.joiningDate || "");
  const periodStart = `${previous.key}-01`;
  const periodEnd = `${previous.key}-${String(previous.days).padStart(2, "0")}`;
  if (joining && joining > periodEnd) {
    return { ...empty, note: FIRST_SALARY_NOTE, firstSalary: true };
  }

  const countedFrom = joining && joining >= periodStart && joining <= periodEnd ? joining : periodStart;
  const holidayDates = new Set((holidays || []).map((item) => (typeof item === "string" ? item : item?.date)).filter(Boolean));
  const counts = { present: 0, absent: 0, leave: 0, halfDay: 0 };
  let dutyDays = 0;
  for (const record of records || []) {
    if (employee?.id && record.employeeId && record.employeeId !== employee.id) continue;
    if (!record.date || record.date < countedFrom || record.date > periodEnd) continue;
    if (record.status === "present") counts.present += 1;
    else if (record.status === "absent") counts.absent += 1;
    else if (record.status === "leave") counts.leave += 1;
    else if (record.status === "half-day") counts.halfDay += 1;
    if (record.status === "present" && record.dutyApproval === "approved" && (holidayDates.has(record.date) || isSundayKey(record.date))) {
      dutyDays += 1;
    }
  }

  const base = monthlySalary(employee);
  const deducted = counts.absent + counts.halfDay * 0.5;
  const raw = base - (base / 30) * deducted;
  const amount = base > 0 ? Math.max(0, Math.round(raw * 100) / 100) : 0;
  const dutyPay = base > 0 ? Math.round(dutyDays * (base / 30) * 100) / 100 : 0;

  return {
    ...counts,
    dutyDays,
    dutyPay,
    amount,
    attendanceMonth: previous.key,
    note: "",
    firstSalary: false,
  };
}
