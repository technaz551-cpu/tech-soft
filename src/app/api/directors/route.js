import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import {
  Director,
  parseDirectorInput,
  serializeDirector,
} from "@/models/Director";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();
    const directors = await Director.find().sort({ fullName: 1 }).lean();
    return NextResponse.json(directors.map(serializeDirector));
  } catch (error) {
    return errorResponse(error, "Could not load directors");
  }
}

export async function POST(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const data = parseDirectorInput(body);
    await connectDB();
    const director = await Director.create(data);
    return NextResponse.json(serializeDirector(director), { status: 201 });
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { ok: false, error: "A director with this email already exists" },
        { status: 409 },
      );
    }
    return errorResponse(error, "Could not create director");
  }
}