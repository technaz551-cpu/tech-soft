import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import {
  LetterTemplate,
  parseLetterTemplateInput,
  serializeLetterTemplates,
} from "@/models/LetterTemplate";

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();
    const records = await LetterTemplate.find().lean();
    return NextResponse.json({ templates: serializeLetterTemplates(records) });
  } catch (error) {
    return errorResponse(error, "Could not load letter templates");
  }
}

export async function PUT(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const data = parseLetterTemplateInput(await request.json());
    await connectDB();
    await LetterTemplate.findOneAndUpdate(
      { type: data.type },
      { type: data.type, body: data.body },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
    const records = await LetterTemplate.find().lean();
    return NextResponse.json({ templates: serializeLetterTemplates(records) });
  } catch (error) {
    return errorResponse(error, "Could not save the letter template");
  }
}
