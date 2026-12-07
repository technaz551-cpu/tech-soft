import mongoose from "mongoose";
import { HOLIDAY_TYPES } from "@/features/holidays/types";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = HOLIDAY_TYPES.map((item) => item.value);

const holidaySchema = new mongoose.Schema(
  {
    date: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, required: true, enum: TYPES },
  },
  { timestamps: true },
);

if (mongoose.models.Holiday) {
  mongoose.deleteModel("Holiday");
}

export const Holiday = mongoose.model("Holiday", holidaySchema);

export function serializeHoliday(doc) {
  const holiday = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(holiday._id),
    date: holiday.date || "",
    name: holiday.name || "",
    type: holiday.type || "",
  };
}

export function parseHolidayInput(body) {
  const date = String(body?.date || "").trim();
  const name = String(body?.name || "").trim();
  const type = String(body?.type || "").trim().toLowerCase();

  if (!DATE_KEY.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) {
    throw Object.assign(new Error("Date must be YYYY-MM-DD"), { status: 400 });
  }
  const [year, month, day] = date.split("-").map(Number);
  const parsed = new Date(year, month - 1, day);
  if (parsed.getFullYear() !== year || parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
    throw Object.assign(new Error("Date must be YYYY-MM-DD"), { status: 400 });
  }
  if (!name) {
    throw Object.assign(new Error("Holiday name is required"), { status: 400 });
  }
  if (name.length > 120) {
    throw Object.assign(new Error("Holiday name must be 120 characters or fewer"), { status: 400 });
  }
  if (!TYPES.includes(type)) {
    throw Object.assign(new Error("Type must be paid or unpaid"), { status: 400 });
  }

  return { date, name, type };
}

export function duplicateHolidayError(error) {
  if (error?.code === 11000) {
    return Object.assign(new Error("A holiday already exists on this date"), { status: 409 });
  }
  return error;
}
