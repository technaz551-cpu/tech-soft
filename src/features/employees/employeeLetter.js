import { monthlySalary } from "@/features/salaries/calculate";
import { defaultLetterTemplate, letterTypeLabel } from "@/features/letters/defaults";
import {
  applyLetterSheetElementLayout,
  fillLetterHtml,
  isLetterBanner,
  letterDocumentHtml,
  LETTER_A4_WIDTH_PX,
  templateToEditorHtml,
} from "@/features/letters/templateHtml";
import { localDateKey } from "@/lib/format";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export async function buildEmployeeLetterPdf({ employee, organization, type, template }) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const currency = organization?.currency || "PKR";
  const dateFormat = organization?.dateFormat;
  const company = organization?.name?.trim() || "Technaz";
  const issued = formatDate(localDateKey(), dateFormat);
  const source = typeof template === "string" ? template : defaultLetterTemplate(type);
  const values = letterPlaceholderValues({ employee, organization, company, issued, currency, dateFormat });
  const filled = fillLetterHtml(templateToEditorHtml(source), values);
  await drawHtmlLetter(doc, letterDocumentHtml(filled));
  return doc;
}

export function letterFileName(employee, type) {
  const name = String(employee?.fullName || "employee")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
  const title = letterTypeLabel(type).replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
  return `${title}-${name || "employee"}.pdf`;
}

export function letterTitle(type) {
  return letterTypeLabel(type);
}

function offerSubject(employee) {
  const type = employmentTypeLabel(employee?.employmentType);
  const role = String(employee?.designation || "").trim();
  if (type && role) return `${type} Employment Offer – ${role}`;
  if (type) return `${type} Employment Offer`;
  return role;
}

export function employmentTypeLabel(value) {
  if (value === "full-time") return "Full-Time";
  if (value === "part-time") return "Part-Time";
  return "";
}

export function workLocationLabel(value) {
  if (value === "onsite") return "Onsite";
  if (value === "remote") return "Remote";
  if (value === "hybrid") return "Hybrid";
  return "";
}

export function letterPlaceholderValues({ employee, organization, company, issued, currency, dateFormat }) {
  const salary = monthlySalary(employee);
  const fullName = String(employee?.fullName || "").trim();
  return {
    employeeName: fullName,
    fatherName: String(employee?.fatherName || "").trim(),
    cnicNumber: String(employee?.cnicNumber || "").trim(),
    subject: offerSubject(employee),
    firstName: fullName.split(/\s+/)[0] || "",
    designation: String(employee?.designation || "").trim(),
    department: String(employee?.department || "").trim(),
    joiningDate: formatDate(employee?.joiningDate, dateFormat, ""),
    lastWorkingDate: formatDate(employee?.lastWorkingDate, dateFormat, ""),
    salary: salary > 0 ? formatMoney(salary, currency) : "",
    employmentType: employmentTypeLabel(employee?.employmentType),
    workLocation: workLocationLabel(employee?.workLocation),
    email: String(employee?.email || "").trim(),
    phone: String(employee?.phone || "").trim(),
    date: issued === "—" ? "" : issued,
    companyName: company,
    companyAddress: String(organization?.address || "").trim(),
    companyPhone: String(organization?.phone || "").trim(),
    companyEmail: String(organization?.email || "").trim(),
    companyWebsite: String(organization?.website || "").trim(),
    companyLogo: String(organization?.logo || ""),
    employmentState: !employee ? "" : employee.status === "inactive" ? "was employed" : "is employed",
  };
}

export function previewLetterValues(employee, organization) {
  const currency = organization?.currency || "PKR";
  const dateFormat = organization?.dateFormat;
  const company = organization?.name?.trim() || "Technaz";
  const issued = formatDate(localDateKey(), dateFormat);
  return {
    values: letterPlaceholderValues({ employee, organization, company, issued, currency, dateFormat }),
    company,
    issued,
  };
}

async function drawHtmlLetter(doc, html) {
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "0";
  host.style.top = "0";
  host.style.zIndex = "-1";
  host.style.pointerEvents = "none";
  host.style.background = "#ffffff";
  host.innerHTML = html;
  document.body.appendChild(host);
  try {
    const imported = await import("html2canvas");
    const html2canvas = imported.default || imported;
    const sheet = host.firstElementChild;
    const banner = [...(sheet?.querySelectorAll('[data-letter-part="header"] img, [data-letter-part="footer"] img') || [])].some(
      (img) => isLetterBanner(img),
    );
    if (sheet) applyLetterSheetElementLayout(sheet, { banner });
    const sheetPadding = sheet?.style?.padding || "";
    const footerEl = sheet?.querySelector('[data-letter-part="footer"]');
    const footerMarkup = footerEl?.outerHTML || "";

    const capture = (node) =>
      html2canvas(node, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
        width: LETTER_A4_WIDTH_PX,
        windowWidth: LETTER_A4_WIDTH_PX,
      });

    const fullCanvas = await capture(host);
    const pageHeightPx = Math.floor(fullCanvas.width * (297 / 210));

    if (fullCanvas.height <= pageHeightPx * 1.03) {
      const heightMm = (fullCanvas.height / fullCanvas.width) * 210;
      doc.addImage(fullCanvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, Math.min(heightMm, 297));
      return;
    }

    if (footerEl) footerEl.remove();
    if (sheet) sheet.style.minHeight = "auto";

    const contentCanvas = await capture(host);
    const footerCanvas = footerMarkup ? await renderLetterFooterCanvas(html2canvas, footerMarkup, sheetPadding, banner) : null;
    const footerHeight = footerCanvas?.height || 0;
    const sliceHeight = Math.max(1, pageHeightPx - footerHeight);

    let offset = 0;
    let page = 0;
    while (offset < contentCanvas.height && page < 12) {
      const chunkHeight = Math.min(sliceHeight, contentCanvas.height - offset);
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = contentCanvas.width;
      pageCanvas.height = pageHeightPx;
      const context = pageCanvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      context.drawImage(contentCanvas, 0, offset, contentCanvas.width, chunkHeight, 0, 0, contentCanvas.width, chunkHeight);
      if (footerCanvas) {
        context.drawImage(footerCanvas, 0, pageHeightPx - footerHeight, footerCanvas.width, footerHeight);
      }
      if (page > 0) doc.addPage();
      doc.addImage(pageCanvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, 297);
      offset += sliceHeight;
      page += 1;
    }
  } finally {
    host.remove();
  }
}

async function renderLetterFooterCanvas(html2canvas, footerMarkup, sheetPadding, banner) {
  const footerHost = document.createElement("div");
  footerHost.style.position = "fixed";
  footerHost.style.left = "0";
  footerHost.style.top = "0";
  footerHost.style.zIndex = "-1";
  footerHost.style.pointerEvents = "none";
  footerHost.style.background = "#ffffff";
  footerHost.style.width = `${LETTER_A4_WIDTH_PX}px`;
  const padding = sheetPadding || (banner ? "0" : "48px 56px 56px");
  footerHost.innerHTML = `<div class="letter-sheet" style="width:${LETTER_A4_WIDTH_PX}px;box-sizing:border-box;background:#ffffff;padding:${padding};">${footerMarkup}</div>`;
  document.body.appendChild(footerHost);
  try {
    return await html2canvas(footerHost, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      width: LETTER_A4_WIDTH_PX,
      windowWidth: LETTER_A4_WIDTH_PX,
    });
  } finally {
    footerHost.remove();
  }
}

function formatDate(value, format, empty = "—") {
  const key = String(value || "");
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return empty;
  const [, year, month, day] = match;
  if (format === "MM/DD/YYYY") return `${month}/${day}/${year}`;
  if (format === "YYYY-MM-DD") return `${year}-${month}-${day}`;
  if (format === "DD-MM-YYYY") return `${day}-${month}-${year}`;
  if (format === "DD MMM YYYY") return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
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

