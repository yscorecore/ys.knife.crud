import { describe, expect, it } from "vitest";
import { con, filter, Operator } from "ys.knife.query.js";
import { enumSelectDefault, enumSelectMultiple, enumSelectOptions } from "../enumSelect";

const options = [
  { label: "启用", value: true },
  { label: "禁用", value: false },
];

describe("enum select filters", () => {
  it("maps boolean values and preserves false as a default", () => {
    expect(enumSelectDefault(options, false, false)).toBe(1);
    expect(enumSelectDefault(options, [false, true], true)).toEqual([1, 0]);
    expect(enumSelectDefault(options, null, false)).toBeNull();
    expect(enumSelectOptions(options, "enabled")[1]?.filter)
      .toEqual(filter("enabled", Operator.Equals, con(false as unknown as string)));
  });

  it("uses Equals for one selection and In for multiple selections", () => {
    const items = [{ label: "一", value: 1 }, { label: "二", value: 2 }];
    expect(enumSelectMultiple(items, "status", [])).toBeNull();
    expect(enumSelectMultiple(items, "status", [0])).toEqual(filter("status", Operator.Equals, con(1)));
    expect(enumSelectMultiple(items, "status", [0, 1])).toEqual(filter("status", Operator.In, con([1, 2])));
  });
});
