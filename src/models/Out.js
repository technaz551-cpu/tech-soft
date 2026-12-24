import mongoose from "mongoose";
import { INCOME_CURRENCIES, INCOME_CURRENCY_DEFAULT, normalizeIncomeCurrency } from "@/features/income/currencies";
import { computeOutShares, roundMoney } from "@/features/out/shares";

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

const outSchema = new mongoose.Schema(
  {
    date: { type: String, required: true },
    earn: { type: Number, required: true, min: 0 },
    budget: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: INCOME_CURRENCIES, default: INCOME_CURRENCY_DEFAULT },
    directorIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "Director" }],
      default: [],
    },
  },
  { timestamps: true },
);

outSchema.index({ date: -1, createdAt: -1 });

if (mongoose.models.Out) {
  mongoose.deleteModel("Out");
}

export const Out = mongoose.model("Out", outSchema);

export function serializeOut(doc, directorsById = new Map()) {
  const record = doc.toObject ? doc.toObject() : doc;
  const ids = (record.directorIds || []).map((id) => String(id));
  const earn = moneyAmount(record.earn);
  const budget = moneyAmount(record.budget);
  const selected = ids.map((id) => {
    const director = directorsById.get(id);
    return {
      id,
      fullName: director?.fullName || "Director",
      percentage: director?.percentage ?? 0,
    };
  });
  const shares = computeOutShares(earn, budget, selected);

  return {
    id: String(record._id),
    date: record.date || "",
    earn,
    budget,
    currency: normalizeIncomeCurrency(record.currency),
    directorIds: ids,
    divide: shares.lines,
    totalPercentage: shares.totalPercentage,
    extraEarn: shares.extraEarn,
    extraBudget: shares.extraBudget,
    extraPercentage: shares.extraPercentage,
    createdAt: record.createdAt ? new Date(record.createdAt).toISOString() : null,
    updatedAt: record.updatedAt ? new Date(record.updatedAt).toISOString() : null,
  };
}

export function assertDirectorPercentageCap(directors) {
  const total = roundMoney(
    directors.reduce((sum, director) => sum + (Number(director.percentage) || 0), 0),
  );
  if (total > 100) {
    throw Object.assign(
      new Error("Selected directors exceed 100% combined ownership"),
      { status: 400 },
    );
  }
}

function moneyAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

function parseMoney(value, label) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    throw Object.assign(new Error(`${label} is required`), { status: 400 });
  }
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount < 0) {
    throw Object.assign(new Error(`${label} must be zero or greater`), { status: 400 });
  }
  return Math.round(amount * 100) / 100;
}

function parseDate(value) {
  const date = String(value || "").trim();
  if (!DATE_KEY.test(date)) {
    throw Object.assign(new Error("Date must be YYYY-MM-DD"), { status: 400 });
  }
  return date;
}

export function parseDirectorIds(value) {
  if (!Array.isArray(value)) {
    throw Object.assign(new Error("Select at least one director to divide"), { status: 400 });
  }
  const ids = [...new Set(value.map((item) => String(item || "").trim()).filter(Boolean))];
  if (ids.length === 0) {
    throw Object.assign(new Error("Select at least one director to divide"), { status: 400 });
  }
  const invalid = ids.filter((id) => !mongoose.Types.ObjectId.isValid(id));
  if (invalid.length > 0) {
    throw Object.assign(new Error("One or more directors are invalid"), { status: 400 });
  }
  return ids;
}

export function parseOutInput(body) {
  return {
    date: parseDate(body?.date),
    earn: parseMoney(body?.earn, "Earn"),
    budget: parseMoney(body?.budget, "Budget"),
    currency: normalizeIncomeCurrency(body?.currency),
    directorIds: parseDirectorIds(body?.directorIds),
  };
}