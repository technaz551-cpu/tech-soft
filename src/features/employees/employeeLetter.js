import { monthlySalary } from "@/features/salaries/calculate";
import { defaultLetterTemplate, letterTypeLabel } from "@/features/letters/defaults";
import { fillLetterHtml, letterDocumentHtml, templateToEditorHtml } from "@/features/letters/templateHtml";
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
    const canvas = await html2canvas(host, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      width: 794,
      windowWidth: 794,
    });
    const pageHeightPx = Math.floor(canvas.width * (297 / 210));
    const sheet = host.firstElementChild;
    const footer = sheet?.querySelector?.('[data-letter-part="footer"]');
    const scale = sheet?.offsetWidth ? canvas.width / sheet.offsetWidth : 1;
    const footerTop = footer ? footer.offsetTop * scale : canvas.height;
    const footerBottom = footer ? footerTop + footer.offsetHeight * scale : canvas.height;
    const cutsFooter = footerTop < pageHeightPx && footerBottom > pageHeightPx && canvas.height <= pageHeightPx * 1.05;
    if (canvas.height <= pageHeightPx || cutsFooter) {
      doc.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, canvas.height <= pageHeightPx ? (canvas.height / canvas.width) * 210 : 297);
      return;
    }
    let offset = 0;
    let page = 0;
    while (offset < canvas.height && page < 8) {
      const sliceHeight = Math.min(pageHeightPx, canvas.height - offset);
      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeight;
      const context = pageCanvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
      context.drawImage(canvas, 0, offset, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
      if (page > 0) doc.addPage();
      const heightMm = (sliceHeight / canvas.width) * 210;
      doc.addImage(pageCanvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, heightMm);
      offset += pageHeightPx;
      page += 1;
    }
  } finally {
    host.remove();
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

