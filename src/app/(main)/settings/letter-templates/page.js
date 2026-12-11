"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { previewLetterValues, letterTitle } from "@/features/employees/employeeLetter";
import { useGetEmployeesQuery } from "@/features/employees/employeesApi";
import { defaultLetterTemplate, LETTER_TYPES } from "@/features/letters/defaults";
import LetterEditor from "@/features/letters/LetterEditor";
import { useGetLetterTemplatesQuery, useUpdateLetterTemplateMutation } from "@/features/letters/letterTemplatesApi";
import { fillLetterHtml, letterDocumentHtml, sanitizeLetterHtml, templateToEditorHtml } from "@/features/letters/templateHtml";
import { useGetOrganizationQuery } from "@/features/organization/organizationApi";
import { apiErrorMessage } from "@/lib/format";

export default function LetterTemplatesPage() {
  const { data, isLoading, isError, error } = useGetLetterTemplatesQuery();
  const { data: employees = [] } = useGetEmployeesQuery();
  const { data: organization } = useGetOrganizationQuery();
  const [updateTemplate, { isLoading: saving }] = useUpdateLetterTemplateMutation();
  const [bodies, setBodies] = useState(null);
  const [active, setActive] = useState(LETTER_TYPES[0].value);
  const [revision, setRevision] = useState(0);
  const [importing, setImporting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewEmployeeId, setPreviewEmployeeId] = useState("");
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!data?.templates || bodies) return;
    setBodies(Object.fromEntries(data.templates.map((item) => [item.type, item.body])));
  }, [data, bodies]);

  function updateBody(value) {
    setMessage("");
    setBodies((current) => ({ ...(current || {}), [active]: value }));
  }

  async function importWord(file) {
    const name = file?.name?.toLowerCase() || "";
    if (!name.endsWith(".docx")) {
      setFormError("Choose a .docx Word document.");
      setMessage("");
      return;
    }
    setImporting(true);
    setFormError("");
    setMessage("");
    try {
      const { importDocx } = await import("@/features/letters/docxImport");
      const html = await importDocx(await file.arrayBuffer());
      setBodies((current) => ({ ...(current || {}), [active]: html }));
      setRevision((value) => value + 1);
      setMessage("Word document imported. Review the header, letter, and footer, then save.");
    } catch (failure) {
      setFormError(failure instanceof Error ? failure.message : "Could not import that Word document.");
    } finally {
      setImporting(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (!bodies) return;
    setFormError("");
    setMessage("");
    try {
      const body = sanitizeLetterHtml(templateToEditorHtml(bodies[active] ?? ""));
      const saved = await updateTemplate({ type: active, body }).unwrap();
      const savedBody = saved.templates.find((item) => item.type === active)?.body ?? "";
      setBodies((current) => ({ ...(current || {}), [active]: savedBody }));
      setRevision((value) => value + 1);
      setMessage("Letter template saved.");
    } catch (failure) {
      setFormError(apiErrorMessage(failure, "Could not save the letter template"));
    }
  }

  function restoreDefault() {
    updateBody(defaultLetterTemplate(active));
    setRevision((value) => value + 1);
  }

  const activeLabel = LETTER_TYPES.find((item) => item.value === active)?.label || "Letter";
  const previewEmployee = employees.find((item) => item.id === previewEmployeeId) || null;

  return (
    <div className="mx-auto flex w-full max-w-[980px] flex-col gap-4">
      <header>
        <nav className="mb-2 flex items-center gap-1.5 text-sm text-muted" aria-label="Breadcrumb">
          <Link href="/dashboard" className="font-medium text-primary hover:text-primary-hover">
            Dashboard
          </Link>
          <ChevronIcon />
          <span>Settings</span>
          <ChevronIcon />
          <span className="text-foreground">Letter Templates</span>
        </nav>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Letter Templates</h1>
        <p className="mt-1 text-sm text-muted">
          Import a Word document or edit the letter on the page. Fonts, colors, tables, the logo, header, and footer are saved with the template, and the PDF is generated from that letter. A blank employee field stays blank.
        </p>
      </header>

      {isLoading ? <p className="text-sm text-muted">Loading letter templates…</p> : null}
      {isError ? (
        <p className="rounded-xl border border-absent/30 bg-card px-4 py-3 text-sm text-absent" role="alert">
          {apiErrorMessage(error, "Could not load letter templates")}
        </p>
      ) : null}

      {bodies ? (
        <form onSubmit={save} className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Letter templates">
            {LETTER_TYPES.map((item) => {
              const selected = item.value === active;
              return (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActive(item.value);
                    setMessage("");
                    setFormError("");
                    setPreviewOpen(false);
                  }}
                  className={
                    selected
                      ? "rounded-full bg-primary px-3 py-1.5 text-sm font-medium text-white"
                      : "rounded-full border border-theme-border bg-card px-3 py-1.5 text-sm font-medium text-foreground hover:bg-[#F5F3FF]"
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
            <div className="bg-[#F5F3FF] px-4 py-2.5">
              <h2 className="text-base font-semibold text-foreground">{activeLabel}</h2>
              <p className="text-sm text-muted">
                Click the header, letter, or footer and type. Use {"{{signature}}"} where the signature line should appear.
              </p>
            </div>
            <LetterEditor
              key={`${active}-${revision}`}
              initialHtml={templateToEditorHtml(bodies[active] || "")}
              companyLogo={organization?.logo || ""}
              onChange={updateBody}
              onImport={importWord}
              importing={importing}
              onPreview={() => setPreviewOpen(true)}
              onNotice={setFormError}
            />
          </section>

          {formError ? (
            <p className="rounded-xl border border-absent/30 bg-card px-4 py-3 text-sm text-absent" role="alert">
              {formError}
            </p>
          ) : null}
          {message ? <p className="text-sm font-medium text-success">{message}</p> : null}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={restoreDefault}
              className="rounded-xl border border-theme-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-[#F5F3FF]"
            >
              Restore default
            </button>
            <button
              type="submit"
              disabled={saving || importing}
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      ) : null}

      {previewOpen && bodies ? (
        <FullPreview
          title={letterTitle(active)}
          employees={employees}
          employeeId={previewEmployeeId}
          onEmployee={setPreviewEmployeeId}
          paper={previewPaper({
            body: bodies[active],
            employee: previewEmployee,
            organization,
            title: letterTitle(active),
          })}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </div>
  );
}

function previewPaper({ body, employee, organization }) {
  const preview = previewLetterValues(employee, organization);
  const filled = fillLetterHtml(templateToEditorHtml(body || ""), preview.values);
  return letterDocumentHtml(filled);
}

function FullPreview({ title, employees, employeeId, onEmployee, paper, onClose }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close preview" className="absolute inset-0 bg-foreground/40" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-labelledby="letter-preview-title" className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-theme-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F5F3FF] px-5 py-4">
          <div>
            <h2 id="letter-preview-title" className="text-lg font-semibold text-foreground">Full Preview</h2>
            <p className="text-sm text-muted">{title}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-foreground">
              <span>Employee</span>
              <select
                value={employeeId}
                onChange={(event) => onEmployee(event.target.value)}
                className="h-9 rounded-lg border border-theme-border bg-card px-2 text-sm text-foreground"
              >
                <option value="">Blank employee fields</option>
                {employees.map((item) => (
                  <option key={item.id} value={item.id}>{item.fullName}</option>
                ))}
              </select>
            </label>
            <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-theme-border bg-card text-lg text-foreground hover:bg-white">
              ×
            </button>
          </div>
        </div>
        <div className="overflow-auto bg-[#F5F3FF] p-4">
          <div className="mx-auto w-full max-w-[794px] overflow-hidden rounded-md bg-white shadow-sm" dangerouslySetInnerHTML={{ __html: paper }} />
        </div>
      </div>
    </div>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
    </svg>
  );
}
