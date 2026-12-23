import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import { Director } from "@/models/Director";
import { Out, assertDirectorPercentageCap, parseOutInput, serializeOut } from "@/models/Out";

function invalidId() {
  return NextResponse.json({ ok: false, error: "Out record not found" }, { status: 404 });
}

async function directorsMap(ids = []) {
  const directors = await Director.find({ _id: { $in: ids } }).select("fullName percentage");
  return new Map(
    directors.map((director) => [
      String(director._id),
      { fullName: director.fullName, percentage: Number(director.percentage) || 0 },
    ]),
  );
}

export async function GET(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const record = await Out.findById(id);
    if (!record) return invalidId();
    const map = await directorsMap(record.directorIds);
    return NextResponse.json(serializeOut(record, map));
  } catch (error) {
    return errorResponse(error, "Could not load out record");
  }
}

export async function PATCH(request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    const data = parseOutInput(await request.json());
    await connectDB();
    const selectedDirectors = await Director.find({ _id: { $in: data.directorIds } }).select(
      "fullName percentage",
    );
    if (selectedDirectors.length !== data.directorIds.length) {
      return NextResponse.json(
        { ok: false, error: "One or more selected directors were not found" },
        { status: 400 },
      );
    }
    assertDirectorPercentageCap(selectedDirectors);
    const record = await Out.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true });
    if (!record) return invalidId();
    const map = await directorsMap(data.directorIds);
    return NextResponse.json(serializeOut(record, map));
  } catch (error) {
    return errorResponse(error, "Could not update out record");
  }
}

export async function DELETE(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const record = await Out.findByIdAndDelete(id);
    if (!record) return invalidId();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete out record");
  }
}