import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import {
  Director,
  parseDirectorInput,
  serializeDirector,
} from "@/models/Director";

function invalidId() {
  return NextResponse.json(
    { ok: false, error: "Director not found" },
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
    const director = await Director.findById(id);
    if (!director) return invalidId();
    return NextResponse.json(serializeDirector(director));
  } catch (error) {
    return errorResponse(error, "Could not load director");
  }
}

export async function PATCH(request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    const data = parseDirectorInput(await request.json());
    await connectDB();
    const director = await Director.findByIdAndUpdate(
      id,
      { $set: data },
      { new: true, runValidators: true },
    );
    if (!director) return invalidId();
    return NextResponse.json(serializeDirector(director));
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { ok: false, error: "A director with this email already exists" },
        { status: 409 },
      );
    }
    return errorResponse(error, "Could not update director");
  }
}

export async function DELETE(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const director = await Director.findByIdAndDelete(id);
    if (!director) return invalidId();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete director");
  }
}