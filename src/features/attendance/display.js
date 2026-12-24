import { DEFAULT_WEEKLY_OFF_DAYS, isWeeklyOffKey } from "@/features/attendance/weeklyOff";

export function calendarKind(date, holidays, weeklyOffDays = DEFAULT_WEEKLY_OFF_DAYS) {
  const holiday = (holidays || []).find((item) => item.date === date) || null;
  if (holiday) return { kind: "holiday", holiday };
  if (isWeeklyOffKey(date, weeklyOffDays)) return { kind: "weekly-off", holiday: null };
  return { kind: "work", holiday: null };
}

export function displayAttendance(status, date, holidays, weeklyOffDays = DEFAULT_WEEKLY_OFF_DAYS) {
  const { kind } = calendarKind(date, holidays, weeklyOffDays);
  const stored = status || "";
  if (kind === "holiday") {
    if (!stored || stored === "absent") {
      return { label: "Holiday", pill: "bg-primary/10 text-primary", tone: "text-primary", counted: "" };
    }
    if (stored === "present") {
      return {
        label: "Present (Holiday Duty)",
        pill: "bg-success/10 text-success",
        tone: "text-success",
        counted: "present",
        duty: true,
      };
    }
    if (stored === "half-day") {
      return {
        label: "Half Day (Holiday Duty)",
        pill: "bg-sky-500/10 text-sky-700",
        tone: "text-sky-700",
        counted: "",
        duty: true,
      };
    }
  }
  if (kind === "weekly-off") {
    if (!stored || stored === "absent") {
      return { label: "Weekly Off", pill: "bg-primary/10 text-primary", tone: "text-primary", counted: "" };
    }
    if (stored === "present") {
      return {
        label: "Present (Weekly Off Duty)",
        pill: "bg-success/10 text-success",
        tone: "text-success",
        counted: "present",
        duty: true,
      };
    }
  }
  return null;
}

export const DUTY_APPROVAL = {
  pending: { label: "Pending", pill: "bg-amber-500/10 text-amber-700" },
  approved: { label: "Approved", pill: "bg-success/10 text-success" },
  rejected: { label: "Rejected", pill: "bg-absent/10 text-absent" },
};

export function dutyApprovalState(record) {
  const value = record?.dutyApproval;
  return DUTY_APPROVAL[value] ? value : "pending";
}

export function countedStatus(status, date, holidays, weeklyOffDays = DEFAULT_WEEKLY_OFF_DAYS) {
  const display = displayAttendance(status, date, holidays, weeklyOffDays);
  if (display) return display.counted;
  return status || "";
}

export function offDatesInMonth(monthKey, holidays, joiningDate, today, weeklyOffDays = DEFAULT_WEEKLY_OFF_DAYS) {
  const [year, month] = String(monthKey || "").split("-").map(Number);
  if (!year || month < 1 || month > 12) return [];
  const last = new Date(year, month, 0).getDate();
  const monthStart = `${monthKey}-01`;
  const monthEnd = `${monthKey}-${String(last).padStart(2, "0")}`;
  if (joiningDate && joiningDate > monthEnd) return [];
  const startDay = joiningDate && joiningDate >= monthStart && joiningDate <= monthEnd
    ? Number(joiningDate.slice(8, 10))
    : 1;
  const dates = [];
  for (let day = startDay; day <= last; day += 1) {
    const date = `${monthKey}-${String(day).padStart(2, "0")}`;
    if (today && date > today) continue;
    if (calendarKind(date, holidays, weeklyOffDays).kind !== "work") dates.push(date);
  }
  return dates;
}
