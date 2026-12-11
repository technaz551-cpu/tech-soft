import mongoose from "mongoose";
import { defaultLetterTemplate, LETTER_TYPES } from "@/features/letters/defaults";

const TYPES = LETTER_TYPES.map((item) => item.value);
const MAX_BODY = 800_000;

const letterTemplateSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, unique: true, enum: TYPES },
    body: { type: String, default: "", maxlength: MAX_BODY },
  },
  { timestamps: true },
);

if (mongoose.models.LetterTemplate) {
  mongoose.deleteModel("LetterTemplate");
}

export const LetterTemplate = mongoose.model("LetterTemplate", letterTemplateSchema);

export function serializeLetterTemplates(records) {
  const byType = new Map(records.map((record) => [record.type, record]));
  return LETTER_TYPES.map((item) => {
    const record = byType.get(item.value);
    return {
      type: item.value,
      label: item.label,
      body: record ? String(record.body || "") : defaultLetterTemplate(item.value),
      saved: Boolean(record),
    };
  });
}

export function parseLetterTemplateInput(body) {
  const type = String(body?.type || "");
  if (!TYPES.includes(type)) {
    throw Object.assign(new Error("Choose a letter template"), { status: 400 });
  }
  const text = typeof body?.body === "string" ? body.body.replace(/\r\n/g, "\n") : "";
  if (text.length > MAX_BODY) {
    throw Object.assign(new Error("Letter template must be 800,000 characters or fewer"), { status: 400 });
  }
  return { type, body: text };
}
