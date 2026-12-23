import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import { Director } from "@/models/Director";
import { Out, assertDirectorPercentageCap, parseOutInput, serializeOut } from "@/models/Out";

async function directorsMap(ids = []) {
  if (ids.length === 0) return new Map();
  const directors = await Director.find({ _id: { $in: ids } }).select("fullName percentage");
  return new Map(
    directors.map((director) => [
      String(director._id),
      { fullName: director.fullName, percentage: Number(director.percentage) || 0 },
    ]),
  );
}

async function allDirectorsMap() {
  const directors = await Director.find().select("fullName percentage");
  return new Map(
    directors.map((director) => [
      String(director._id),
      { fullName: director.fullName, percentage: Number(director.percentage) || 0 },
    ]),
  );
}

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();
    const records = await Out.find().sort({ date: -1, createdAt: -1 });
    const map = await allDirectorsMap();
    return NextResponse.json(records.map((record) => serializeOut(record, map)));
  } catch (error) {
    return errorResponse(error, "Could not load out records");
  }
}

export async function POST(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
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
    const record = await Out.create(data);
    const map = await directorsMap(data.directorIds);
    return NextResponse.json(serializeOut(record, map), { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not save out record");
  }
}