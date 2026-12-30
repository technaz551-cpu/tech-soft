import { displayAttendance, DUTY_APPROVAL } from "@/features/attendance/display";

const INK = [46, 16, 101];
const PURPLE = [139, 92, 246];
const LAVENDER = [245, 243, 255];
const LINE = [221, 214, 254];
const MUTED = [124, 111, 166];
const WHITE = [255, 255, 255];
const SUCCESS = [22, 101, 52];
const ABSENT = [185, 28, 28];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const STATUS_LABELS = {
  present: "Present",
  absent: "Absent",
  leave: "Leave",
  "half-day": "Half Day",
};

export function buildEmployeeAttendanceDays(employee, records, holidays, monthKey, today, weeklyOffDays) {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  if (!year || month < 1 || month > 12) return [];

  const last = new Date(year, month, 0).getDate();
  const periodStart = `${monthKey}-01`;
  const periodEnd = `${monthKey}-${String(last).padStart(2, "0")}`;
  const joining = String(employee?.joiningDate || "");
  if (joining && joining > periodEnd) return [];

  const countedFrom =
    joining && joining >= periodStart && joining <= periodEnd ? joining : periodStart;

  const byDate = new Map();
  for (const record of records) {
    if (record.employeeId !== employee.id) continue;
    if (!record.date || record.date < countedFrom || record.date > periodEnd) continue;
    byDate.set(record.date, record);
  }

  const days = [];
  const startDay = Number(countedFrom.slice(8, 10));
  for (let day = startDay; day <= last; day += 1) {
    const date = `${monthKey}-${String(day).padStart(2, "0")}`;
    if (today && date > today) continue;

    const record = byDate.get(date);
    const status = record?.status || "";
    const label = dayStatusLabel(status, date, holidays, weeklyOffDays);
    const weekday = WEEKDAYS[new Date(year, month - 1, day).getDay()];
    const noteParts = [];
    if (record?.note?.trim()) noteParts.push(record.note.trim());
    if (record?.dutyApproval && displayAttendance(status, date, holidays, weeklyOffDays)?.duty) {
      const duty = DUTY_APPROVAL[record.dutyApproval]?.label || record.dutyApproval;
      noteParts.push(`Duty: ${duty}`);
    }

    days.push({
      date,
      weekday,
      status: label,
      note: noteParts.join(" · ") || "—",
    });
  }
  return days;
}

function dayStatusLabel(status, date, holidays, weeklyOffDays) {
  const display = displayAttendance(status, date, holidays, weeklyOffDays);
  if (display?.label) return display.label;
  if (STATUS_LABELS[status]) return STATUS_LABELS[status];
  return "Unmarked";
}

export async function downloadEmployeeAttendanceReportPdf(input) {
  const doc = await buildEmployeeAttendanceReportPdf(input);
  doc.save(attendanceReportFileName(input));
}

export async function buildEmployeeAttendanceReportPdf({
  organization,
  employee,
  periodLabel,
  monthKey,
  counts,
  attendanceRate,
  days,
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const width = pageWidth - margin * 2;
  let y = 0;

  function ensureSpace(needed) {
    if (y + needed <= pageHeight - 14) return;
    doc.addPage();
    y = 14;
  }

  doc.setFillColor(...PURPLE);
  doc.rect(0, 0, pageWidth, 3.2, "F");

  y = 10;
  const logoBox = 16;
  const logo = await fittedLogo(organization?.logo, logoBox);
  const textX = logo ? margin + logoBox + 4 : margin;
  if (logo) {
    const logoY = y + Math.max(0, (logoBox - logo.height) / 2);
    try {
      doc.addImage(logo.data, logo.format, margin, logoY, logo.width, logo.height);
    } catch {
      // Skip logo if it cannot be drawn.
    }
  }

  const company = organization?.name?.trim() || "Technaz";
  doc.setTextColor(...INK);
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

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...PURPLE);
  doc.text("ATTENDANCE REPORT", pageWidth - margin, y + 5.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text(periodLabel || "—", pageWidth - margin, y + 10.5, { align: "right" });
  doc.setTextColor(...MUTED);
  doc.text(formatGenerated(), pageWidth - margin, y + 15, { align: "right" });

  y = Math.max(infoY + 4, y + logoBox + 4);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  y = sectionTitle(doc, "Employee", margin, y);
  const details = [
    ["Name", employee?.fullName || "—", "Department", employee?.department || "—"],
    ["Designation", employee?.designation || "—", "Email", employee?.email || "—"],
    [
      "Joining date",
      formatDateKey(employee?.joiningDate, organization?.dateFormat),
      "Attendance rate",
      attendanceRate === null || attendanceRate === undefined ? "—" : `${attendanceRate}%`,
    ],
  ];
  y = detailGrid(doc, details, margin, y, width) + 4;

  y = sectionTitle(doc, "Month summary", margin, y);
  y = drawSummaryRow(doc, counts, margin, y, width);
  y += 5;

  y = sectionTitle(doc, "Daily attendance", margin, y);
  y = drawDayTable(doc, days || [], margin, y, width, pageHeight, ensureSpace);

  return doc;
}

function formatGenerated() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `Generated ${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
}

function sectionTitle(doc, title, x, y) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...PURPLE);
  doc.text(title, x, y);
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

function labelValue(doc, label, value, x, yPos, maxWidth) {
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(label, x, yPos);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  const text = doc.splitTextToSize(String(value || "—"), maxWidth - 28)[0];
  doc.text(text, x + maxWidth, yPos, { align: "right" });
}

function drawSummaryRow(doc, counts, x, y, width) {
  const items = [
    { label: "Present", value: counts?.present ?? 0, color: SUCCESS },
    { label: "Absent", value: counts?.absent ?? 0, color: ABSENT },
    { label: "Leave", value: counts?.leave ?? 0, color: MUTED },
    { label: "Half day", value: counts?.["half-day"] ?? 0, color: MUTED },
    { label: "Unmarked", value: counts?.unmarked ?? 0, color: MUTED },
    { label: "Weekly off", value: counts?.["weekly-off"] ?? 0, color: MUTED },
    { label: "Paid holidays", value: counts?.["paid-holiday"] ?? 0, color: SUCCESS },
    { label: "Holiday duty", value: counts?.["holiday-duty"] ?? 0, color: PURPLE },
  ];
  const gap = 2;
  const cellWidth = (width - gap * (items.length - 1)) / items.length;
  let cellX = x;
  items.forEach((item) => {
    doc.setFillColor(...LAVENDER);
    doc.roundedRect(cellX, y, cellWidth, 14, 1.5, 1.5, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(...MUTED);
    doc.text(item.label, cellX + cellWidth / 2, y + 4.5, { align: "center" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...item.color);
    doc.text(String(item.value), cellX + cellWidth / 2, y + 10.5, { align: "center" });
    cellX += cellWidth + gap;
  });
  return y + 16;
}

function drawDayTable(doc, days, margin, startY, width, pageHeight, ensureSpace) {
  const cols = [22, 14, 52, width - 22 - 14 - 52];
  const headers = ["Date", "Day", "Status", "Note"];
  const rowHeight = 5.8;
  const headHeight = 6;
  let y = startY;

  function drawHeader(atY) {
    doc.setFillColor(...PURPLE);
    doc.rect(margin, atY, width, headHeight, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...WHITE);
    let colX = margin;
    headers.forEach((text, index) => {
      doc.text(text, colX + 2, atY + 4.2);
      colX += cols[index];
    });
  }

  drawHeader(y);
  y += headHeight;

  days.forEach((day, index) => {
    ensureSpace(rowHeight + 2);
    if (y + rowHeight > pageHeight - 14) {
      doc.addPage();
      y = 14;
      drawHeader(y);
      y += headHeight;
    }
    doc.setFillColor(...(index % 2 === 0 ? WHITE : LAVENDER));
    doc.rect(margin, y, width, rowHeight, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...INK);
    const cells = [
      formatDateKey(day.date),
      day.weekday,
      clip(doc, day.status, cols[2] - 4),
      clip(doc, day.note, cols[3] - 4),
    ];
    let colX = margin;
    cells.forEach((text, cellIndex) => {
      doc.text(text, colX + 2, y + 4.1);
      colX += cols[cellIndex];
    });
    y += rowHeight;
  });

  if (days.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("No days in range for this month.", margin + 2, y + 4);
    y += 8;
  }

  doc.setDrawColor(...LINE);
  return y + 2;
}

function clip(doc, text, maxWidth) {
  return doc.splitTextToSize(String(text || "—"), Math.max(8, maxWidth))[0];
}

function formatDateKey(value, format) {
  const key = String(value || "");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return key || "—";
  const [, year, month, day] = match;
  if (format === "YYYY-MM-DD") return `${year}-${month}-${day}`;
  if (format === "DD-MM-YYYY") return `${day}-${month}-${year}`;
  if (format === "MM/DD/YYYY") return `${month}/${day}/${year}`;
  return `${day}/${month}/${year}`;
}

export function attendanceReportFileName({ employee, monthKey }) {
  const name = String(employee?.fullName || "employee")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  const safeMonth = String(monthKey || "month").replace(/\s+/g, "-");
  return `Attendance-${name || "employee"}-${safeMonth}.pdf`;
}

export function attendancePeriodLabel(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ""));
  if (!match) return monthKey || "—";
  const monthIndex = Number(match[2]) - 1;
  return `${MONTHS[monthIndex] || match[2]} ${match[1]}`;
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