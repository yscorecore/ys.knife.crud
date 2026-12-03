import { FilterInfo, Operator, con, filter } from "ys.knife.query.js";

/** Both operators store the same relative expression; only query construction differs. */
export function isRelativeDateOperator(op: unknown): op is "in_relative_date" | "not_in_relative_date" {
  return op === "in_relative_date" || op === "not_in_relative_date";
}

export const RELATIVE_DATE_PRESETS = [
  { value: "today", label: "今天" },
  { value: "yesterday", label: "昨天" },
  { value: "recent_days", label: "最近 N 天" },
  { value: "this_week", label: "本周" },
  { value: "last_week", label: "上周" },
  { value: "this_month", label: "本月" },
  { value: "last_month", label: "上月" },
  { value: "this_year", label: "今年" },
  { value: "last_year", label: "去年" },
] as const;

export type RelativeDatePreset = (typeof RELATIVE_DATE_PRESETS)[number]["value"];
/** Serializable editing value; saved queries retain this expression, not dates. */
export type RelativeDateValue =
  | { preset: "recent_days"; days: number }
  | { preset: Exclude<RelativeDatePreset, "recent_days"> };

export function isRelativeDateValue(value: unknown): value is RelativeDateValue {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return RELATIVE_DATE_PRESETS.some((p) => p.value === v.preset)
    && (v.preset !== "recent_days"
      || (typeof v.days === "number" && Number.isSafeInteger(v.days) && v.days > 0));
}

/** Local-calendar boundaries, inclusive start / exclusive end. Never mutate now. */
export function resolveRelativeDateRange(value: unknown, now = new Date()): [string, string] | null {
  if (!isRelativeDateValue(value) || !Number.isFinite(now.getTime())) return null;
  const start = new Date(now.getTime());
  start.setHours(0, 0, 0, 0);
  const end = new Date(start.getTime());
  end.setDate(end.getDate() + 1);
  switch (value.preset) {
    case "today": break;
    case "yesterday":
      end.setTime(start.getTime());
      start.setDate(start.getDate() - 1);
      break;
    case "recent_days": start.setDate(start.getDate() - value.days + 1); break;
    case "this_week":
    case "last_week":
      start.setDate(start.getDate() - (start.getDay() + 6) % 7);
      if (value.preset === "last_week") start.setDate(start.getDate() - 7);
      end.setTime(start.getTime());
      end.setDate(end.getDate() + 7);
      break;
    case "this_month":
    case "last_month":
      start.setDate(1);
      if (value.preset === "last_month") start.setMonth(start.getMonth() - 1);
      end.setTime(start.getTime());
      end.setMonth(end.getMonth() + 1);
      break;
    case "this_year":
    case "last_year":
      start.setMonth(0, 1);
      if (value.preset === "last_year") start.setFullYear(start.getFullYear() - 1);
      end.setTime(start.getTime());
      end.setFullYear(end.getFullYear() + 1);
      break;
  }
  // Reject overflow and years not representable by the existing YYYY-MM-DD contract.
  if ([start, end].some((d) => !Number.isFinite(d.getTime()) || d.getFullYear() < 1 || d.getFullYear() > 9999)) return null;
  const format = (d: Date) => `${String(d.getFullYear()).padStart(4, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return [format(start), format(end)];
}

export function buildRelativeDateFilter(propertyPath: string, value: unknown, now = new Date(), exclude = false): FilterInfo | null {
  const range = resolveRelativeDateRange(value, now);
  if (!range) return null;
  if (exclude) {
    return FilterInfo.createOr(
      filter(propertyPath, Operator.LessThan, con(range[0])),
      filter(propertyPath, Operator.GreaterThanOrEqual, con(range[1])),
    );
  }
  return FilterInfo.createAnd(
    filter(propertyPath, Operator.GreaterThanOrEqual, con(range[0])),
    filter(propertyPath, Operator.LessThan, con(range[1])),
  );
}
