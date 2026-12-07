import { NextResponse } from "next/server";
import mongoose from "mongoose";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import {
  Salary,
  assertUniqueSalary,
  duplicateSalaryError,
  parseSalaryInput,
  serializeSalary,
  withEmployeeSnapshot,
} from "@/models/Salary";

function invalidId() {
  return NextResponse.json({ ok: false, error: "Salary record not found" }, { status: 404 });
}

export async function GET(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const salary = await Salary.findById(id);
    if (!salary) return invalidId();
    return NextResponse.json(serializeSalary(salary));
  } catch (error) {
    return errorResponse(error, "Could not load salary");
  }
}

export async function PATCH(request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    const input = parseSalaryInput(await request.json());
    await connectDB();
    const data = await withEmployeeSnapshot(input);
    await assertUniqueSalary({ ...data, ignoreId: id });
    const salary = await Salary.findByIdAndUpdate(id, data, {
      new: true,
      runValidators: true,
    });
    if (!salary) return invalidId();
    return NextResponse.json(serializeSalary(salary));
  } catch (error) {
    return errorResponse(duplicateSalaryError(error), "Could not update salary");
  }
}

export async function DELETE(_request, { params }) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) return invalidId();

    await connectDB();
    const salary = await Salary.findByIdAndDelete(id);
    if (!salary) return invalidId();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return errorResponse(error, "Could not delete salary");
  }
}
