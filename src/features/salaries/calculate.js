import { DEFAULT_WEEKLY_OFF_DAYS, isWeeklyOffKey } from "@/features/attendance/weeklyOff";

export const FIRST_SALARY_NOTE = "First salary next month";
export const SALARY_DAY_DIVISOR = 30;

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

function holidayTypes(holidays) {
  const types = new Map();
  for (const item of holidays || []) {
    if (typeof item === "string") {
      if (item) types.set(item, "paid");
    } else if (item?.date) {
      types.set(item.date, item.type === "unpaid" ? "unpaid" : "paid");
    }
  }
  return types;
}

export function calculateSalary({
  employee,
  year,
  month,
  records,
  holidays,
  weeklyOffDays = DEFAULT_WEEKLY_OFF_DAYS,
}) {
  const previous = previousPeriod(year, month);
  const empty = {
    present: 0,
    absent: 0,
    unmarked: 0,
    unpaidHoliday: 0,
    beforeJoining: 0,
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

  const joinedDuringMonth = Boolean(joining && joining > periodStart && joining <= periodEnd);
  const countedFrom = joinedDuringMonth ? joining : periodStart;
  const beforeJoining = joinedDuringMonth ? Number(joining.slice(8, 10)) - 1 : 0;
  const holidayType = holidayTypes(holidays);
  const byDate = new Map();
  for (const record of records || []) {
    if (employee?.id && record.employeeId && record.employeeId !== employee.id) continue;
    if (!record.date || record.date < countedFrom || record.date > periodEnd) continue;
    byDate.set(record.date, record);
  }

  const counts = { present: 0, absent: 0, unmarked: 0, unpaidHoliday: 0, leave: 0, halfDay: 0 };
  let dutyDays = 0;
  const startDay = Number(countedFrom.slice(8, 10));
  for (let day = startDay; day <= previous.days; day += 1) {
    const date = `${previous.key}-${String(day).padStart(2, "0")}`;
    const record = byDate.get(date);
    const status = record?.status || "";
    const offType = holidayType.get(date) || "";
    const weeklyOff = isWeeklyOffKey(date, weeklyOffDays);
    if (status === "present" && record?.dutyApproval === "approved" && (offType || weeklyOff)) {
      dutyDays += 1;
    }
    if (status === "present") {
      counts.present += 1;
      continue;
    }
    if (status === "leave") {
      counts.leave += 1;
      continue;
    }
    if (status === "half-day") {
      counts.halfDay += 1;
      continue;
    }
    if (offType === "unpaid") {
      counts.unpaidHoliday += 1;
      continue;
    }
    if (offType === "paid" || weeklyOff) continue;
    if (status === "absent") counts.absent += 1;
    else counts.unmarked += 1;
  }

  const base = monthlySalary(employee);
  const deducted = counts.absent + counts.unmarked + counts.unpaidHoliday + beforeJoining + counts.halfDay * 0.5;
  const daily = base / SALARY_DAY_DIVISOR;
  const raw = base - daily * deducted;
  const amount = base > 0 ? Math.max(0, Math.round(raw * 100) / 100) : 0;
  const dutyPay = base > 0 ? Math.round(dutyDays * daily * 100) / 100 : 0;

  return {
    ...counts,
    beforeJoining,
    dutyDays,
    dutyPay,
    amount,
    attendanceMonth: previous.key,
    note: "",
    firstSalary: false,
  };
}
