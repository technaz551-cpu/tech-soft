import { NextResponse } from "next/server";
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

export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    await connectDB();
    const records = await Salary.find().sort({ year: -1, month: -1, employeeName: 1 }).lean();
    return NextResponse.json(records.map(serializeSalary));
  } catch (error) {
    return errorResponse(error, "Could not load salaries");
  }
}

export async function POST(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const input = parseSalaryInput(await request.json());
    await connectDB();
    const data = await withEmployeeSnapshot(input);
    await assertUniqueSalary(data);
    const salary = await Salary.create(data);
    return NextResponse.json(serializeSalary(salary), { status: 201 });
  } catch (error) {
    return errorResponse(duplicateSalaryError(error), "Could not add salary");
  }
}
