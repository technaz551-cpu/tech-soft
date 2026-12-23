export const DEFAULT_WEEKLY_OFF_DAYS = [0, 6];

export const WEEKDAY_OPTIONS = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

const LABEL_BY_VALUE = new Map(WEEKDAY_OPTIONS.map((item) => [item.value, item.label]));

export function normalizeWeeklyOffDays(value) {
  if (!Array.isArray(value)) return [...DEFAULT_WEEKLY_OFF_DAYS];
  const set = new Set();
  for (const item of value) {
    const day = Number(item);
    if (Number.isInteger(day) && day >= 0 && day <= 6) set.add(day);
  }
  return [...set].sort((left, right) => left - right);
}

export function weekdayFromDateKey(dateKey) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.getDay();
}

export function isWeeklyOffKey(dateKey, weeklyOffDays = DEFAULT_WEEKLY_OFF_DAYS) {
  const weekday = weekdayFromDateKey(dateKey);
  if (weekday == null) return false;
  const days = normalizeWeeklyOffDays(weeklyOffDays);
  if (days.length === 0) return false;
  return days.includes(weekday);
}

export function formatWeeklyOffDayLabels(weeklyOffDays) {
  const days = normalizeWeeklyOffDays(weeklyOffDays);
  if (days.length === 0) return "None";
  const ordered = WEEKDAY_OPTIONS.map((item) => item.value).filter((value) => days.includes(value));
  return ordered.map((value) => LABEL_BY_VALUE.get(value) || "").filter(Boolean).join(", ");
}