import { describe, expect, it } from "vitest";
import { con, filter, Operator } from "ys.knife.query.js";
import { inferColumnFieldType } from "../advancedFilter";

describe("advanced column sources", () => {
  it("prioritizes select options over enum and data type", () => {
    const column = {
      propertyPath: "status",
      dataTypeName: "string",
      enumOptionsSource: [{ label: "启用", value: 1 }],
      selectOptionsSource: [{ label: "待处理", filter: filter("status", Operator.Equals, con(0)) }],
    };
    expect(inferColumnFieldType(column)).toBe("select");
    expect(inferColumnFieldType({ ...column, selectOptionsSource: [] })).toBe("select");
    expect(inferColumnFieldType({ ...column, selectOptionsSource: undefined })).toBe("enum");
  });
});
