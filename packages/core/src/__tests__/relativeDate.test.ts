import { describe, expect, it } from "vitest";
import { buildRelativeDateFilter, resolveRelativeDateRange } from "../relativeDate";
import { FIELD_TYPE_OPERATORS, OPERATOR_LABELS, defaultOperatorForType } from "../advancedFilter";
import { Operator } from "ys.knife.query.js";

describe("relative calendar dates", () => {
  const now = new Date(2026, 11, 3, 15, 45);
  it.each([
    ["today", "2026-12-03", "2026-12-04"],
    ["yesterday", "2026-12-02", "2026-12-03"],
    ["this_week", "2026-11-30", "2026-12-07"],
    ["last_week", "2026-11-23", "2026-11-30"],
    ["this_month", "2026-12-01", "2027-01-01"],
    ["last_month", "2026-11-01", "2026-12-01"],
    ["this_year", "2026-01-01", "2027-01-01"],
    ["last_year", "2025-01-01", "2026-01-01"],
  ])("resolves %s as a complete local period", (preset, start, end) => {
    expect(resolveRelativeDateRange({ preset }, now)).toEqual([start, end]);
    expect(now.getHours()).toBe(15);
  });
  it.each([[1, "2026-12-03"], [7, "2026-11-27"], [30, "2026-11-04"]])(
    "includes today in the most recent %s days", (days, start) => {
      expect(resolveRelativeDateRange({ preset: "recent_days", days }, now)).toEqual([start, "2026-12-04"]);
    },
  );
  it("handles leap days, year boundaries, and Monday/Sunday weeks", () => {
    expect(resolveRelativeDateRange({ preset: "last_month" }, new Date(2024, 2, 31))).toEqual(["2024-02-01", "2024-03-01"]);
    expect(resolveRelativeDateRange({ preset: "yesterday" }, new Date(2024, 2, 1))).toEqual(["2024-02-29", "2024-03-01"]);
    expect(resolveRelativeDateRange({ preset: "last_month" }, new Date(2026, 0, 1))).toEqual(["2025-12-01", "2026-01-01"]);
    for (const day of [7, 13]) {
      expect(resolveRelativeDateRange({ preset: "this_week" }, new Date(2026, 11, day))).toEqual(["2026-12-07", "2026-12-14"]);
    }
    expect(resolveRelativeDateRange({ preset: "recent_days", days: 7 }, new Date(2026, 0, 2))).toEqual(["2025-12-27", "2026-01-03"]);
  });
  it.each([null, undefined, {}, { preset: "unknown" }, ...[0, -1, 1.5, null, "7", NaN, Infinity, Number.MAX_SAFE_INTEGER].map(days => ({ preset: "recent_days", days }))])(
    "rejects invalid or unrepresentable values %j", (value) => {
      expect(resolveRelativeDateRange(value, now)).toBeNull();
      expect(buildRelativeDateFilter("createdAt", value, now)).toBeNull();
    },
  );
  it("builds an inclusive start and exclusive end", () => {
    expect(buildRelativeDateFilter("createdAt", { preset: "today" }, now)?.toString())
      .toBe('(createdAt >= "2026-12-03") and (createdAt < "2026-12-04")');
  });
  it("excludes the range with OR, including the exclusive end", () => {
    expect(buildRelativeDateFilter("createdAt", { preset: "today" }, now, true)?.toString())
      .toBe('(createdAt < "2026-12-03") or (createdAt >= "2026-12-04")');
  });
  it("only offers the operator for dates and preserves the default", () => {
    expect(defaultOperatorForType("date")).toBe(Operator.Equals);
    for (const [type, operators] of Object.entries(FIELD_TYPE_OPERATORS)) {
      expect(operators.includes("in_relative_date")).toBe(type === "date");
      expect(operators.includes("not_in_relative_date")).toBe(type === "date");
    }
    const index = FIELD_TYPE_OPERATORS.date.indexOf("is_null");
    expect(FIELD_TYPE_OPERATORS.date.slice(index - 2, index))
      .toEqual(["in_relative_date", "not_in_relative_date"]);
    expect(OPERATOR_LABELS.in_relative_date).toBe("在指定范围内");
    expect(OPERATOR_LABELS.not_in_relative_date).toBe("不在指定范围内");
  });
});
