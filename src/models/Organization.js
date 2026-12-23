import mongoose from "mongoose";
import { DEFAULT_WEEKLY_OFF_DAYS, normalizeWeeklyOffDays } from "@/features/attendance/weeklyOff";
import { CURRENCIES, DATE_FORMATS, ORGANIZATION_DEFAULTS } from "@/features/organization/types";

const IMAGE_PREFIX = /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i;
const MAX_IMAGE_LENGTH = 2_000_000;
const CURRENCY_VALUES = CURRENCIES.map((item) => item.value);
const DATE_FORMAT_VALUES = DATE_FORMATS.map((item) => item.value);

const organizationSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    logo: { type: String, default: "" },
    name: { type: String, default: "", trim: true, maxlength: 120 },
    email: { type: String, default: "", trim: true, lowercase: true, maxlength: 160 },
    phone: { type: String, default: "", trim: true, maxlength: 40 },
    address: { type: String, default: "", trim: true, maxlength: 400 },
    website: { type: String, default: "", trim: true, maxlength: 200 },
    tagline: { type: String, default: "", trim: true, maxlength: 160 },
    currency: { type: String, default: ORGANIZATION_DEFAULTS.currency, enum: CURRENCY_VALUES },
    timeZone: { type: String, default: ORGANIZATION_DEFAULTS.timeZone, trim: true },
    dateFormat: { type: String, default: ORGANIZATION_DEFAULTS.dateFormat, enum: DATE_FORMAT_VALUES },
    weeklyOffDays: {
      type: [Number],
      default: () => [...DEFAULT_WEEKLY_OFF_DAYS],
    },
  },
  { timestamps: true },
);

if (mongoose.models.Organization) {
  mongoose.deleteModel("Organization");
}

export const Organization = mongoose.model("Organization", organizationSchema);

export function emptyOrganization() {
  return { id: "", ...ORGANIZATION_DEFAULTS };
}

export function serializeOrganization(doc) {
  const record = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(record._id),
    logo: record.logo || "",
    name: record.name || "",
    email: record.email || "",
    phone: record.phone || "",
    address: record.address || "",
    website: record.website || "",
    tagline: record.tagline || "",
    currency: record.currency || ORGANIZATION_DEFAULTS.currency,
    timeZone: record.timeZone || ORGANIZATION_DEFAULTS.timeZone,
    dateFormat: record.dateFormat || ORGANIZATION_DEFAULTS.dateFormat,
    weeklyOffDays: normalizeWeeklyOffDays(record.weeklyOffDays),
  };
}

export async function loadWeeklyOffDays() {
  const record = await Organization.findOne({ key: "default" }).select("weeklyOffDays").lean();
  return normalizeWeeklyOffDays(record?.weeklyOffDays);
}

export function parseOrganizationInput(body) {
  const name = String(body?.name || "").trim();
  const email = String(body?.email || "").trim().toLowerCase();
  const phone = String(body?.phone || "").trim();
  const address = String(body?.address || "").trim();
  const tagline = String(body?.tagline || "").trim();
  const currency = String(body?.currency || ORGANIZATION_DEFAULTS.currency).trim().toUpperCase();
  const timeZone = String(body?.timeZone || ORGANIZATION_DEFAULTS.timeZone).trim();
  const dateFormat = String(body?.dateFormat || ORGANIZATION_DEFAULTS.dateFormat).trim();

  if (name.length > 120) {
    throw Object.assign(new Error("Company name must be 120 characters or fewer"), { status: 400 });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw Object.assign(new Error("Company email must be a valid email"), { status: 400 });
  }
  if (email.length > 160) {
    throw Object.assign(new Error("Company email must be 160 characters or fewer"), { status: 400 });
  }
  if (phone.length > 40) {
    throw Object.assign(new Error("Company phone number must be 40 characters or fewer"), { status: 400 });
  }
  if (address.length > 400) {
    throw Object.assign(new Error("Company address must be 400 characters or fewer"), { status: 400 });
  }
  if (tagline.length > 160) {
    throw Object.assign(new Error("Company tagline must be 160 characters or fewer"), { status: 400 });
  }
  if (!CURRENCY_VALUES.includes(currency)) {
    throw Object.assign(new Error("Currency is not supported"), { status: 400 });
  }
  if (!isTimeZone(timeZone)) {
    throw Object.assign(new Error("Time zone is not supported"), { status: 400 });
  }
  if (!DATE_FORMAT_VALUES.includes(dateFormat)) {
    throw Object.assign(new Error("Date format is not supported"), { status: 400 });
  }

  return {
    logo: parseLogo(body?.logo),
    name,
    email,
    phone,
    address,
    website: parseWebsite(body?.website),
    tagline,
    currency,
    timeZone,
    dateFormat,
  };
}

function parseLogo(value) {
  const image = typeof value === "string" ? value.trim() : "";
  if (!image) return "";
  if (!IMAGE_PREFIX.test(image) || image.length > MAX_IMAGE_LENGTH) {
    throw Object.assign(new Error("Company logo must be a JPG, PNG, WEBP, or GIF under 1.5 MB"), { status: 400 });
  }
  return image;
}

function parseWebsite(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const website = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(website);
  } catch {
    throw Object.assign(new Error("Website URL must be a valid address"), { status: 400 });
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw Object.assign(new Error("Website URL must start with http or https"), { status: 400 });
  }
  if (!url.hostname || !url.hostname.includes(".")) {
    throw Object.assign(new Error("Website URL must be a valid address"), { status: 400 });
  }
  if (website.length > 200) {
    throw Object.assign(new Error("Website URL must be 200 characters or fewer"), { status: 400 });
  }
  return website;
}

function isTimeZone(value) {
  if (!value || value.length > 80) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
