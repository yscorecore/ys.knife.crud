import { afterEach, describe, expect, it, vi } from "vitest";
import { useAdvancedFilter } from "../advancedFilter/advancedFilter";
import { Operator, type AdvancedCondition, type AdvancedConditionGroup } from "@ys-knife-crud/core";

afterEach(() => vi.useRealTimers());
describe("advanced relative date queries", () => {
  it("recalculates reads and restored JSON presets across midnight without editing", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 3, 23, 59));
    const api = useAdvancedFilter({ columns: [{ propertyPath: "createdAt", dataTypeName: "date" }] });
    const row = api.rootGroup.value.children[0] as AdvancedCondition;
    api.changeOperator(row.id, "in_relative_date");
    const saved: AdvancedConditionGroup = JSON.parse(JSON.stringify(api.rootGroup.value));
    expect(api.filter.value.toString()).toContain('"2026-11-27"');
    vi.setSystemTime(new Date(2026, 11, 4, 0, 1));
    expect(api.filter.value.toString()).toContain('"2026-11-28"');
    expect(api.buildFilter().toString()).toContain('"2026-12-05"');
    api.rootGroup.value = JSON.parse(JSON.stringify(saved));
    expect(api.filter.value.toString()).toContain('"2026-11-28"');
    expect(saved.children[0]).toMatchObject({ value: { preset: "recent_days", days: 7 } });
  });
  it("keeps both date bounds grouped under OR and skips invalid values", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 3));
    const api = useAdvancedFilter({ columns: [{ propertyPath: "createdAt", dataTypeName: "date" }] });
    api.rootGroup.value = { id: "root", combinator: "or", children: [
      { id: "a", propertyPath: "createdAt", op: "in_relative_date", value: { preset: "today" } },
      { id: "b", propertyPath: "createdAt", op: Operator.Equals, value: "2025-01-01" },
    ] };
    const result = JSON.parse(JSON.stringify(api.buildFilter()));
    expect(result.items[0].items.map((item: { op: string }) => item.op)).toEqual([">=", "<"]);
    expect(api.buildFilter().toString()).toContain(" or ");
    const row = api.rootGroup.value.children[0] as AdvancedCondition;
    row.value = { preset: "recent_days", days: 1.5 };
    expect(api.isConditionEmpty(row)).toBe(true);
    expect(api.buildFilter().toString()).toBe('createdAt == "2025-01-01"');
    api.changeOperator(row.id, "is_null");
    expect(api.isConditionEmpty(row)).toBe(false);
    expect(row.value).toBeNull();
    api.reset();
    expect(api.buildFilter().isEmpty()).toBe(true);
  });
});
