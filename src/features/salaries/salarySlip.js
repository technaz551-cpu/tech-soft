import { displayAttendance } from "@/features/attendance/display";
import { monthName } from "@/features/salaries/calculate";

/** TECHNAZ letter template — white sheet, #DDEFCE headings, dark text, #66B124 accents */
const TEXT = [31, 41, 31];
const ACCENT = [102, 177, 36];
const LIGHT_GREEN = [221, 239, 206];
const LINE = [194, 214, 175];
const MUTED = [92, 108, 82];
const WHITE = [255, 255, 255];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export async function downloadSalarySlip(input) {
  const doc = await buildSalarySlipPdf(input);
  doc.save(slipFileName(input));
}

export async function buildSalarySlipPdf({ row, breakdown, period, organization }) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const currency = organization?.currency || "PKR";
  const money = (amount) => formatMoney(amount, currency);
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const width = pageWidth - margin * 2;
  let y = 0;

  y = 10;
  const logoBox = 16;
  const logo = await fittedLogo(organization?.logo, logoBox);
  const textX = logo ? margin + logoBox + 4 : margin;
  if (logo) {
    const logoY = y + Math.max(0, (logoBox - logo.height) / 2);
    try {
      doc.addImage(logo.data, logo.format, margin, logoY, logo.width, logo.height);
    } catch {
      // A logo that cannot be drawn leaves the rest of the slip unchanged.
    }
  }

  const company = organization?.name?.trim() || "Technaz";
  doc.setTextColor(...TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  const nameLines = doc.splitTextToSize(company, 108);
  doc.text(nameLines, textX, y + 5.5);
  let infoY = y + 5.5 + nameLines.length * 5.2;

  if (organization?.tagline) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    const tagline = doc.splitTextToSize(organization.tagline, 108);
    doc.text(tagline, textX, infoY);
    infoY += tagline.length * 4;
  }

  const contact = [organization?.address, organization?.phone, organization?.email, organization?.website]
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .join("   ·   ");
  if (contact) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    const lines = doc.splitTextToSize(contact, 108);
    doc.text(lines, textX, infoY);
    infoY += lines.length * 3.6;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...ACCENT);
  doc.text("SALARY SLIP", pageWidth - margin, y + 5.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...TEXT);
  doc.text(period || "—", pageWidth - margin, y + 10.5, { align: "right" });
  doc.setTextColor(...MUTED);
  doc.text(`Attendance  ${attendanceLabel(row.attendanceMonth)}`, pageWidth - margin, y + 15, { align: "right" });

  y = Math.max(infoY + 4, y + logoBox + 4);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  y = sectionTitle(doc, "Employee details", margin, y, width);
  const employee = row.employee || {};
  const status = statusLabel(row.status);
  const details = [
    ["Employee", employee.fullName || "—", "Designation", employee.designation || "—"],
    ["Department", employee.department || "—", "Joining date", formatDate(employee.joiningDate, organization?.dateFormat)],
    ["Email", employee.email || "—", "Phone", employee.phone || "—"],
    ["Payment status", status, "Payment date", formatDate(row.paymentDate, organization?.dateFormat)],
  ];
  y = detailGrid(doc, details, margin, y, width);
  y += 4;

  y = sectionTitle(doc, "Attendance", margin, y, width);
  y = attendanceRow(doc, row, margin, y, width);
  y += 5;

  const figures = slipFigures(row, breakdown);
  y = moneyTables(doc, figures, money, margin, y, width);
  y += 4;

  doc.setFillColor(...LIGHT_GREEN);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, width, 12, 1.5, 1.5, "FD");
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.6);
  doc.line(margin, y + 1.2, margin + 14, y + 1.2);
  doc.setTextColor(...TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Net salary", margin + 4, y + 7.4);
  doc.setFontSize(13);
  doc.setTextColor(...ACCENT);
  doc.text(money(figures.net), pageWidth - margin - 4, y + 7.6, { align: "right" });
  y += 18;

  if (row.noSalary || row.adjusted || row.note) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    const notes = [
      row.noSalary ? "First salary next month." : "",
      row.adjusted ? "The salary amount was adjusted." : "",
      row.note ? `Note: ${row.note}` : "",
    ].filter(Boolean);
    const noteLines = doc.splitTextToSize(notes.join("  "), width);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 4 + 4;
  }

  y = Math.max(y + 8, 248);
  drawSignature(doc, "Employee signature", margin, y, 70);
  drawSignature(doc, "Authorized signature", pageWidth - margin - 70, y, 70);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Computer-generated salary slip.", pageWidth / 2, 288, { align: "center" });

  return doc;
}

function slipFigures(row, breakdown) {
  const base = Number(breakdown?.base) || 0;
  const duty = Number(row.dutyPay) || 0;
  const extra = Number(row.extra) || 0;
  const manual = Number(row.deduction) || 0;
  const amount = Number(row.amount) || 0;
  const cuts = [
    line("Absent", breakdown?.absentDays, breakdown?.absentCut),
    line("Unmarked working days", breakdown?.unmarkedDays, breakdown?.unmarkedCut),
    line("Unpaid holidays", breakdown?.unpaidHolidayDays, breakdown?.unpaidCut),
    line("Before joining", breakdown?.beforeJoiningDays, breakdown?.beforeJoiningCut),
    line("Half day", breakdown?.halfDays, breakdown?.halfCut, true),
  ];
  const attendanceSum = round2(cuts.reduce((sum, item) => sum + item.amount, 0));
  const gap = round2(base - attendanceSum - amount);
  const earnings = [
    { label: "Monthly salary", amount: base },
    { label: dutyLabel(row.dutyDays), amount: duty },
    { label: "Extra", amount: extra },
  ];
  const deductions = cuts.map((item) => ({ label: item.label, amount: item.amount }));
  deductions.push({ label: "Deduction", amount: manual });
  if (row.noSalary && gap > 0) {
    deductions.push({ label: "Not payable this month", amount: gap });
  } else if (gap >= 0.01) {
    deductions.push({ label: "Adjustment", amount: gap });
  } else if (gap <= -0.01) {
    earnings.push({ label: "Adjustment", amount: round2(-gap) });
  }
  const earningTotal = round2(earnings.reduce((sum, item) => sum + item.amount, 0));
  const deductionTotal = round2(deductions.reduce((sum, item) => sum + item.amount, 0));
  return {
    earnings,
    deductions,
    earningTotal,
    deductionTotal,
    net: round2(earningTotal - deductionTotal),
  };
}

function line(label, days, amount, half) {
  const count = Number(days) || 0;
  const noun = half ? (count === 1 ? "half day" : "half days") : count === 1 ? "day" : "days";
  return { label: `${label} (${count} ${noun})`, amount: round2(amount) };
}

function dutyLabel(days) {
  const count = Number(days) || 0;
  return `Duty pay (${count} ${count === 1 ? "day" : "days"})`;
}

function sectionTitle(doc, title, x, y, width) {
  const bandTop = y - 4;
  const bandHeight = 7;
  doc.setFillColor(...LIGHT_GREEN);
  doc.rect(x, bandTop, width, bandHeight, "F");
  doc.setFillColor(...ACCENT);
  doc.rect(x, bandTop, 1.2, bandHeight, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...TEXT);
  doc.text(title, x + 4, y);
  return y + 5;
}

function detailGrid(doc, rows, x, y, width) {
  const rowHeight = 8;
  const height = rows.length * rowHeight;
  doc.setDrawColor(...LINE);
  doc.setFillColor(...WHITE);
  doc.roundedRect(x, y, width, height, 1.4, 1.4, "FD");
  rows.forEach((cells, index) => {
    const top = y + index * rowHeight;
    if (index > 0) {
      doc.setDrawColor(...LINE);
      doc.line(x, top, x + width, top);
    }
    labelValue(doc, cells[0], cells[1], x + 3, top + 5.2, width / 2 - 8);
    labelValue(doc, cells[2], cells[3], x + width / 2 + 2, top + 5.2, width / 2 - 8);
  });
  return y + height;
}

function labelValue(doc, label, value, x, y, maxWidth) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(label, x, y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...TEXT);
  const text = doc.splitTextToSize(String(value || "—"), maxWidth - 28)[0];
  doc.text(text, x + maxWidth, y, { align: "right" });
}

export function weeklyOffDays({
  attendanceMonth,
  joiningDate,
  records,
  holidays,
  employeeId,
  weeklyOffDays: configuredWeeklyOffDays,
}) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(attendanceMonth || ""));
  if (!match) return 0;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const last = new Date(year, month, 0).getDate();
  const periodStart = `${attendanceMonth}-01`;
  const periodEnd = `${attendanceMonth}-${String(last).padStart(2, "0")}`;
  const joining = String(joiningDate || "");
  if (joining && joining > periodEnd) return 0;
  const countedFrom = joining && joining > periodStart && joining <= periodEnd ? joining : periodStart;

  const byDate = new Map();
  for (const record of records || []) {
    if (employeeId && record.employeeId && record.employeeId !== employeeId) continue;
    if (!record.date || record.date < countedFrom || record.date > periodEnd) continue;
    byDate.set(record.date, record.status || "");
  }

  let count = 0;
  const startDay = Number(countedFrom.slice(8, 10));
  for (let day = startDay; day <= last; day += 1) {
    const date = `${attendanceMonth}-${String(day).padStart(2, "0")}`;
    const shown = displayAttendance(byDate.get(date) || "", date, holidays, configuredWeeklyOffDays);
    if (shown?.label === "Weekly Off") count += 1;
  }
  return count;
}

function attendanceRow(doc, row, x, y, width) {
  const items = [
    ["Present", row.present],
    ["Absent", row.absent],
    ["Leave", row.leave],
    ["Half day", row.halfDay],
    ["Unmarked", row.unmarked],
    ["Unpaid", row.unpaidHoliday],
    ["Weekly off", row.weeklyOff],
  ];
  const gap = 2;
  const cell = (width - gap * (items.length - 1)) / items.length;
  items.forEach((item, index) => {
    const left = x + index * (cell + gap);
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...LINE);
    doc.roundedRect(left, y, cell, 14, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(item[0], left + cell / 2, y + 5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...TEXT);
    doc.text(item[1] == null ? "—" : String(item[1]), left + cell / 2, y + 10.5, { align: "center" });
  });
  return y + 14;
}

function moneyTables(doc, figures, money, x, y, width) {
  const gap = 4;
  const column = (width - gap) / 2;
  const rows = Math.max(figures.earnings.length, figures.deductions.length);
  const height = 8 + rows * 7 + 8;
  drawMoneyColumn(doc, "Earnings", figures.earnings, figures.earningTotal, money, x, y, column, rows);
  drawMoneyColumn(doc, "Deductions", figures.deductions, figures.deductionTotal, money, x + column + gap, y, column, rows);
  return y + height;
}

function drawMoneyColumn(doc, title, items, total, money, x, y, width, rows) {
  doc.setFillColor(...LIGHT_GREEN);
  doc.rect(x, y, width, 8, "F");
  doc.setFillColor(...ACCENT);
  doc.rect(x, y, 1, 8, "F");
  doc.setTextColor(...TEXT);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text(title, x + 3.5, y + 5.3);
  doc.text("Amount", x + width - 3, y + 5.3, { align: "right" });
  for (let index = 0; index < rows; index += 1) {
    const top = y + 8 + index * 7;
    doc.setFillColor(...(index % 2 === 0 ? WHITE : LIGHT_GREEN));
    doc.rect(x, top, width, 7, "F");
    const item = items[index];
    if (!item) continue;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...TEXT);
    const label = doc.splitTextToSize(item.label, width - 32)[0];
    doc.text(label, x + 3, top + 4.6);
    doc.text(money(item.amount), x + width - 3, top + 4.6, { align: "right" });
  }
  const totalTop = y + 8 + rows * 7;
  doc.setFillColor(...LIGHT_GREEN);
  doc.rect(x, totalTop, width, 8, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT);
  doc.text(`Total ${title.toLowerCase()}`, x + 3, totalTop + 5.2);
  doc.text(money(total), x + width - 3, totalTop + 5.2, { align: "right" });
  doc.setDrawColor(...LINE);
  doc.rect(x, y, width, 8 + rows * 7 + 8);
}

function drawSignature(doc, label, x, y, width) {
  doc.setDrawColor(...ACCENT);
  doc.setLineWidth(0.35);
  doc.line(x, y, x + width, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(label, x, y + 5);
}

function attendanceLabel(value) {
  const key = String(value || "");
  if (!/^\d{4}-\d{2}$/.test(key)) return "—";
  return `${monthName(key.slice(5, 7))} ${key.slice(0, 4)}`;
}

function statusLabel(status) {
  if (status === "paid") return "Paid";
  if (status === "none") return "No salary";
  return "Pending";
}

function formatDate(value, format) {
  const key = String(value || "");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return key || "—";
  const [, year, month, day] = match;
  if (format === "MM/DD/YYYY") return `${month}/${day}/${year}`;
  if (format === "YYYY-MM-DD") return `${year}-${month}-${day}`;
  if (format === "DD-MM-YYYY") return `${day}-${month}-${year}`;
  if (format === "DD MMM YYYY") return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
  return `${day}/${month}/${year}`;
}

function formatMoney(amount, currency) {
  const value = round2(amount);
  try {
    return new Intl.NumberFormat("en-PK", {
      style: "currency",
      currency: currency || "PKR",
      minimumFractionDigits: 2,
    }).format(value);
  } catch {
    return new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR", minimumFractionDigits: 2 }).format(value);
  }
}

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function slipFileName({ row, period }) {
  const name = String(row?.employee?.fullName || "employee")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  const month = String(period || "salary").replace(/\s+/g, "-");
  return `Salary-Slip-${name || "employee"}-${month}.pdf`;
}

async function fittedLogo(src, box) {
  if (!src || typeof document === "undefined") return null;
  try {
    const image = await loadImage(src);
    const widthPx = image.naturalWidth || image.width;
    const heightPx = image.naturalHeight || image.height;
    if (!widthPx || !heightPx) return null;
    const canvas = document.createElement("canvas");
    const limit = 512;
    const ratio = Math.min(limit / widthPx, limit / heightPx, 1);
    canvas.width = Math.max(1, Math.round(widthPx * ratio));
    canvas.height = Math.max(1, Math.round(heightPx * ratio));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const fit = Math.min(box / canvas.width, box / canvas.height);
    return {
      data: canvas.toDataURL("image/png"),
      format: "PNG",
      width: Math.max(1, canvas.width * fit),
      height: Math.max(1, canvas.height * fit),
    };
  } catch {
    return null;
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read the company logo"));
    image.src = src;
  });
}
