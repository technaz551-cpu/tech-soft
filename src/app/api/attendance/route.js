import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import {
  Attendance,
  isDateKey,
  parseAttendanceEntry,
  serializeAttendance,
} from "@/models/Attendance";
import { isEmployeeEligibleForAttendance } from "@/features/employees/eligibility";
import { Employee, serializeEmployee } from "@/models/Employee";
import { Holiday } from "@/models/Holiday";
import { isWeeklyOffKey } from "@/features/attendance/weeklyOff";
import { loadWeeklyOffDays } from "@/models/Organization";

export async function GET(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const employeeId = searchParams.get("employeeId");
    const month = searchParams.get("month");

    if (!date && !employeeId && !month) {
      return NextResponse.json(
        { ok: false, error: "Provide a date, a month, or an employee" },
        { status: 400 },
      );
    }
    if (date && !isDateKey(date)) {
      return NextResponse.json(
        { ok: false, error: "Date must be YYYY-MM-DD" },
        { status: 400 },
      );
    }
    if (month && !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json(
        { ok: false, error: "Month must be YYYY-MM" },
        { status: 400 },
      );
    }
    if (employeeId && !mongoose.Types.ObjectId.isValid(employeeId)) {
      return NextResponse.json(
        { ok: false, error: "Employee not found" },
        { status: 404 },
      );
    }

    await connectDB();
    const filter = {};
    if (date) filter.date = date;
    else if (month) filter.date = { $gte: `${month}-01`, $lte: `${month}-31` };
    if (employeeId) filter.employee = employeeId;

    const records = await Attendance.find(filter).sort({ date: -1 }).lean();
    return NextResponse.json({
      date: date || null,
      employeeId: employeeId || null,
      records: records.map(serializeAttendance),
    });
  } catch (error) {
    return errorResponse(error, "Could not load attendance");
  }
}

export async function PUT(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const date = String(body?.date || "");
    const entries = Array.isArray(body?.entries) ? body.entries : [];

    if (!isDateKey(date)) {
      return NextResponse.json(
        { ok: false, error: "Date must be YYYY-MM-DD" },
        { status: 400 },
      );
    }
    if (entries.length === 0) {
      return NextResponse.json(
        { ok: false, error: "Select at least one attendance status" },
        { status: 400 },
      );
    }

    const parsedEntries = entries.map((entry) => parseAttendanceEntry(entry));

    await connectDB();
    const weeklyOffDays = await loadWeeklyOffDays();
    const weeklyOff = isWeeklyOffKey(date, weeklyOffDays);
    const holiday = await Holiday.findOne({ date }).select("_id").lean();
    const offDay = weeklyOff || Boolean(holiday);

    const operations = [];
    const presentIds = [];
    const holidayHalfDutyIds = [];
    for (const { employeeId, status, note } of parsedEntries) {
      const update = { $set: { employee: employeeId, date, status, note } };
      const keepsDutyApproval =
        (status === "present" && offDay) || (status === "half-day" && Boolean(holiday));
      if (!keepsDutyApproval) update.$unset = { dutyApproval: "" };
      if (status === "present" && offDay) presentIds.push(employeeId);
      if (status === "half-day" && holiday) holidayHalfDutyIds.push(employeeId);
      operations.push({
        updateOne: {
          filter: { employee: employeeId, date },
          update,
          upsert: true,
        },
      });
    }
    if (offDay && entries.some((entry) => String(entry?.status || "") === "absent")) {
      return NextResponse.json(
        { ok: false, error: "This day is a weekly off or holiday and cannot be marked absent" },
        { status: 400 },
      );
    }
    const ids = operations.map((item) => item.updateOne.filter.employee);
    const employeeDocs = await Employee.find({ _id: { $in: ids } });
    if (employeeDocs.length !== new Set(ids.map(String)).size) {
      return NextResponse.json(
        { ok: false, error: "One of the employees no longer exists" },
        { status: 400 },
      );
    }
    const ineligible = employeeDocs.find(
      (doc) => !isEmployeeEligibleForAttendance(serializeEmployee(doc), date),
    );
    if (ineligible) {
      return NextResponse.json(
        { ok: false, error: "Attendance cannot be saved for inactive or ineligible employees" },
        { status: 400 },
      );
    }

    await Attendance.bulkWrite(operations);
    if (offDay && presentIds.length > 0) {
      await Attendance.updateMany(
        {
          date,
          employee: { $in: presentIds },
          status: "present",
          $or: [{ dutyApproval: { $exists: false } }, { dutyApproval: null }],
        },
        { $set: { dutyApproval: "pending" } },
      );
    }
    if (holidayHalfDutyIds.length > 0) {
      await Attendance.updateMany(
        {
          date,
          employee: { $in: holidayHalfDutyIds },
          status: "half-day",
          $or: [{ dutyApproval: { $exists: false } }, { dutyApproval: null }],
        },
        { $set: { dutyApproval: "pending" } },
      );
    }
    const records = await Attendance.find({ date }).sort({ date: -1 }).lean();
    return NextResponse.json({
      date,
      records: records.map(serializeAttendance),
    });
  } catch (error) {
    return errorResponse(error, "Could not save attendance");
  }
}
