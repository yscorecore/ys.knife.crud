import { describe, expect, it } from "vitest";
import { formatColumnHeader, type Column } from "../meta";

describe("formatColumnHeader", () => {
  it("未声明 unit 时用 displayName", () => {
    const column: Column = { propertyPath: "price", displayName: "总价" };
    expect(formatColumnHeader(column)).toBe("总价");
  });

  it("displayName 缺省时回落到 propertyPath", () => {
    const column: Column = { propertyPath: "price" };
    expect(formatColumnHeader(column)).toBe("price");
  });

  it("声明 unit 时拼成「显示名(单位)」", () => {
    const column: Column = { propertyPath: "price", displayName: "总价", unit: "元" };
    expect(formatColumnHeader(column)).toBe("总价(元)");
  });

  it("unit 为空字符串或 null 时按未声明处理", () => {
    const base: Column = { propertyPath: "weight", displayName: "重量" };
    expect(formatColumnHeader({ ...base, unit: "" })).toBe("重量");
    expect(formatColumnHeader({ ...base, unit: null })).toBe("重量");
  });
});
