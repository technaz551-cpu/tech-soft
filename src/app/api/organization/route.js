import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import {
  Organization,
  emptyOrganization,
  parseOrganizationInput,
  serializeOrganization,
} from "@/models/Organization";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();
    const record = await Organization.findOne({ key: "default" }).lean();
    return NextResponse.json(record ? serializeOrganization(record) : emptyOrganization());
  } catch (error) {
    return errorResponse(error, "Could not load organization settings");
  }
}

export async function PUT(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const data = parseOrganizationInput(await request.json());
    await connectDB();
    const record = await Organization.findOneAndUpdate(
      { key: "default" },
      { ...data, key: "default" },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
    return NextResponse.json(serializeOrganization(record));
  } catch (error) {
    return errorResponse(error, "Could not save organization settings");
  }
}
