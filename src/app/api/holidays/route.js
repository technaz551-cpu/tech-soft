import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import { Holiday, duplicateHolidayError, parseHolidayInput, serializeHoliday } from "@/models/Holiday";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();
    const records = await Holiday.find().sort({ date: -1, name: 1 }).lean();
    return NextResponse.json(records.map(serializeHoliday));
  } catch (error) {
    return errorResponse(error, "Could not load holidays");
  }
}

export async function POST(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const data = parseHolidayInput(await request.json());
    await connectDB();
    const holiday = await Holiday.create(data);
    return NextResponse.json(serializeHoliday(holiday), { status: 201 });
  } catch (error) {
    return errorResponse(duplicateHolidayError(error), "Could not add holiday");
  }
}
