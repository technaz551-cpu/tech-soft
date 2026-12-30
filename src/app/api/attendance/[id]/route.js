import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import { Attendance, serializeAttendance } from "@/models/Attendance";
import { Holiday } from "@/models/Holiday";
import { isWeeklyOffKey } from "@/features/attendance/weeklyOff";
import { loadWeeklyOffDays } from "@/models/Organization";

function invalidId() {
  return NextResponse.json(
    { ok: false, error: "Attendance record not found" },
    { status: 404 },
  );
}

export async function GET(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const record = await Attendance.findById(id);
    if (!record) return invalidId();
    return NextResponse.json(serializeAttendance(record));
  } catch (error) {
    return errorResponse(error, "Could not load attendance");
  }
}

export async function PATCH(request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    const body = await request.json();
    const dutyApproval = String(body?.dutyApproval || "");
    if (dutyApproval !== "approved" && dutyApproval !== "rejected") {
      return NextResponse.json(
        { ok: false, error: "Approval must be approved or rejected" },
        { status: 400 },
      );
    }

    await connectDB();
    const record = await Attendance.findById(id);
    if (!record) return invalidId();
    const weeklyOffDays = await loadWeeklyOffDays();
    const weeklyOff = isWeeklyOffKey(record.date, weeklyOffDays);
    const holiday = await Holiday.findOne({ date: record.date }).select("_id").lean();
    const holidayHalfDuty = Boolean(holiday) && record.status === "half-day";
    const weeklyOffPresentDuty = weeklyOff && record.status === "present" && !holiday;
    const holidayPresentDuty = Boolean(holiday) && record.status === "present";
    if (!holidayHalfDuty && !holidayPresentDuty && !weeklyOffPresentDuty) {
      return NextResponse.json(
        { ok: false, error: "Only holiday or weekly off duty can be reviewed" },
        { status: 400 },
      );
    }

    record.dutyApproval = dutyApproval;
    await record.save();
    return NextResponse.json(serializeAttendance(record));
  } catch (error) {
    return errorResponse(error, "Could not update approval");
  }
}

export async function DELETE(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const record = await Attendance.findByIdAndDelete(id);
    if (!record) return invalidId();
    return NextResponse.json({ ok: true, record: serializeAttendance(record) });
  } catch (error) {
    return errorResponse(error, "Could not delete attendance");
  }
}
