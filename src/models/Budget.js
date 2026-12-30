import mongoose from "mongoose";
import { budgetMonthKey, normalizeCategory } from "@/features/budget/carry";
import { EXPENSE_CATEGORIES } from "@/features/expenses/options";
import { Expense } from "@/models/Expense";

const SPENT_CACHE_TTL_MS = 30_000;

const MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];
const YEAR_KEY = /^\d{4}$/;

const budgetSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      enum: EXPENSE_CATEGORIES.map((item) => item.value),
    },
    amount: { type: Number, required: true, min: 0 },
    month: { type: String, required: true, enum: MONTHS },
    year: { type: String, required: true },
    description: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

budgetSchema.index({ category: 1, year: 1, month: 1 }, { unique: true });
budgetSchema.index({ year: -1, month: -1, createdAt: -1 });

if (mongoose.models.Budget) {
  mongoose.deleteModel("Budget");
}

export const Budget = mongoose.model("Budget", budgetSchema);

export function serializeBudget(doc, spent = 0) {
  const budget = doc.toObject ? doc.toObject() : doc;
  const amount = Number(budget.amount) || 0;
  const spentAmount = Number(spent) || 0;
  return {
    id: String(budget._id),
    category: budget.category || "",
    amount,
    month: budget.month || "",
    year: budget.year || "",
    description: budget.description || "",
    spent: spentAmount,
    remaining: amount - spentAmount,
    createdAt: budget.createdAt ? new Date(budget.createdAt).toISOString() : null,
    updatedAt: budget.updatedAt ? new Date(budget.updatedAt).toISOString() : null,
  };
}

export function parseBudgetInput(body) {
  const category = String(body?.category || "").trim().toLowerCase();
  const month = String(body?.month || "").trim();
  const year = String(body?.year || "").trim();
  const description = String(body?.description || "").trim();
  const amount = typeof body?.amount === "number" ? body.amount : Number(body?.amount);

  if (!EXPENSE_CATEGORIES.some((item) => item.value === category)) {
    throw Object.assign(new Error("Category is required"), { status: 400 });
  }
  if (!MONTHS.includes(month)) {
    throw Object.assign(new Error("Month is required"), { status: 400 });
  }
  if (!YEAR_KEY.test(year) || Number(year) < 1000 || Number(year) > 9999) {
    throw Object.assign(new Error("Year is required"), { status: 400 });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw Object.assign(new Error("Budget amount must be greater than 0"), { status: 400 });
  }
  if (description.length > 500) {
    throw Object.assign(new Error("Description must be 500 characters or fewer"), { status: 400 });
  }

  return { category, amount, month, year, description };
}

export async function assertUniqueBudget({ category, year, month, ignoreId }) {
  const query = { category, year, month };
  if (ignoreId) query._id = { $ne: ignoreId };
  const existing = await Budget.findOne(query).select("_id");
  if (existing) {
    throw Object.assign(new Error("A budget for this category and month already exists"), {
      status: 409,
    });
  }
}

function spentCacheStore() {
  if (!global.__technazBudgetSpentCache) {
    global.__technazBudgetSpentCache = { expiresAt: 0, data: null };
  }
  return global.__technazBudgetSpentCache;
}

export function invalidateSpentCache() {
  const store = spentCacheStore();
  store.expiresAt = 0;
  store.data = null;
}

export async function spentAmountForBudget(budget) {
  const category = normalizeCategory(budget.category);
  const monthKey = budgetMonthKey(budget.year, budget.month);
  if (!category || !monthKey) return 0;

  const rows = await Expense.aggregate([
    {
      $match: {
        category,
        date: { $gte: `${monthKey}-01`, $lte: `${monthKey}-31` },
      },
    },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  return Number(rows[0]?.total) || 0;
}

export async function spentByBudgetKey({ fresh = false } = {}) {
  const store = spentCacheStore();
  if (!fresh && store.data && Date.now() < store.expiresAt) {
    return store.data;
  }

  const rows = await Expense.aggregate([
    {
      $project: {
        category: {
          $toLower: {
            $trim: { input: { $ifNull: ["$category", ""] } },
          },
        },
        amount: { $ifNull: ["$amount", 0] },
        monthKey: { $substr: [{ $ifNull: ["$date", ""] }, 0, 7] },
      },
    },
    {
      $match: {
        category: { $ne: "" },
        monthKey: { $regex: /^\d{4}-\d{2}$/ },
      },
    },
    {
      $group: {
        _id: { category: "$category", month: "$monthKey" },
        total: { $sum: "$amount" },
      },
    },
  ]);
  const totals = new Map();
  for (const row of rows) {
    const category = normalizeCategory(row._id.category);
    const monthKey = budgetMonthKey(row._id.month.slice(0, 4), row._id.month.slice(5, 7));
    if (!category || !monthKey) continue;
    totals.set(`${category}|${monthKey}`, row.total);
  }
  store.data = totals;
  store.expiresAt = Date.now() + SPENT_CACHE_TTL_MS;
  return totals;
}

export function budgetSpentKey(budget) {
  const category = normalizeCategory(budget.category);
  const monthKey = budgetMonthKey(budget.year, budget.month);
  if (!category || !monthKey) return "";
  return `${category}|${monthKey}`;
}

export function duplicateBudgetError(error) {
  if (error?.code !== 11000) return error;
  return Object.assign(new Error("A budget for this category and month already exists"), {
    status: 409,
  });
}
