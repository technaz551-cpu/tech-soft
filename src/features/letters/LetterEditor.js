"use client";

import { useEffect, useRef, useState } from "react";
import { LETTER_PLACEHOLDERS } from "@/features/letters/defaults";
import {
  applyLetterSheetElementLayout,
  composeLetterHtml,
  fitLetterBand,
  isLetterBanner,
  logoImageHtml,
  LETTER_SHEET_CLASS,
  splitLetterHtml,
  tightenLetterSpacing,
} from "@/features/letters/templateHtml";

const FONT_SIZES = [10, 11, 12, 14, 16, 18, 20, 24, 28];
const FONTS = ["Calibri", "Arial", "Times New Roman", "Georgia", "Verdana"];
const GROUPS = [
  { label: "Employee", tokens: ["employeeName", "fatherName", "cnicNumber", "firstName", "designation", "department", "joiningDate", "lastWorkingDate", "salary", "employmentType", "subject", "workLocation", "email", "phone", "employmentState"] },
  { label: "Company", tokens: ["companyLogo", "companyName", "companyAddress", "companyPhone", "companyEmail", "companyWebsite"] },
  { label: "Letter", tokens: ["date", "signature"] },
];

const toolButton =
  "inline-flex h-8 items-center justify-center rounded-md border border-theme-border bg-card px-2 text-sm text-foreground hover:bg-white";

export default function LetterEditor({ initialHtml, companyLogo, onChange, onImport, importing, onPreview, onNotice }) {
  const pageRef = useRef(null);
  const headerRef = useRef(null);
  const bodyRef = useRef(null);
  const footerRef = useRef(null);
  const savedRange = useRef(null);
  const logoRef = useRef(null);
  const wordRef = useRef(null);
  const [tableOpen, setTableOpen] = useState(false);
  const [rows, setRows] = useState(3);
  const [columns, setColumns] = useState(3);
  const [, setToolbar] = useState(0);

  const htmlRef = useRef(initialHtml);

  useEffect(() => {
    const parts = splitLetterHtml(htmlRef.current || "");
    if (headerRef.current) headerRef.current.innerHTML = parts.header;
    if (bodyRef.current) bodyRef.current.innerHTML = parts.body;
    if (footerRef.current) footerRef.current.innerHTML = parts.footer;
    const banners = [...(headerRef.current?.querySelectorAll("img") || []), ...(footerRef.current?.querySelectorAll("img") || [])];
    const banner = banners.some((img) => isLetterBanner(img));
    if (banner) {
      fitLetterBand(headerRef.current);
      fitLetterBand(footerRef.current);
      tightenLetterSpacing(bodyRef.current);
    }
    const sheet = pageRef.current?.querySelector(`.${LETTER_SHEET_CLASS}`);
    if (sheet) applyLetterSheetElementLayout(sheet, { banner });
    if (bodyRef.current) bodyRef.current.style.padding = banner ? "0 72px" : "";
    for (const region of [headerRef.current, footerRef.current]) {
      if (region) region.style.padding = banner ? "0" : "";
    }
    document.execCommand("styleWithCSS", false, true);
    document.execCommand("defaultParagraphSeparator", false, "p");
  }, []);

  useEffect(() => {
    function refresh() {
      setToolbar((value) => value + 1);
    }
    document.addEventListener("selectionchange", refresh);
    return () => document.removeEventListener("selectionchange", refresh);
  }, []);

  function rememberSelection() {
    const selection = window.getSelection();
    const editor = pageRef.current;
    if (!selection || !selection.rangeCount || !editor?.contains(selection.anchorNode)) return;
    savedRange.current = selection.getRangeAt(0).cloneRange();
  }

  function restoreSelection() {
    const range = savedRange.current;
    if (!range) {
      bodyRef.current?.focus();
      return;
    }
    const node = range.startContainer;
    const element = node.nodeType === 1 ? node : node.parentElement;
    element?.closest?.("[contenteditable]")?.focus();
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }

  function sync() {
    onChange(composeLetterHtml({
      header: headerRef.current?.innerHTML || "",
      body: bodyRef.current?.innerHTML || "",
      footer: footerRef.current?.innerHTML || "",
    }));
  }

  function command(name, value) {
    restoreSelection();
    document.execCommand("styleWithCSS", false, true);
    document.execCommand(name, false, value);
    rememberSelection();
    sync();
  }

  function applyInline(style) {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount || !pageRef.current?.contains(selection.anchorNode)) return;
    const range = selection.getRangeAt(0);
    const span = document.createElement("span");
    span.setAttribute("style", style);
    if (range.collapsed) {
      span.appendChild(document.createTextNode("\u200b"));
      range.insertNode(span);
      const next = document.createRange();
      next.setStart(span.firstChild, 1);
      next.collapse(true);
      selection.removeAllRanges();
      selection.addRange(next);
    } else {
      span.appendChild(range.extractContents());
      range.insertNode(span);
      selection.removeAllRanges();
      const next = document.createRange();
      next.selectNodeContents(span);
      selection.addRange(next);
    }
    rememberSelection();
    sync();
  }

  function insertHtml(html) {
    restoreSelection();
    document.execCommand("insertHTML", false, html);
    rememberSelection();
    sync();
  }

  function insertTable() {
    const rowCount = clamp(rows, 1, 8);
    const columnCount = clamp(columns, 1, 8);
    const cell = '<td style="border:1px solid #c4b5fd;padding:6px 8px;vertical-align:top;"><br></td>';
    const row = `<tr>${cell.repeat(columnCount)}</tr>`;
    insertHtml(`<table style="width:100%;border-collapse:collapse;margin:8px 0;"><tbody>${row.repeat(rowCount)}</tbody></table><p><br></p>`);
    setTableOpen(false);
  }

  function editTable(action) {
    restoreSelection();
    const selection = window.getSelection();
    const anchor = selection?.anchorNode;
    const element = anchor?.nodeType === 1 ? anchor : anchor?.parentElement;
    const cell = element?.closest?.("td, th");
    if (!pageRef.current?.contains(cell)) return;
    if (!cell) return;
    const row = cell.parentElement;
    const table = cell.closest("table");
    if (action === "add-row") {
      const next = row.cloneNode(true);
      for (const item of next.cells) item.innerHTML = "<br>";
      row.after(next);
    } else if (action === "delete-row") {
      if (table.rows.length <= 1) table.remove();
      else row.remove();
    } else if (action === "add-column") {
      const index = cell.cellIndex;
      for (const tableRow of table.rows) {
        const created = document.createElement(tableRow.parentElement?.tagName === "THEAD" ? "th" : "td");
        created.setAttribute("style", "border:1px solid #c4b5fd;padding:6px 8px;vertical-align:top;");
        created.innerHTML = "<br>";
        const reference = tableRow.cells[index];
        if (reference) reference.after(created);
        else tableRow.appendChild(created);
      }
    } else if (action === "delete-column") {
      const index = cell.cellIndex;
      for (const tableRow of [...table.rows]) {
        tableRow.cells[index]?.remove();
      }
      if (![...table.rows].some((tableRow) => tableRow.cells.length)) table.remove();
    }
    sync();
  }

  function insertCompanyLogo() {
    if (!companyLogo) {
      onNotice?.("Add a company logo in Organization Settings, or choose Insert logo.");
      return;
    }
    insertHtml(logoImageHtml(companyLogo));
  }

  function chooseLogo(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      onNotice?.("Use a JPG, PNG, WEBP, or GIF logo.");
      return;
    }
    if (file.size > 1_500_000) {
      onNotice?.("Logo must be smaller than 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") insertHtml(logoImageHtml(reader.result));
    };
    reader.readAsDataURL(file);
  }

  async function chooseWord(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await onImport?.(file);
  }

  const commandState = typeof document !== "undefined" ? document.queryCommandState?.bind(document) : null;
  const bold = commandState?.("bold");
  const italic = commandState?.("italic");
  const underline = commandState?.("underline");

  return (
    <div className="overflow-hidden rounded-lg border border-theme-border bg-white">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-theme-border bg-[#F5F3FF] px-2.5 py-2">
        <ToolButton label="Bold" active={bold} onClick={() => command("bold")} className="font-bold">B</ToolButton>
        <ToolButton label="Italic" active={italic} onClick={() => command("italic")} className="italic">I</ToolButton>
        <ToolButton label="Underline" active={underline} onClick={() => command("underline")} className="underline">U</ToolButton>
        <select
          aria-label="Font"
          defaultValue=""
          onMouseDown={rememberSelection}
          onChange={(event) => {
            if (event.target.value) applyInline(`font-family:${event.target.value}, Arial, sans-serif`);
            event.target.value = "";
          }}
          className="h-8 rounded-md border border-theme-border bg-card px-2 text-sm text-foreground"
        >
          <option value="">Font</option>
          {FONTS.map((font) => (
            <option key={font} value={font}>{font}</option>
          ))}
        </select>
        <select
          aria-label="Font size"
          defaultValue=""
          onMouseDown={rememberSelection}
          onChange={(event) => {
            if (event.target.value) applyInline(`font-size:${event.target.value}pt`);
            event.target.value = "";
          }}
          className="h-8 rounded-md border border-theme-border bg-card px-2 text-sm text-foreground"
        >
          <option value="">Size</option>
          {FONT_SIZES.map((size) => (
            <option key={size} value={size}>{size}</option>
          ))}
        </select>
        <label className="inline-flex h-8 items-center gap-1 rounded-md border border-theme-border bg-card px-2 text-sm text-foreground" title="Text color">
          <span className="sr-only">Text color</span>
          <input
            type="color"
            aria-label="Text color"
            defaultValue="#2e1065"
            onMouseDown={rememberSelection}
            onChange={(event) => applyInline(`color:${event.target.value}`)}
            className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
          />
        </label>
        <ToolButton label="Align left" onClick={() => command("justifyLeft")}>Left</ToolButton>
        <ToolButton label="Align center" onClick={() => command("justifyCenter")}>Center</ToolButton>
        <ToolButton label="Align right" onClick={() => command("justifyRight")}>Right</ToolButton>
        <ToolButton label="Bulleted list" onClick={() => command("insertUnorderedList")}>Bullets</ToolButton>
        <ToolButton label="Numbered list" onClick={() => command("insertOrderedList")}>Numbered</ToolButton>
        <ToolButton label="Table options" onClick={() => setTableOpen((open) => !open)}>Table</ToolButton>
        <select
          aria-label="Insert placeholder"
          defaultValue=""
          onMouseDown={rememberSelection}
          onChange={(event) => {
            const token = event.target.value;
            event.target.value = "";
            if (token) insertHtml(token);
          }}
          className="h-8 max-w-[210px] rounded-md border border-theme-border bg-card px-2 text-sm text-foreground"
        >
          <option value="">Insert placeholder</option>
          {GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.tokens.map((token) => {
                const item = LETTER_PLACEHOLDERS.find((entry) => entry.token === `{{${token}}}`);
                if (!item) return null;
                return (
                  <option key={item.token} value={item.token}>
                    {item.label}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
        <ToolButton label="Insert company logo" onClick={insertCompanyLogo}>Company logo</ToolButton>
        <ToolButton label="Insert logo" onClick={() => logoRef.current?.click()}>Insert logo</ToolButton>
        <input ref={logoRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={chooseLogo} />
        <button
          type="button"
          onClick={() => wordRef.current?.click()}
          disabled={importing}
          className="inline-flex h-8 items-center rounded-md bg-primary px-2.5 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {importing ? "Importing…" : "Import Word Document"}
        </button>
        <input ref={wordRef} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" onChange={chooseWord} />
        <button type="button" onClick={onPreview} className={`${toolButton} font-medium text-primary`}>
          Full Preview
        </button>
      </div>
      {tableOpen ? (
        <div className="flex flex-wrap items-end gap-2 border-b border-theme-border bg-[#F5F3FF] px-2.5 py-2">
          <CountField label="Rows" value={rows} onChange={setRows} />
          <CountField label="Columns" value={columns} onChange={setColumns} />
          <ToolButton label="Insert table" onClick={insertTable}>Insert table</ToolButton>
          <ToolButton label="Add row" onClick={() => editTable("add-row")}>Add row</ToolButton>
          <ToolButton label="Delete row" onClick={() => editTable("delete-row")}>Delete row</ToolButton>
          <ToolButton label="Add column" onClick={() => editTable("add-column")}>Add column</ToolButton>
          <ToolButton label="Delete column" onClick={() => editTable("delete-column")}>Delete column</ToolButton>
        </div>
      ) : null}
      <div ref={pageRef} className="overflow-auto bg-[#F5F3FF] px-4 py-4">
        <div
          className={`${LETTER_SHEET_CLASS} mx-auto flex min-h-[1123px] w-[794px] flex-col bg-white text-[#2e1065] shadow-sm [&_h1]:mb-2 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_img]:max-w-full [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:my-2 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[#ddd6fe] [&_td]:p-2 [&_td]:align-top [&_th]:border [&_th]:border-[#ddd6fe] [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-5`}
          style={{ fontFamily: "Calibri, 'Segoe UI', Arial, sans-serif", fontSize: "12pt", lineHeight: 1.45 }}
        >
          <div
            ref={headerRef}
            data-letter-part="header"
            role="textbox"
            aria-multiline="true"
            aria-label="Letter header"
            contentEditable
            suppressContentEditableWarning
            onInput={sync}
            onMouseUp={rememberSelection}
            onKeyUp={rememberSelection}
            className="shrink-0 outline-none [&_img]:!mb-0 [&_p]:!mb-0"
          />
          <div
            ref={bodyRef}
            data-letter-part="body"
            role="textbox"
            aria-multiline="true"
            aria-label="Letter content"
            contentEditable
            suppressContentEditableWarning
            onInput={sync}
            onMouseUp={rememberSelection}
            onKeyUp={rememberSelection}
            className="min-h-0 flex-1 outline-none"
          />
          <div
            ref={footerRef}
            data-letter-part="footer"
            role="textbox"
            aria-multiline="true"
            aria-label="Letter footer"
            contentEditable
            suppressContentEditableWarning
            onInput={sync}
            onMouseUp={rememberSelection}
            onKeyUp={rememberSelection}
            className="mt-auto shrink-0 outline-none [&_img]:!mb-0 [&_p]:!mb-0"
          />
        </div>
      </div>
    </div>
  );
}

function ToolButton({ label, onClick, children, active = false, className = "" }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`${toolButton} ${active ? "border-primary text-primary" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

function CountField({ label, value, onChange }) {
  return (
    <label className="flex items-center gap-1.5 text-sm text-foreground">
      {label}
      <input
        type="number"
        min={1}
        max={8}
        value={value}
        onChange={(event) => onChange(clamp(event.target.value, 1, 8))}
        className="h-8 w-14 rounded-md border border-theme-border bg-card px-2 text-sm"
      />
    </label>
  );
}

function clamp(value, min, max) {
  const number = Math.round(Number(value) || min);
  return Math.min(max, Math.max(min, number));
}
