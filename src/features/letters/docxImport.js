import JSZip from "jszip";
import { composeLetterHtml, escapeHtml, sanitizeLetterHtml } from "@/features/letters/templateHtml";

const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const HIGHLIGHTS = {
  yellow: "#fff3a0",
  green: "#b7f0b1",
  cyan: "#b8f4f4",
  magenta: "#f4b8e8",
  blue: "#b8d4f4",
  red: "#f4b8b8",
  darkBlue: "#8b5cf6",
  darkCyan: "#0e7490",
  darkGreen: "#166534",
  darkMagenta: "#9d174d",
  darkRed: "#991b1b",
  darkYellow: "#a16207",
  lightGray: "#e5e7eb",
  darkGray: "#4b5563",
  black: "#111827",
  white: "#ffffff",
};

export async function importDocx(buffer) {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
  if (!bytes || bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error("Choose a .docx Word document.");
  }
  if (bytes.length > 4_000_000) throw new Error("Word document must be smaller than 4 MB.");
  let zip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch {
    throw new Error("This Word file could not be read. Use a .docx document.");
  }
  const styles = readStyles(await zipText(zip, "word/styles.xml"));
  const numbering = readNumbering(await zipText(zip, "word/numbering.xml"));
  const body = await renderPart(zip, "word/document.xml", styles, numbering, "body");
  if (!body) throw new Error("This Word document has no letter content.");
  const header = await renderParts(zip, /^word\/header\d+\.xml$/i, styles, numbering);
  const footer = await renderParts(zip, /^word\/footer\d+\.xml$/i, styles, numbering);
  const html = sanitizeLetterHtml(composeLetterHtml({
    header: header || "<p><br></p>",
    body,
    footer: footer || "<p><br></p>",
  }));
  if (html.length > 800_000) throw new Error("This Word document is too large to store as a letter template.");
  return html;
}

async function renderParts(zip, pattern, styles, numbering) {
  const files = zip.file(pattern).map((file) => file.name).sort();
  const parts = [];
  for (const path of files) {
    const html = await renderPart(zip, path, styles, numbering);
    if (html) parts.push(html);
  }
  return parts.join("");
}

async function renderPart(zip, path, styles, numbering, rootName = "") {
  const xmlText = await zipText(zip, path);
  if (!xmlText) return "";
  const relsName = path.split("/").pop();
  const images = await readImages(zip, await zipText(zip, `word/_rels/${relsName}.rels`));
  const xml = new DOMParser().parseFromString(xmlText, "application/xml");
  if (xml.querySelector("parsererror")) return "";
  const container = rootName
    ? [...xml.getElementsByTagName("*")].find((node) => node.localName === rootName)
    : xml.documentElement;
  if (!container) return "";
  const band = /header|footer/i.test(path);
  return renderBlocks(container, { styles, numbering, images, band });
}

async function zipText(zip, path) {
  const file = zip.file(path);
  return file ? file.async("string") : "";
}

async function readImages(zip, relsXml) {
  const images = new Map();
  if (!relsXml) return images;
  const xml = new DOMParser().parseFromString(relsXml, "application/xml");
  const jobs = [];
  for (const node of xml.getElementsByTagName("*")) {
    if (node.localName !== "Relationship") continue;
    const id = node.getAttribute("Id") || "";
    const target = node.getAttribute("Target") || "";
    if (!id || !/media\//i.test(target) || !/\.(png|jpe?g|gif|webp)$/i.test(target)) continue;
    jobs.push(loadImage(zip, id, target, images));
  }
  await Promise.all(jobs);
  return images;
}

async function loadImage(zip, id, target, images) {
  const clean = target.replace(/\\/g, "/").replace(/^\//, "");
  const path = clean.startsWith("word/") ? clean : `word/${clean.replace(/^\.\.\//, "")}`;
  const file = zip.file(path) || zip.file(`word/${clean}`);
  if (!file) return;
  const bytes = await file.async("uint8array");
  if (!bytes?.length || bytes.length > 1_500_000) return;
  const ext = (/\.([a-z0-9]+)$/i.exec(clean)?.[1] || "png").toLowerCase();
  const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "gif" ? "image/gif" : ext === "webp" ? "image/webp" : "image/png";
  images.set(id, bytesToDataUrl(bytes, mime));
}

function renderBlocks(container, ctx) {
  let html = "";
  let list = null;
  const flush = () => {
    if (!list) return;
    html += list.ordered
      ? `<ol style="margin:0 0 8px;padding-left:1.4em;">${list.items}</ol>`
      : `<ul style="margin:0 0 8px;padding-left:1.4em;">${list.items}</ul>`;
    list = null;
  };
  for (const node of elementChildren(container)) {
    if (node.localName === "p") {
      const block = renderParagraph(node, ctx);
      if (block.list) {
        if (!list || list.id !== block.numId || list.ordered !== block.ordered) {
          flush();
          list = { id: block.numId, ordered: block.ordered, items: "" };
        }
        list.items += block.html;
      } else {
        flush();
        html += block.html;
      }
    } else if (node.localName === "tbl") {
      flush();
      html += renderTable(node, ctx);
    } else if (node.localName === "sdt") {
      flush();
      const content = one(node, "sdtContent");
      if (content) html += renderBlocks(content, ctx);
    }
  }
  flush();
  return html;
}

function renderParagraph(paragraph, ctx) {
  const direct = readPPr(one(paragraph, "pPr"));
  const fromStyle = direct.styleId ? ctx.styles.props.get(direct.styleId)?.paragraph || {} : {};
  const props = { ...fromStyle, ...stripEmpty(direct) };
  const runDefaults = direct.styleId ? ctx.styles.props.get(direct.styleId)?.run || {} : {};
  const inner = renderInlines(paragraph, runDefaults, ctx) || "<br>";
  if (ctx.band && (inner === "<br>" || !inner.replace(/<br\s*\/?>/gi, "").trim())) return { list: false, html: "" };
  const banner = ctx.band && /width:100%/.test(inner);
  const style = banner ? "margin:0;padding:0;line-height:0" : paragraphStyle(props);
  if (props.numId) {
    const ordered = ctx.numbering.get(props.numId) === true;
    return { list: true, numId: props.numId, ordered, html: `<li>${inner}</li>` };
  }
  const level = headingLevel(props.styleId, ctx.styles);
  const tag = level ? `h${level}` : "p";
  return { list: false, html: `<${tag}${style ? ` style="${style}"` : ""}>${inner}</${tag}>` };
}

function renderInlines(parent, inherited, ctx) {
  let html = "";
  for (const node of elementChildren(parent)) {
    if (node.localName === "r") html += renderRun(node, inherited, ctx);
    else if (node.localName === "hyperlink" || node.localName === "ins" || node.localName === "smartTag") html += renderInlines(node, inherited, ctx);
    else if (node.localName === "sdt") html += renderInlines(one(node, "sdtContent") || node, inherited, ctx);
  }
  return html;
}

function renderRun(run, inherited, ctx) {
  const props = { ...inherited, ...readRPr(one(run, "rPr")) };
  const style = runStyle(props);
  let inner = "";
  for (const node of elementChildren(run)) {
    if (node.localName === "t") inner += escapeHtml(node.textContent || "");
    else if (node.localName === "tab") inner += "&emsp;";
    else if (node.localName === "br" || node.localName === "cr") inner += attr(node, "type") === "page" ? '<div style="margin-top:24px;"></div>' : "<br>";
    else if (node.localName === "drawing" || node.localName === "pict") inner += renderDrawing(node, ctx);
  }
  if (!inner) return "";
  return style ? `<span style="${style}">${inner}</span>` : inner;
}

function renderDrawing(node, ctx) {
  let embed = "";
  let width = 0;
  for (const el of node.getElementsByTagName("*")) {
    if (el.localName === "blip" && !embed) embed = el.getAttributeNS?.(R_NS, "embed") || el.getAttribute("r:embed") || "";
    if (el.localName === "extent" && !width) {
      const cx = Number(el.getAttribute("cx") || 0);
      if (cx) width = Math.round(cx / 12700);
    }
  }
  const src = ctx.images.get(embed);
  if (!src) return "";
  if (ctx.band && width >= 300) return `<img src="${src}" alt="" style="width:100%;height:auto;display:block;margin:0;">`;
  const size = width ? `width:${Math.min(width, 480)}pt;` : "height:56px;";
  return `<img src="${src}" alt="" style="${size}max-width:100%;object-fit:contain;">`;
}

function renderTable(table, ctx) {
  const rows = elementChildren(table).filter((node) => node.localName === "tr").map((row) => {
    const cells = elementChildren(row).filter((node) => node.localName === "tc").map((cell) => renderCell(cell, ctx)).join("");
    return `<tr>${cells}</tr>`;
  }).join("");
  return `<table style="width:100%;border-collapse:collapse;margin:8px 0;">${rows}</table>`;
}

function renderCell(cell, ctx) {
  const tcPr = one(cell, "tcPr");
  const span = Number(attr(one(tcPr, "gridSpan"), "val"));
  const fill = colorValue(attr(one(tcPr, "shd"), "fill"));
  const styles = ["border:1px solid #c4b5fd", "padding:6px 8px", "vertical-align:top"];
  if (fill) styles.push(`background-color:${fill}`);
  const inner = renderBlocks(cell, ctx) || "<p><br></p>";
  return `<td${span > 1 ? ` colspan="${Math.min(span, 12)}"` : ""} style="${styles.join(";")}">${inner}</td>`;
}

function paragraphStyle(props) {
  const styles = ["margin:0 0 8px"];
  if (props.align && props.align !== "left") styles.push(`text-align:${props.align}`);
  if (props.marginTop) styles.push(`margin-top:${props.marginTop}pt`);
  if (props.marginBottom) styles.push(`margin-bottom:${props.marginBottom}pt`);
  if (props.marginLeft) styles.push(`margin-left:${props.marginLeft}pt`);
  if (props.lineHeight) styles.push(`line-height:${props.lineHeight}`);
  return styles.join(";");
}

function runStyle(props) {
  const styles = [];
  if (props.bold) styles.push("font-weight:700");
  if (props.italic) styles.push("font-style:italic");
  if (props.underline) styles.push("text-decoration:underline");
  if (props.color) styles.push(`color:${props.color}`);
  if (props.size) styles.push(`font-size:${props.size}pt`);
  if (props.font) styles.push(`font-family:'${String(props.font).replace(/["\\;{}]/g, "").slice(0, 80)}', Arial, sans-serif`);
  if (props.background) styles.push(`background-color:${props.background}`);
  return styles.join(";");
}

function readStyles(xml) {
  const names = new Map();
  const props = new Map();
  const basedOn = new Map();
  if (!xml) return { names, props };
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const styles = [...doc.getElementsByTagName("*")].filter((node) => node.localName === "style");
  for (const style of styles) {
    const id = attr(style, "styleId");
    if (!id) continue;
    names.set(id, attr(one(style, "name"), "val") || id);
    basedOn.set(id, attr(one(style, "basedOn"), "val"));
  }
  for (const style of styles) {
    const id = attr(style, "styleId");
    if (!id) continue;
    const chain = [];
    let current = id;
    while (current && chain.length < 6 && !chain.includes(current)) {
      chain.push(current);
      current = basedOn.get(current);
    }
    let paragraph = {};
    let run = {};
    for (const styleId of chain.reverse()) {
      const node = styles.find((item) => attr(item, "styleId") === styleId);
      paragraph = { ...paragraph, ...stripEmpty(readPPr(one(node, "pPr"))) };
      run = { ...run, ...readRPr(one(node, "rPr")) };
    }
    props.set(id, { paragraph, run });
  }
  return { names, props };
}

function readNumbering(xml) {
  const ordered = new Map();
  if (!xml) return ordered;
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const abstract = new Map();
  for (const node of doc.getElementsByTagName("*")) {
    if (node.localName !== "abstractNum") continue;
    const level = elementChildren(node).find((item) => item.localName === "lvl" && (attr(item, "ilvl") || "0") === "0");
    abstract.set(attr(node, "abstractNumId"), attr(one(level, "numFmt"), "val") !== "bullet");
  }
  for (const node of doc.getElementsByTagName("*")) {
    if (node.localName !== "num") continue;
    ordered.set(attr(node, "numId"), abstract.get(attr(one(node, "abstractNumId"), "val")) === true);
  }
  return ordered;
}

function readPPr(pPr) {
  const props = {};
  if (!pPr) return props;
  const align = attr(one(pPr, "jc"), "val");
  if (align) props.align = align === "both" ? "justify" : align;
  const spacing = one(pPr, "spacing");
  if (spacing) {
    const before = Number(attr(spacing, "before"));
    const after = Number(attr(spacing, "after"));
    if (before) props.marginTop = Math.round(before / 2) / 10;
    if (after) props.marginBottom = Math.round(after / 2) / 10;
    const line = Number(attr(spacing, "line"));
    if (line && (attr(spacing, "lineRule") || "auto") === "auto") props.lineHeight = Math.round(line / 2.4) / 100;
  }
  const indent = one(pPr, "ind");
  const left = Number(attr(indent, "left") || attr(indent, "start"));
  if (left) props.marginLeft = Math.round(left / 2) / 10;
  const styleId = attr(one(pPr, "pStyle"), "val");
  if (styleId) props.styleId = styleId;
  const num = one(pPr, "numPr");
  if (num) props.numId = attr(one(num, "numId"), "val");
  return props;
}

function readRPr(rPr) {
  const props = {};
  if (!rPr) return props;
  const bold = one(rPr, "b");
  if (bold) props.bold = attr(bold, "val") !== "0" && attr(bold, "val") !== "false";
  const italic = one(rPr, "i");
  if (italic) props.italic = attr(italic, "val") !== "0" && attr(italic, "val") !== "false";
  const underline = one(rPr, "u");
  if (underline) props.underline = attr(underline, "val") !== "none";
  const color = colorValue(attr(one(rPr, "color"), "val"));
  if (color) props.color = color;
  const size = Number(attr(one(rPr, "sz"), "val"));
  if (size) props.size = size / 2;
  const font = attr(one(rPr, "rFonts"), "ascii") || attr(one(rPr, "rFonts"), "hAnsi");
  if (font) props.font = font;
  const shading = colorValue(attr(one(rPr, "shd"), "fill"));
  if (shading) props.background = shading;
  else if (HIGHLIGHTS[attr(one(rPr, "highlight"), "val")]) props.background = HIGHLIGHTS[attr(one(rPr, "highlight"), "val")];
  return props;
}

function headingLevel(styleId, styles) {
  const match = /heading\s*([1-3])/i.exec(styles.names.get(styleId) || styleId || "");
  return match ? Number(match[1]) : 0;
}

function colorValue(value) {
  return /^[0-9a-f]{6}$/i.test(value || "") ? `#${value}` : "";
}

function stripEmpty(props) {
  return Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined && value !== ""));
}

function elementChildren(node) {
  return node ? [...node.childNodes].filter((child) => child.nodeType === 1) : [];
}

function one(node, name) {
  return elementChildren(node).find((child) => child.localName === name) || null;
}

function attr(node, name) {
  if (!node) return "";
  return node.getAttributeNS?.(W_NS, name) || node.getAttribute(`w:${name}`) || node.getAttribute(name) || "";
}

function bytesToDataUrl(bytes, mime) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 8192) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}
