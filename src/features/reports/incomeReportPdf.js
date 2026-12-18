const INK = [46, 16, 101];
const PURPLE = [139, 92, 246];
const LAVENDER = [245, 243, 255];
const LINE = [221, 214, 254];
const MUTED = [124, 111, 166];
const WHITE = [255, 255, 255];
const SUCCESS = [22, 101, 52];
const AMBER = [180, 83, 9];

export async function downloadIncomeReportPdf(input) {
  const doc = await buildIncomeReportPdf(input);
  doc.save(incomeReportFileName(input));
}

export async function buildIncomeReportPdf({
  organization,
  periodLabel,
  year,
  filtersNote,
  monthTotals,
  yearSummary,
  yearTotals,
  categories,
  records,
  categoryLabel,
}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const currency = organization?.currency || "PKR";
  const money = (amount) => formatMoney(amount, currency);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const width = pageWidth - margin * 2;
  let y = 0;

  const labelCategory = (value) => (categoryLabel ? categoryLabel(value) : value || "—");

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
  doc.text("INCOME REPORT", pageWidth - margin, y + 5.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text(periodLabel || "—", pageWidth - margin, y + 10.5, { align: "right" });
  doc.setTextColor(...MUTED);
  doc.text(`Year ${year || "—"}`, pageWidth - margin, y + 15, { align: "right" });

  y = Math.max(infoY + 4, y + logoBox + 4);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  if (filtersNote) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text(filtersNote, margin, y);
    y += 5;
  }

  y = sectionTitle(doc, "Selected month", margin, y);
  y = summaryPair(doc, money(monthTotals?.received || 0), money(monthTotals?.pending || 0), margin, y, width);
  y += 5;

  y = sectionTitle(doc, `Monthly summary — ${year}`, margin, y);
  y = drawYearTable(doc, yearSummary || [], yearTotals || {}, money, margin, y, width);
  y += 5;

  if (categories?.length) {
    ensureSpace(24);
    y = sectionTitle(doc, `Category breakdown — ${periodLabel}`, margin, y);
    y = drawCategoryTable(doc, categories, labelCategory, money, margin, y, width);
    y += 5;
  }

  if (records?.length) {
    ensureSpace(24);
    y = sectionTitle(doc, `Income records — ${periodLabel}`, margin, y);
    y = drawRecordsTable(doc, records, labelCategory, money, margin, y, width, pageHeight, ensureSpace);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Computer-generated income report.", pageWidth / 2, pageHeight - 8, { align: "center" });

  return doc;
}

function sectionTitle(doc, title, x, y) {
  doc.setFillColor(...PURPLE);
  doc.rect(x, y - 3.1, 1.4, 4.2, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...INK);
  doc.text(title, x + 3.4, y);
  return y + 5;
}

function summaryPair(doc, received, pending, x, y, width) {
  const gap = 4;
  const column = (width - gap) / 2;
  drawSummaryTile(doc, "Total received", received, SUCCESS, x, y, column);
  drawSummaryTile(doc, "Total pending", pending, AMBER, x + column + gap, y, column);
  return y + 18;
}

function drawSummaryTile(doc, label, value, tone, x, y, width) {
  doc.setFillColor(...LAVENDER);
  doc.setDrawColor(...LINE);
  doc.roundedRect(x, y, width, 16, 1.4, 1.4, "FD");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(label, x + 3, y + 5);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(...tone);
  doc.text(value, x + 3, y + 12);
}

function drawYearTable(doc, rows, totals, money, x, y, width) {
  const cols = [width * 0.28, width * 0.18, width * 0.27, width * 0.27];
  const headHeight = 7;
  const rowHeight = 7;
  const bodyHeight = rows.length * rowHeight;
  const totalHeight = rowHeight + 1;
  const height = headHeight + bodyHeight + totalHeight;

  doc.setFillColor(...PURPLE);
  doc.rect(x, y, width, headHeight, "F");
  doc.setTextColor(...WHITE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  let left = x;
  ["Month", "Records", "Received", "Pending"].forEach((title, index) => {
    const align = index === 0 ? "left" : "right";
    const pad = index === 0 ? 3 : -3;
    doc.text(title, left + pad + (align === "right" ? cols[index] : 0), y + 4.8, { align });
    left += cols[index];
  });

  rows.forEach((row, index) => {
    const top = y + headHeight + index * rowHeight;
    doc.setFillColor(...(index % 2 === 0 ? WHITE : LAVENDER));
    doc.rect(x, top, width, rowHeight, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...INK);
    let colX = x;
    doc.text(String(row.label || ""), colX + 3, top + 4.8);
    colX += cols[0];
    doc.text(String(row.count ?? 0), colX + cols[1] - 3, top + 4.8, { align: "right" });
    colX += cols[1];
    doc.setTextColor(...SUCCESS);
    doc.text(money(row.received || 0), colX + cols[2] - 3, top + 4.8, { align: "right" });
    colX += cols[2];
    doc.setTextColor(...AMBER);
    doc.text(money(row.pending || 0), colX + cols[3] - 3, top + 4.8, { align: "right" });
  });

  const totalTop = y + headHeight + bodyHeight;
  doc.setFillColor(...LAVENDER);
  doc.rect(x, totalTop, width, totalHeight + 1, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  let colX = x;
  doc.text("Year Total", colX + 3, totalTop + 5);
  colX += cols[0];
  doc.text(String(totals.count ?? 0), colX + cols[1] - 3, totalTop + 5, { align: "right" });
  colX += cols[1];
  doc.setTextColor(...SUCCESS);
  doc.text(money(totals.received || 0), colX + cols[2] - 3, totalTop + 5, { align: "right" });
  colX += cols[2];
  doc.setTextColor(...AMBER);
  doc.text(money(totals.pending || 0), colX + cols[3] - 3, totalTop + 5, { align: "right" });

  doc.setDrawColor(...LINE);
  doc.rect(x, y, width, height + 1);
  return y + height + 2;
}

function drawCategoryTable(doc, categories, labelCategory, money, x, y, width) {
  const cols = [width * 0.28, width * 0.14, width * 0.22, width * 0.22, width * 0.14];
  const headHeight = 7;
  const rowHeight = 7;
  const height = headHeight + categories.length * rowHeight;

  doc.setFillColor(...PURPLE);
  doc.rect(x, y, width, headHeight, "F");
  doc.setTextColor(...WHITE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  let left = x;
  ["Category", "Records", "Received", "Pending", "Share"].forEach((title, index) => {
    const pad = index === 0 ? 3 : -3;
    doc.text(title, left + pad + (index === 0 ? 0 : cols[index]), y + 4.8, { align: index === 0 ? "left" : "right" });
    left += cols[index];
  });

  const receivedTotal = categories.reduce((sum, item) => sum + (Number(item.received) || 0), 0);

  categories.forEach((row, index) => {
    const top = y + headHeight + index * rowHeight;
    doc.setFillColor(...(index % 2 === 0 ? WHITE : LAVENDER));
    doc.rect(x, top, width, rowHeight, "F");
    const share = receivedTotal > 0 ? Math.round(((Number(row.received) || 0) / receivedTotal) * 100) : 0;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...INK);
    let colX = x;
    doc.text(labelCategory(row.category), colX + 3, top + 4.8);
    colX += cols[0];
    doc.text(String(row.count ?? 0), colX + cols[1] - 3, top + 4.8, { align: "right" });
    colX += cols[1];
    doc.setTextColor(...SUCCESS);
    doc.text(money(row.received || 0), colX + cols[2] - 3, top + 4.8, { align: "right" });
    colX += cols[2];
    doc.setTextColor(...AMBER);
    doc.text(money(row.pending || 0), colX + cols[3] - 3, top + 4.8, { align: "right" });
    colX += cols[3];
    doc.setTextColor(...INK);
    doc.text(`${share}%`, colX + cols[4] - 3, top + 4.8, { align: "right" });
  });

  doc.setDrawColor(...LINE);
  doc.rect(x, y, width, height);
  return y + height + 2;
}

function drawRecordsTable(doc, records, labelCategory, money, x, y, width, pageHeight, ensureSpace) {
  const cols = [10, 38, 38, 26, 26, 22, 18, 22];
  const scale = width / cols.reduce((sum, item) => sum + item, 0);
  const scaled = cols.map((item) => item * scale);
  const headHeight = 7;
  const rowHeight = 6.5;
  const headers = ["#", "Client", "Title", "Category", "Amount", "Date", "Recur.", "Status"];

  function drawHeader(atY) {
    doc.setFillColor(...PURPLE);
    doc.rect(x, atY, width, headHeight, "F");
    doc.setTextColor(...WHITE);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    let left = x;
    headers.forEach((title, index) => {
      doc.text(title, left + 2, atY + 4.6);
      left += scaled[index];
    });
  }

  drawHeader(y);
  y += headHeight;

  records.forEach((record, index) => {
    if (y + rowHeight > pageHeight - 14) {
      doc.addPage();
      y = 14;
      drawHeader(y);
      y += headHeight;
    }
    const top = y;
    doc.setFillColor(...(index % 2 === 0 ? WHITE : LAVENDER));
    doc.rect(x, top, width, rowHeight, "F");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(...INK);
    let colX = x;
    const status = record.status === "pending" ? "Pending" : "Received";
    const cells = [
      String(index + 1),
      clip(doc, record.clientName || "—", scaled[1] - 4),
      clip(doc, record.title || "—", scaled[2] - 4),
      clip(doc, labelCategory(record.category), scaled[3] - 4),
      money(record.amount || 0),
      formatDateKey(record.date),
      record.recurring ? "Yes" : "No",
      status,
    ];
    cells.forEach((text, cellIndex) => {
      doc.text(text, colX + 2, top + 4.4);
      colX += scaled[cellIndex];
    });
    y += rowHeight;
  });

  doc.setDrawColor(...LINE);
  return y + 2;
}

function clip(doc, text, maxWidth) {
  return doc.splitTextToSize(String(text || "—"), Math.max(8, maxWidth))[0];
}

function formatDateKey(value) {
  const key = String(value || "");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return key || "—";
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

function formatMoney(amount, currency) {
  const value = Math.round((Number(amount) || 0) * 100) / 100;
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

export function incomeReportFileName({ year, monthValue }) {
  const safeYear = String(year || "year").replace(/\s+/g, "-");
  const safeMonth = String(monthValue || "month").replace(/\s+/g, "-");
  return `Income-Report-${safeYear}-${safeMonth}.pdf`;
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