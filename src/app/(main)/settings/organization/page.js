"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useGetOrganizationQuery, useUpdateOrganizationMutation } from "@/features/organization/organizationApi";
import { CURRENCIES, DATE_FORMATS, ORGANIZATION_DEFAULTS } from "@/features/organization/types";
import { apiErrorMessage } from "@/lib/format";

const MAX_LOGO_BYTES = 1_500_000;
const fieldClassName =
  "w-full rounded-lg border border-theme-border bg-background px-3 py-2 text-sm text-foreground outline-none transition placeholder:text-muted/70 focus:border-primary focus:bg-card focus:ring-2 focus:ring-primary/30";

export default function OrganizationSettingsPage() {
  const { data, isLoading, isError, error } = useGetOrganizationQuery();
  const [updateOrganization, { isLoading: saving }] = useUpdateOrganizationMutation();
  const [form, setForm] = useState(null);
  const [logoError, setLogoError] = useState("");
  const [formError, setFormError] = useState("");
  const [message, setMessage] = useState("");
  const timeZones = useMemo(() => timeZoneOptions(form?.timeZone), [form?.timeZone]);

  useEffect(() => {
    if (!data || form) return;
    setForm(toForm(data));
  }, [data, form]);

  function updateField(field, value) {
    setMessage("");
    setForm((current) => ({ ...(current || toForm(data)), [field]: value }));
  }

  function handleLogo(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/^image\/(jpeg|jpg|png|webp|gif)$/.test(file.type)) {
      setLogoError("Use a JPG, PNG, WEBP, or GIF logo.");
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError("Logo must be smaller than 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateField("logo", typeof reader.result === "string" ? reader.result : "");
      setLogoError("");
    };
    reader.onerror = () => setLogoError("Could not read that logo.");
    reader.readAsDataURL(file);
  }

  async function save(event) {
    event.preventDefault();
    if (!form || logoError) return;
    setFormError("");
    setMessage("");
    try {
      const saved = await updateOrganization(form).unwrap();
      setForm(toForm(saved));
      setMessage("Organization settings saved.");
    } catch (failure) {
      setFormError(apiErrorMessage(failure, "Could not save organization settings"));
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[800px] flex-col gap-4">
      <header>
        <nav className="mb-2 flex items-center gap-1.5 text-sm text-muted" aria-label="Breadcrumb">
          <Link href="/dashboard" className="font-medium text-primary hover:text-primary-hover">
            Dashboard
          </Link>
          <ChevronIcon />
          <span>Settings</span>
          <ChevronIcon />
          <span className="text-foreground">Organization Settings</span>
        </nav>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Organization Settings</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted">
          Company details used across the workspace. Saved changes stay in place after a refresh.
        </p>
      </header>

      {isLoading ? <p className="text-sm text-muted">Loading organization settings…</p> : null}
      {isError ? (
        <p className="rounded-xl border border-absent/30 bg-card px-4 py-3 text-sm text-absent" role="alert">
          {apiErrorMessage(error, "Could not load organization settings")}
        </p>
      ) : null}

      {form ? (
        <form onSubmit={save} className="flex flex-col gap-3">
          <SettingsCard title="Company" description="Logo, name, and how people can reach the company.">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <LogoField
                  preview={form.logo}
                  error={logoError}
                  onChange={handleLogo}
                  onClear={() => {
                    updateField("logo", "");
                    setLogoError("");
                  }}
                />
              </div>
              <Field label="Company Name">
                <input
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  maxLength={120}
                  placeholder="Technaz"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Company Email">
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                  maxLength={160}
                  placeholder="hello@technaz.com"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Company Phone Number">
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(event) => updateField("phone", event.target.value)}
                  maxLength={40}
                  placeholder="03xx xxxxxxx"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Website URL">
                <input
                  type="text"
                  inputMode="url"
                  value={form.website}
                  onChange={(event) => updateField("website", event.target.value)}
                  maxLength={200}
                  placeholder="https://technaz.com"
                  className={fieldClassName}
                />
              </Field>
              <Field label="Company Address" className="md:col-span-2">
                <textarea
                  value={form.address}
                  onChange={(event) => updateField("address", event.target.value)}
                  rows={2}
                  maxLength={400}
                  placeholder="Street, city"
                  className={`${fieldClassName} resize-y`}
                />
              </Field>
              <Field label="Company Tagline" className="md:col-span-2">
                <input
                  value={form.tagline}
                  onChange={(event) => updateField("tagline", event.target.value)}
                  maxLength={160}
                  placeholder="A short line about the company"
                  className={fieldClassName}
                />
              </Field>
            </div>
          </SettingsCard>

          <SettingsCard title="Regional" description="Currency, time zone, and how dates are written.">
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Currency">
                <select
                  value={form.currency}
                  onChange={(event) => updateField("currency", event.target.value)}
                  className={fieldClassName}
                >
                  {CURRENCIES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Time Zone">
                <select
                  value={form.timeZone}
                  onChange={(event) => updateField("timeZone", event.target.value)}
                  className={fieldClassName}
                >
                  {timeZones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Date Format">
                <select
                  value={form.dateFormat}
                  onChange={(event) => updateField("dateFormat", event.target.value)}
                  className={fieldClassName}
                >
                  {DATE_FORMATS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </SettingsCard>

          {formError ? (
            <p className="rounded-xl border border-absent/30 bg-card px-4 py-3 text-sm text-absent" role="alert">
              {formError}
            </p>
          ) : null}
          {message ? <p className="text-sm font-medium text-success">{message}</p> : null}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving || Boolean(logoError)}
              className="rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save Changes"}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function toForm(record) {
  return {
    logo: record?.logo || "",
    name: record?.name || "",
    email: record?.email || "",
    phone: record?.phone || "",
    address: record?.address || "",
    website: record?.website || "",
    tagline: record?.tagline || "",
    currency: record?.currency || ORGANIZATION_DEFAULTS.currency,
    timeZone: record?.timeZone || ORGANIZATION_DEFAULTS.timeZone,
    dateFormat: record?.dateFormat || ORGANIZATION_DEFAULTS.dateFormat,
  };
}

function timeZoneOptions(selected) {
  const zones =
    typeof Intl !== "undefined" && typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : [ORGANIZATION_DEFAULTS.timeZone];
  const unique = zones.includes(ORGANIZATION_DEFAULTS.timeZone)
    ? zones
    : [ORGANIZATION_DEFAULTS.timeZone, ...zones];
  if (selected && !unique.includes(selected)) return [selected, ...unique];
  return unique;
}

function SettingsCard({ title, description, children }) {
  return (
    <section className="overflow-hidden rounded-xl border border-theme-border bg-card shadow-sm">
      <div className="bg-[#F5F3FF] px-4 py-2.5">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="text-sm text-muted">{description}</p>
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function LogoField({ preview, onChange, onClear, error }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-foreground">Company Logo</span>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-theme-border bg-background">
          {preview ? (
            <img src={preview} alt="Company logo preview" className="h-full w-full object-contain" />
          ) : (
            <span className="text-xs text-muted">Logo</span>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover">
              {preview ? "Change logo" : "Upload logo"}
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only" onChange={onChange} />
            </label>
            {preview ? (
              <button
                type="button"
                onClick={onClear}
                className="rounded-xl border border-theme-border bg-card px-4 py-2 text-sm font-medium text-foreground transition hover:bg-sidebar"
              >
                Remove
              </button>
            ) : null}
          </div>
          <p className="text-xs text-muted">JPG, PNG, WEBP, or GIF. Maximum 1.5 MB.</p>
          {error ? <p className="text-xs text-absent">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}

function Field({ label, className = "", children }) {
  return (
    <label className={`flex flex-col gap-1.5 ${className}`}>
      <span className="text-sm font-medium text-foreground">{label}</span>
      {children}
    </label>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="m9 6 6 6-6 6" />
    </svg>
  );
}
