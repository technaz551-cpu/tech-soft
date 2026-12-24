import mongoose from "mongoose";
import { Employee } from "@/models/Employee";

const MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
const YEAR_KEY = /^\d{4}$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const salarySchema = new mongoose.Schema(
  {
    employee: { type: mongoose.Schema.Types.ObjectId, ref: "Employee", required: true },
    employeeName: { type: String, required: true, trim: true },
    department: { type: String, default: "", trim: true },
    designation: { type: String, default: "", trim: true },
    month: { type: String, required: true, enum: MONTHS },
    year: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    autoAmount: { type: Number, default: null, min: 0 },
    adjusted: { type: Boolean, default: false },
    adjustmentNote: { type: String, default: "", trim: true },
    extra: { type: Number, default: 0, min: 0 },
    deduction: { type: Number, default: 0, min: 0 },
    net: { type: Number, default: 0, min: 0 },
    present: { type: Number, default: 0, min: 0 },
    absent: { type: Number, default: 0, min: 0 },
    unmarked: { type: Number, default: 0, min: 0 },
    unpaidHoliday: { type: Number, default: 0, min: 0 },
    beforeJoining: { type: Number, default: 0, min: 0 },
    leave: { type: Number, default: 0, min: 0 },
    halfDay: { type: Number, default: 0, min: 0 },
    dutyDays: { type: Number, default: 0, min: 0 },
    dutyPay: { type: Number, default: 0, min: 0 },
    attendanceMonth: { type: String, default: "" },
    status: { type: String, enum: ["paid", "pending"], default: "pending" },
    paymentDate: { type: String, default: "" },
    note: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

salarySchema.index({ employee: 1, year: 1, month: 1 }, { unique: true });
salarySchema.index({ year: -1, month: -1, createdAt: -1 });

if (mongoose.models.Salary) {
  mongoose.deleteModel("Salary");
}

export const Salary = mongoose.model("Salary", salarySchema);

export function serializeSalary(doc) {
  const salary = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(salary._id),
    employeeId: salary.employee ? String(salary.employee) : "",
    employeeName: salary.employeeName || "",
    department: salary.department || "",
    designation: salary.designation || "",
    month: salary.month || "",
    year: salary.year || "",
    amount: Number(salary.amount) || 0,
    autoAmount: salary.autoAmount == null ? null : Number(salary.autoAmount) || 0,
    adjusted: salary.adjusted === true,
    adjustmentNote: salary.adjustmentNote || "",
    extra: Number(salary.extra) || 0,
    deduction: Number(salary.deduction) || 0,
    net: netSalary(salary.amount, (Number(salary.extra) || 0) + (Number(salary.dutyPay) || 0), salary.deduction),
    present: wholeCount(salary.present),
    absent: wholeCount(salary.absent),
    unmarked: wholeCount(salary.unmarked),
    unpaidHoliday: wholeCount(salary.unpaidHoliday),
    beforeJoining: wholeCount(salary.beforeJoining),
    leave: wholeCount(salary.leave),
    halfDay: wholeCount(salary.halfDay),
    dutyDays: dutyDaysValue(salary.dutyDays),
    dutyPay: Number(salary.dutyPay) || 0,
    attendanceMonth: salary.attendanceMonth || "",
    status: salary.status === "paid" ? "paid" : "pending",
    paymentDate: salary.paymentDate || "",
    note: salary.note || "",
    createdAt: salary.createdAt ? new Date(salary.createdAt).toISOString() : null,
    updatedAt: salary.updatedAt ? new Date(salary.updatedAt).toISOString() : null,
  };
}

export function parseSalaryInput(body) {
  const employeeId = String(body?.employeeId || "").trim();
  const month = String(body?.month || "").trim();
  const year = String(body?.year || "").trim();
  const status = String(body?.status || "").trim().toLowerCase() === "paid" ? "paid" : "pending";
  const paymentDate = String(body?.paymentDate || "").trim();
  const note = String(body?.note || "").trim();
  const attendanceMonth = String(body?.attendanceMonth || "").trim();
  const amount = typeof body?.amount === "number" ? body.amount : Number(body?.amount);
  const autoAmount = parseOptionalMoney(body?.autoAmount, "Auto amount");
  const adjusted = body?.adjusted === true;
  const adjustmentNote = String(body?.adjustmentNote || "").trim();
  const extra = parseOptionalMoney(body?.extra, "Extra");
  const deduction = parseOptionalMoney(body?.deduction, "Deduction");
  const present = parseCount(body?.present, "Present");
  const absent = parseCount(body?.absent, "Absent");
  const unmarked = parseCount(body?.unmarked, "Unmarked");
  const unpaidHoliday = parseCount(body?.unpaidHoliday, "Unpaid holiday");
  const beforeJoining = parseCount(body?.beforeJoining, "Before joining");
  const leave = parseCount(body?.leave, "Leave");
  const halfDay = parseCount(body?.halfDay, "Half day");
  const dutyDays = parseDutyDays(body?.dutyDays, "Duty days");
  const dutyPay = parseOptionalMoney(body?.dutyPay, "Duty pay");

  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    throw Object.assign(new Error("Employee is required"), { status: 400 });
  }
  if (!MONTHS.includes(month)) {
    throw Object.assign(new Error("Month is required"), { status: 400 });
  }
  if (!YEAR_KEY.test(year) || Number(year) < 1000 || Number(year) > 9999) {
    throw Object.assign(new Error("Year is required"), { status: 400 });
  }
  if (!Number.isFinite(amount) || amount < 0) {
    throw Object.assign(new Error("Salary amount cannot be negative"), { status: 400 });
  }
  if (paymentDate && !DATE_KEY.test(paymentDate)) {
    throw Object.assign(new Error("Payment date must be YYYY-MM-DD"), { status: 400 });
  }
  if (note.length > 500) {
    throw Object.assign(new Error("Note must be 500 characters or fewer"), { status: 400 });
  }
  if (adjustmentNote.length > 500) {
    throw Object.assign(new Error("Adjustment note must be 500 characters or fewer"), { status: 400 });
  }
  if (attendanceMonth && !/^\d{4}-\d{2}$/.test(attendanceMonth)) {
    throw Object.assign(new Error("Attendance month must be YYYY-MM"), { status: 400 });
  }

  const roundedAmount = Math.round(amount * 100) / 100;
  const net = netSalary(roundedAmount, extra + dutyPay, deduction);
  if (net < 0) {
    throw Object.assign(new Error("Net salary cannot be negative"), { status: 400 });
  }

  return {
    employee: employeeId,
    month,
    year,
    amount: roundedAmount,
    autoAmount,
    adjusted,
    adjustmentNote,
    extra,
    deduction,
    net,
    present,
    absent,
    unmarked,
    unpaidHoliday,
    beforeJoining,
    leave,
    halfDay,
    dutyDays,
    dutyPay,
    attendanceMonth,
    status,
    paymentDate,
    note,
  };
}

function netSalary(amount, extra, deduction) {
  const net = (Number(amount) || 0) + (Number(extra) || 0) - (Number(deduction) || 0);
  return Math.round(net * 100) / 100;
}

function wholeCount(value) {
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : 0;
}

function dutyDaysValue(value) {
  const count = Number(value);
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.round(count * 2) / 2;
}

function parseDutyDays(value, label) {
  if (value === "" || value == null) return 0;
  const count = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(count) || count < 0 || Math.round(count * 2) !== count * 2) {
    throw Object.assign(new Error(`${label} must be in half-day steps`), { status: 400 });
  }
  return count;
}

function parseOptionalMoney(value, label) {
  if (value === "" || value == null) return 0;
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw Object.assign(new Error(`${label} cannot be negative`), { status: 400 });
  }
  return Math.round(amount * 100) / 100;
}

function parseCount(value, label) {
  if (value === "" || value == null) return 0;
  const count = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(count) || count < 0) {
    throw Object.assign(new Error(`${label} must be a whole number`), { status: 400 });
  }
  return count;
}

export async function withEmployeeSnapshot(data) {
  const employee = await Employee.findById(data.employee).select("fullName department designation");
  if (!employee) {
    throw Object.assign(new Error("Employee is required"), { status: 400 });
  }
  return {
    ...data,
    employeeName: employee.fullName,
    department: employee.department || "",
    designation: employee.designation || "",
  };
}

export async function assertUniqueSalary({ employee, year, month, ignoreId }) {
  const query = { employee, year, month };
  if (ignoreId) query._id = { $ne: ignoreId };
  const existing = await Salary.findOne(query).select("_id");
  if (existing) {
    throw Object.assign(new Error("A salary for this employee and month already exists"), {
      status: 409,
    });
  }
}

export function duplicateSalaryError(error) {
  if (error?.code !== 11000) return error;
  return Object.assign(new Error("A salary for this employee and month already exists"), {
    status: 409,
  });
}
