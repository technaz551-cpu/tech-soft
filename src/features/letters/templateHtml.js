const ALLOWED_TAGS = new Set([
  "p", "div", "span", "br", "strong", "b", "em", "i", "u", "s",
  "h1", "h2", "h3", "h4", "ul", "ol", "li", "table", "thead", "tbody", "tfoot",
  "tr", "th", "td", "img", "hr", "blockquote", "header", "main", "footer",
]);

const STYLE_KEYS = new Set([
  "color", "background-color", "font-size", "font-family", "font-weight", "font-style",
  "text-decoration", "text-align", "margin", "margin-top", "margin-bottom", "margin-left",
  "margin-right", "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
  "line-height", "border", "border-top", "border-right", "border-bottom", "border-left",
  "border-collapse", "border-color", "border-width", "border-style", "width", "height",
  "max-width", "vertical-align", "text-indent", "list-style-type", "object-fit",
]);

export const SIGNATURE_HTML = `<span style="display:inline-block;min-width:220px;margin-top:28px;border-top:1.5px solid #8b5cf6;padding-top:6px;color:#7c6fa6;font-size:12px;">Authorized signature</span>`;

export const LETTER_A4_WIDTH_PX = 794;
export const LETTER_A4_MIN_HEIGHT_PX = 1123;
export const LETTER_SHEET_CLASS = "letter-sheet";

const LETTER_PART_LAYOUT = {
  header: "flex-shrink:0;margin:0;padding:0;border:0;",
  body: "flex:1 1 auto;margin:0;min-height:0;",
  footer: "flex-shrink:0;margin-left:0;margin-right:0;margin-bottom:0;margin-top:auto;padding:0;border:0;",
};

const LETTER_SHEET_LAYOUT = `display:flex;flex-direction:column;width:${LETTER_A4_WIDTH_PX}px;min-height:${LETTER_A4_MIN_HEIGHT_PX}px;box-sizing:border-box;`;

export function isHtmlTemplate(value) {
  return /<(p|div|table|h[1-6]|ul|ol|br|span|strong|em|li|td)\b/i.test(String(value || ""));
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function plainTemplateToHtml(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  let html = "";
  let listOpen = false;
  const closeList = () => {
    if (listOpen) html += "</ul>";
    listOpen = false;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line === "{{signature}}") {
      closeList();
      html += "<p>{{signature}}</p>";
      continue;
    }
    if (line.startsWith("## ")) {
      closeList();
      html += `<h2 style="color:#8b5cf6;font-size:14pt;margin:14px 0 6px;">${escapeHtml(line.slice(3))}</h2>`;
      continue;
    }
    if (line.startsWith("- ")) {
      if (!listOpen) {
        html += '<ul style="margin:0 0 8px;padding-left:1.25em;">';
        listOpen = true;
      }
      html += `<li>${escapeHtml(line.slice(2))}</li>`;
      continue;
    }
    closeList();
    html += `<p style="margin:0 0 8px;">${escapeHtml(line)}</p>`;
  }
  closeList();
  return html || "<p><br></p>";
}

export function templateToEditorHtml(value) {
  const source = String(value || "");
  if (!source.trim()) return "<p><br></p>";
  if (isHtmlTemplate(source)) return sanitizeLetterHtml(source);
  return sanitizeLetterHtml(plainTemplateToHtml(source));
}

export function fillLetterHtml(html, values) {
  let result = String(html || "").replace(/\{\{\s*signature\s*\}\}/g, SIGNATURE_HTML);
  result = result.replace(/\{\{\s*companyLogo\s*\}\}/g, () => logoImageHtml(values?.companyLogo));
  result = result.replace(/\{\{\s*([a-zA-Z0-9]+)\s*\}\}/g, (match, key) => {
    if (key === "companyLogo" || key === "signature") return match;
    if (!Object.prototype.hasOwnProperty.call(values || {}, key)) return match;
    return escapeHtml(values[key] ?? "");
  });
  if (Object.prototype.hasOwnProperty.call(values || {}, "lastWorkingDate")) {
    result = result.replace(/\[Last Working Date\]/g, escapeHtml(values.lastWorkingDate ?? ""));
  }
  return result;
}

export function logoImageHtml(src) {
  const image = String(src || "");
  if (!/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(image)) return "";
  return `<img src="${image}" alt="" style="height:56px;max-width:180px;object-fit:contain;">`;
}

export function composeLetterHtml({ header, body, footer }) {
  return [
    `<header data-letter-part="header" style="${LETTER_PART_LAYOUT.header}">${header || "<p><br></p>"}</header>`,
    `<main data-letter-part="body" style="${LETTER_PART_LAYOUT.body}">${body || "<p><br></p>"}</main>`,
    `<footer data-letter-part="footer" style="${LETTER_PART_LAYOUT.footer}">${footer || "<p><br></p>"}</footer>`,
  ].join("");
}

export function isLetterBanner(img) {
  const style = img?.getAttribute?.("style") || "";
  const width = /(?:^|;)\s*width:\s*([\d.]+)pt/i.exec(style);
  if (width && Number(width[1]) >= 300) return true;
  if (/(?:^|;)\s*width:\s*100%/i.test(style)) return true;
  let node = img?.parentElement;
  while (node) {
    if (/margin-left:\s*-/i.test(node.getAttribute?.("style") || "")) return true;
    if (node.getAttribute?.("data-letter-part")) break;
    node = node.parentElement;
  }
  return false;
}

export function fitLetterBand(root) {
  if (!root?.querySelectorAll) return;
  for (const img of [...root.querySelectorAll("img")]) {
    if (!isLetterBanner(img)) continue;
    img.setAttribute("style", "width:100%;height:auto;display:block;margin:0;");
    const block = img.closest("p, div, h1, h2, h3, h4");
    if (block && root.contains(block)) block.setAttribute("style", "margin:0;padding:0;line-height:0;");
  }
  const blocks = [...root.querySelectorAll("p, div")];
  const blanks = blocks.filter((node) => !node.querySelector("img") && !(node.textContent || "").replace(/\u00a0/g, " ").trim());
  if (!blanks.length || blanks.length === blocks.length) return;
  for (const node of blanks) node.remove();
}

export function tightenLetterSpacing(root) {
  if (!root?.querySelectorAll) return;
  for (const el of root.querySelectorAll("p, ul, ol, h1, h2, h3, h4")) {
    const style = el.getAttribute("style") || "";
    if (!/margin:\s*0 0 8px/i.test(style) || /margin-bottom\s*:/i.test(style)) continue;
    el.setAttribute("style", style.replace(/margin:\s*0 0 8px/i, "margin:0"));
  }
}

export function applyLetterPageLayout(html) {
  if (typeof DOMParser === "undefined") return { html: String(html || ""), banner: false };
  const parsed = new DOMParser().parseFromString(`<div>${html || ""}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  if (!root) return { html: "", banner: false };
  const banner = [...root.querySelectorAll('[data-letter-part="header"] img, [data-letter-part="footer"] img')].some((img) => isLetterBanner(img));
  if (!banner) {
    stampLetterPartFlexLayout(root);
    return { html: root.innerHTML, banner: false };
  }
  for (const name of ["header", "footer"]) {
    const part = root.querySelector(`[data-letter-part="${name}"]`);
    if (!part) continue;
    mergeLetterPartStyle(part, name, { margin: "0", padding: "0", border: "0" });
    fitLetterBand(part);
  }
  const body = root.querySelector('[data-letter-part="body"]');
  if (body) {
    tightenLetterSpacing(body);
    mergeLetterPartStyle(body, "body", { margin: "0", padding: "0 72px" });
  }
  stampLetterPartFlexLayout(root);
  return { html: root.innerHTML, banner: true };
}

export function stampLetterPartFlexLayout(root) {
  if (!root?.querySelector) return;
  for (const name of ["header", "body", "footer"]) {
    const part = root.querySelector(`[data-letter-part="${name}"]`);
    if (part) mergeLetterPartStyle(part, name);
  }
}

export function applyLetterSheetElementLayout(sheet, { banner = false } = {}) {
  if (!sheet?.style) return;
  sheet.classList?.add?.(LETTER_SHEET_CLASS);
  const padding = banner ? "0" : "32px 40px";
  sheet.style.display = "flex";
  sheet.style.flexDirection = "column";
  sheet.style.width = `${LETTER_A4_WIDTH_PX}px`;
  sheet.style.minHeight = `${LETTER_A4_MIN_HEIGHT_PX}px`;
  sheet.style.boxSizing = "border-box";
  if (!banner) sheet.style.padding = padding;
  stampLetterPartFlexLayout(sheet);
}

function mergeLetterPartStyle(element, partName, extra = {}) {
  const base = parseInlineStyle(element.getAttribute("style") || "");
  const layout = parseInlineStyle(LETTER_PART_LAYOUT[partName] || "");
  const merged = { ...base, ...layout, ...extra };
  element.setAttribute("style", stringifyInlineStyle(merged));
}

function parseInlineStyle(style) {
  const values = {};
  for (const chunk of String(style || "").split(";")) {
    const index = chunk.indexOf(":");
    if (index <= 0) continue;
    const key = chunk.slice(0, index).trim().toLowerCase();
    const value = chunk.slice(index + 1).trim();
    if (key && value) values[key] = value;
  }
  return values;
}

function stringifyInlineStyle(values) {
  return Object.entries(values)
    .map(([key, value]) => `${key}:${value}`)
    .join(";");
}

export function splitLetterHtml(html) {
  const source = templateToEditorHtml(html);
  if (typeof DOMParser === "undefined") return { header: "<p><br></p>", body: source, footer: "<p><br></p>" };
  const parsed = new DOMParser().parseFromString(`<div>${source}</div>`, "text/html");
  const root = parsed.body.firstElementChild;
  const header = root?.querySelector('[data-letter-part="header"]');
  const body = root?.querySelector('[data-letter-part="body"]');
  const footer = root?.querySelector('[data-letter-part="footer"]');
  if (!header && !body && !footer) {
    return { header: "<p><br></p>", body: source, footer: "<p><br></p>" };
  }
  return {
    header: header?.innerHTML || "<p><br></p>",
    body: body?.innerHTML || "<p><br></p>",
    footer: footer?.innerHTML || "<p><br></p>",
  };
}

export function letterDocumentHtml(html) {
  const laid = applyLetterPageLayout(html);
  const padding = laid.banner ? "0" : "48px 56px 56px";
  const shared = `background:#ffffff;color:#2e1065;font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:12pt;line-height:1.45;`;
  return `<div class="${LETTER_SHEET_CLASS}" style="${LETTER_SHEET_LAYOUT}padding:${padding};${shared}">${laid.html}</div>`;
}

export function letterPaperHtml({ company, issued, title, logo, bodyHtml }) {
  const logoHtml = logo
    ? `<img src="${logo}" alt="" style="height:48px;width:auto;max-width:140px;object-fit:contain;">`
    : "";
  return `<div style="width:794px;min-height:1123px;box-sizing:border-box;background:#ffffff;color:#2e1065;font-family:Calibri,'Segoe UI',Arial,sans-serif;font-size:12pt;line-height:1.45;">
    <div style="height:8px;background:#8b5cf6;"></div>
    <div style="padding:28px 40px 48px;">
      <div style="display:flex;justify-content:space-between;gap:16px;align-items:flex-start;">
        <div style="display:flex;gap:12px;align-items:center;">
          ${logoHtml}
          <div style="font-size:20px;font-weight:700;line-height:1.2;">${escapeHtml(company || "Technaz")}</div>
        </div>
        <div style="font-size:12px;color:#7c6fa6;white-space:nowrap;">${escapeHtml(issued || "")}</div>
      </div>
      <div style="height:1px;background:#ddd6fe;margin:14px 0 18px;"></div>
      <div style="text-align:center;color:#8b5cf6;font-weight:700;letter-spacing:0.04em;margin-bottom:18px;">${escapeHtml(String(title || "").toUpperCase())}</div>
      <div class="letter-body">${bodyHtml || ""}</div>
    </div>
  </div>`;
}

export function sanitizeLetterHtml(html) {
  if (typeof DOMParser === "undefined") return String(html || "");
  const source = new DOMParser().parseFromString(`<div>${html || ""}</div>`, "text/html");
  const root = source.body.firstElementChild;
  const clean = document.createElement("div");
  if (root) {
    for (const child of [...root.childNodes]) {
      const node = sanitizeNode(child);
      if (!node) continue;
      if (node.nodeType === 11) clean.appendChild(node);
      else clean.appendChild(node);
    }
  }
  return clean.innerHTML || "<p><br></p>";
}

function sanitizeNode(node) {
  if (node.nodeType === 3) return document.createTextNode(node.textContent || "");
  if (node.nodeType !== 1) return null;
  const tag = node.tagName.toLowerCase();
  if (tag === "script" || tag === "style" || tag === "iframe" || tag === "object" || tag === "link") return null;
  if (!ALLOWED_TAGS.has(tag)) {
    const fragment = document.createDocumentFragment();
    for (const child of [...node.childNodes]) {
      const clean = sanitizeNode(child);
      if (!clean) continue;
      fragment.appendChild(clean);
    }
    return fragment;
  }
  const el = document.createElement(tag);
  const style = cleanStyle(node.getAttribute("style") || "");
  if (style && tag !== "img") el.setAttribute("style", style);
  if (tag === "header" || tag === "main" || tag === "footer") {
    const part = node.getAttribute("data-letter-part") || (tag === "main" ? "body" : tag);
    if (part === "header" || part === "body" || part === "footer") el.setAttribute("data-letter-part", part);
  }
  if (tag === "td" || tag === "th") {
    const colspan = clampSpan(node.getAttribute("colspan"));
    const rowspan = clampSpan(node.getAttribute("rowspan"));
    if (colspan) el.setAttribute("colspan", colspan);
    if (rowspan) el.setAttribute("rowspan", rowspan);
  }
  if (tag === "img") {
    const src = node.getAttribute("src") || "";
    if (!/^data:image\/(png|jpeg|jpg|gif|webp);base64,/i.test(src) || src.length > 1_800_000) return null;
    el.setAttribute("src", src);
    el.setAttribute("alt", "");
    el.setAttribute("style", `${style ? `${style};` : ""}max-width:100%;height:auto;`);
    return el;
  }
  for (const child of [...node.childNodes]) {
    const clean = sanitizeNode(child);
    if (clean) el.appendChild(clean);
  }
  return el;
}

function cleanStyle(style) {
  return String(style || "")
    .split(";")
    .map((part) => {
      const index = part.indexOf(":");
      if (index <= 0) return "";
      const key = part.slice(0, index).trim().toLowerCase();
      const value = part.slice(index + 1).trim();
      if (!STYLE_KEYS.has(key) || !value || value.length > 240) return "";
      if (/url\s*\(|expression|javascript:|@import/i.test(value)) return "";
      return `${key}:${value}`;
    })
    .filter(Boolean)
    .join(";");
}

function clampSpan(value) {
  const span = Number(value);
  if (!Number.isInteger(span) || span < 2 || span > 12) return "";
  return String(span);
}
