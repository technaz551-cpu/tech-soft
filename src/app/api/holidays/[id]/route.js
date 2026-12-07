import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import { Holiday, duplicateHolidayError, parseHolidayInput, serializeHoliday } from "@/models/Holiday";

function invalidId() {
  return NextResponse.json({ ok: false, error: "Holiday not found" }, { status: 404 });
}

export async function PATCH(request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    const data = parseHolidayInput(await request.json());
    await connectDB();
    const holiday = await Holiday.findByIdAndUpdate(id, data, {
      new: true,
      runValidators: true,
    });
    if (!holiday) return invalidId();
    return NextResponse.json(serializeHoliday(holiday));
  } catch (error) {
    return errorResponse(duplicateHolidayError(error), "Could not update holiday");
  }
}

export async function DELETE(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const holiday = await Holiday.findByIdAndDelete(id);
    if (!holiday) return invalidId();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete holiday");
  }
}
