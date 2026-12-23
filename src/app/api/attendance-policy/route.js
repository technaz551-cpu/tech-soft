import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import { normalizeWeeklyOffDays } from "@/features/attendance/weeklyOff";
import { Organization } from "@/models/Organization";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();
    const record = await Organization.findOne({ key: "default" }).select("weeklyOffDays").lean();
    return NextResponse.json({ weeklyOffDays: normalizeWeeklyOffDays(record?.weeklyOffDays) });
  } catch (error) {
    return errorResponse(error, "Could not load attendance policy");
  }
}

export async function PUT(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const weeklyOffDays = normalizeWeeklyOffDays(body?.weeklyOffDays);
    await connectDB();
    await Organization.findOneAndUpdate(
      { key: "default" },
      { $set: { weeklyOffDays } },
      { upsert: true, setDefaultsOnInsert: true },
    );
    return NextResponse.json({ weeklyOffDays });
  } catch (error) {
    return errorResponse(error, "Could not save attendance policy");
  }
}