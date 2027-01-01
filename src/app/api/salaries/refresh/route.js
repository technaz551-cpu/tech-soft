import { NextResponse } from "next/server";
import connectDB from "@/lib/db";
import { errorResponse, requireAdmin } from "@/lib/apiAuth";
import { Attendance, serializeAttendance } from "@/models/Attendance";
import { Employee } from "@/models/Employee";
import { Holiday } from "@/models/Holiday";
import { Salary, serializeSalary } from "@/models/Salary";
import { isEmployeeEligibleForPayrollMonth } from "@/features/employees/eligibility";
import { serializeEmployee } from "@/models/Employee";
import { FIRST_SALARY_NOTE, calculateSalary, netSalary, previousPeriod } from "@/features/salaries/calculate";
import { loadWeeklyOffDays } from "@/models/Organization";

const MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];

export async function POST(request) {
  const denied = await requireAdmin();
  if (denied) return denied;

  try {
    const body = await request.json();
    const month = String(body?.month || "").trim();
    const year = String(body?.year || "").trim();
    if (!MONTHS.includes(month) || !/^\d{4}$/.test(year)) {
      return NextResponse.json({ ok: false, error: "Month and year are required" }, { status: 400 });
    }
    const previous = previousPeriod(year, month);
    if (!previous) {
      return NextResponse.json({ ok: false, error: "Month and year are required" }, { status: 400 });
    }

    await connectDB();
    const weeklyOffDays = await loadWeeklyOffDays();
    const [employees, attendance, salaries, holidays] = await Promise.all([
      Employee.find().select(
        "fullName department designation joiningDate lastWorkingDate status currentSalary updatedSalary incrementDate",
      ),
      Attendance.find({ date: { $gte: `${previous.key}-01`, $lte: `${previous.key}-31` } }),
      Salary.find({ year, month }),
      Holiday.find().select("date type").lean(),
    ]);
    const records = attendance.map(serializeAttendance);
    const savedByEmployee = new Map(salaries.map((salary) => [String(salary.employee), salary]));
    let created = 0;
    let updated = 0;
    let skippedPaid = 0;
    let keptAdjusted = 0;
    const problems = [];

    for (const employee of employees) {
      const snapshot = serializeEmployee(employee);
      if (!isEmployeeEligibleForPayrollMonth(snapshot, year, month)) continue;

      const calculated = calculateSalary({
        employee: {
          id: snapshot.id,
          joiningDate: snapshot.joiningDate,
          currentSalary: snapshot.currentSalary,
          updatedSalary: snapshot.updatedSalary,
          incrementDate: snapshot.incrementDate || "",
        },
        year,
        month,
        records,
        holidays,
        weeklyOffDays,
      });

      async function writePending(existing) {
        if (existing?.status === "paid") {
          skippedPaid += 1;
          return;
        }
        const manual = existing?.adjusted === true;
        const extra = existing ? Number(existing.extra) || 0 : 0;
        const deduction = existing ? Number(existing.deduction) || 0 : 0;
        const amount = manual ? Number(existing.amount) || 0 : calculated.amount;
        const dutyPay = calculated.dutyPay || 0;
        const net = netSalary(amount, extra + dutyPay, deduction);
        if (net < 0) {
          problems.push(`${employee.fullName}: net salary cannot be negative`);
          return;
        }
        let note = existing?.note || "";
        if (!manual && (!existing || !note || note === FIRST_SALARY_NOTE)) note = calculated.note;
        const fields = {
          employeeName: employee.fullName,
          department: employee.department || "",
          designation: employee.designation || "",
          amount,
          autoAmount: calculated.amount,
          adjusted: manual,
          adjustmentNote: manual ? existing.adjustmentNote || "" : "",
          extra,
          deduction,
          net,
          present: calculated.present,
          absent: calculated.absent,
          unmarked: calculated.unmarked,
          unpaidHoliday: calculated.unpaidHoliday,
          beforeJoining: calculated.beforeJoining,
          leave: calculated.leave,
          halfDay: calculated.halfDay,
          dutyDays: calculated.dutyDays || 0,
          dutyPay,
          attendanceMonth: calculated.attendanceMonth,
          note,
        };
        if (existing) {
          await Salary.findByIdAndUpdate(existing._id, fields, { runValidators: true });
          if (manual) keptAdjusted += 1;
          else updated += 1;
          return;
        }
        try {
          await Salary.create({
            employee: employee._id,
            month,
            year,
            status: "pending",
            paymentDate: "",
            ...fields,
          });
          created += 1;
        } catch (error) {
          if (error?.code !== 11000) throw error;
          const again = await Salary.findOne({ employee: employee._id, year, month });
          if (!again) return;
          await writePending(again);
        }
      }

      await writePending(savedByEmployee.get(String(employee._id)) || null);
    }

    const fresh = await Salary.find({ year, month }).sort({ employeeName: 1 });
    return NextResponse.json({
      ok: problems.length === 0,
      created,
      updated,
      skippedPaid,
      keptAdjusted,
      error: problems[0] || "",
      records: fresh.map(serializeSalary),
    });
  } catch (error) {
    return errorResponse(error, "Could not refresh salaries");
  }
}
