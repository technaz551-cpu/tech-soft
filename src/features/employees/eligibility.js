import { previousPeriod } from "@/features/salaries/calculate";

function dateKey(value) {
  const key = String(value || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : "";
}

function monthBounds(year, month) {
  const yearText = String(year || "").trim();
  const monthText = String(month || "").trim().padStart(2, "0");
  const yearNumber = Number(yearText);
  const monthNumber = Number(monthText);
  if (!yearNumber || monthNumber < 1 || monthNumber > 12) return null;
  const days = new Date(yearNumber, monthNumber, 0).getDate();
  return {
    start: `${yearText}-${monthText}-01`,
    end: `${yearText}-${monthText}-${String(days).padStart(2, "0")}`,
  };
}

/** Whether attendance can be marked for this employee on the given calendar day. */
export function isEmployeeEligibleForAttendance(employee, date) {
  const day = dateKey(date);
  if (!day || !employee) return false;

  const joining = dateKey(employee.joiningDate);
  if (joining && day < joining) return false;

  const lastWorking = dateKey(employee.lastWorkingDate);
  if (lastWorking && day > lastWorking) return false;

  if (employee.status === "inactive") {
    if (!lastWorking) return false;
    return day <= lastWorking;
  }

  return true;
}

/** Employed at any point during a calendar month (reports, historical views). */
export function isEmployeeEmployedInCalendarMonth(employee, year, month) {
  const bounds = monthBounds(year, month);
  if (!bounds || !employee) return false;

  const joining = dateKey(employee.joiningDate);
  if (joining && joining > bounds.end) return false;

  const lastWorking = dateKey(employee.lastWorkingDate);
  if (lastWorking && lastWorking < bounds.start) return false;

  return true;
}

/**
 * January salary uses December attendance — include inactive staff who still
 * worked during that attendance month.
 */
export function isEmployeeEligibleForPayrollMonth(employee, year, month) {
  const attendance = previousPeriod(year, month);
  if (!attendance || !employee) return false;

  const periodStart = `${attendance.key}-01`;
  const periodEnd = `${attendance.key}-${String(attendance.days).padStart(2, "0")}`;

  const joining = dateKey(employee.joiningDate);
  if (joining && joining > periodEnd) return false;

  const lastWorking = dateKey(employee.lastWorkingDate);
  if (lastWorking && lastWorking < periodStart) return false;

  return true;
}