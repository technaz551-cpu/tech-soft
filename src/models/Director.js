import mongoose from "mongoose";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const GENDERS = ["male", "female", "other"];

const directorSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    fatherName: { type: String, default: "", trim: true },
    cnicNumber: { type: String, default: "", trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    phone: { type: String, default: "", trim: true },
    gender: { type: String, enum: ["", "male", "female", "other"], default: "" },
    dateOfBirth: { type: String, default: "" },
    percentage: { type: Number, default: 0, min: 0, max: 100 },
  },
  { timestamps: true },
);

if (mongoose.models.Director) {
  mongoose.deleteModel("Director");
}

export const Director = mongoose.model("Director", directorSchema);

export function serializeDirector(doc) {
  const director = doc.toObject ? doc.toObject() : doc;
  return {
    id: String(director._id),
    fullName: director.fullName,
    fatherName: director.fatherName || "",
    cnicNumber: director.cnicNumber || "",
    email: director.email,
    phone: director.phone || "",
    gender: director.gender || "",
    dateOfBirth: director.dateOfBirth || "",
    percentage: percentageAmount(director.percentage),
    createdAt: director.createdAt
      ? new Date(director.createdAt).toISOString()
      : null,
    updatedAt: director.updatedAt
      ? new Date(director.updatedAt).toISOString()
      : null,
  };
}

function percentageAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100) / 100;
}

function parseDate(value, label) {
  const date = String(value || "").trim();
  if (date && !DATE_KEY.test(date)) {
    throw Object.assign(new Error(`${label} must be YYYY-MM-DD`), { status: 400 });
  }
  return date;
}

function parsePercentage(value) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    throw Object.assign(new Error("Percentage is required"), { status: 400 });
  }
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0 || amount > 100) {
    throw Object.assign(new Error("Percentage must be between 0 and 100"), { status: 400 });
  }
  return Math.round(amount * 100) / 100;
}

export function parseDirectorInput(body) {
  const fullName = String(body?.fullName || "").trim();
  const fatherName = String(body?.fatherName || "").trim();
  const cnicNumber = String(body?.cnicNumber || "").trim();
  const email = String(body?.email || "").trim().toLowerCase();
  const phone = String(body?.phone || "").trim();
  const gender = String(body?.gender || "").trim().toLowerCase();
  const percentage = parsePercentage(body?.percentage);

  if (!fullName) {
    throw Object.assign(new Error("Full name is required"), { status: 400 });
  }
  if (fatherName.length > 120) {
    throw Object.assign(new Error("Father name must be 120 characters or fewer"), { status: 400 });
  }
  if (cnicNumber.length > 20) {
    throw Object.assign(new Error("CNIC must be 20 characters or fewer"), { status: 400 });
  }
  if (!email.includes("@")) {
    throw Object.assign(new Error("A valid email is required"), { status: 400 });
  }
  if (gender && !GENDERS.includes(gender)) {
    throw Object.assign(new Error("Gender must be male, female, or other"), { status: 400 });
  }

  return {
    fullName,
    fatherName,
    cnicNumber,
    email,
    phone,
    gender,
    dateOfBirth: parseDate(body?.dateOfBirth, "Date of birth"),
    percentage,
  };
}