import { DEFAULT_WEEKLY_OFF_DAYS, isWeeklyOffKey as checkWeeklyOff } from "@/features/attendance/weeklyOff";

export function isWeeklyOffKey(value, weeklyOffDays = DEFAULT_WEEKLY_OFF_DAYS) {
  return checkWeeklyOff(value, weeklyOffDays);
}