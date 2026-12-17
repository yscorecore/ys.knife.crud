import { describe, expect, it } from "vitest";
import { buildOrderByInfo } from "../sort";

describe("buildOrderByInfo", () => {
  it("空数组 / null / 全空字段时返回 undefined（回落页面固定 orderBy）", () => {
    expect(buildOrderByInfo([])).toBeUndefined();
    expect(buildOrderByInfo(null)).toBeUndefined();
    expect(buildOrderByInfo([{ propertyPath: "" }])).toBeUndefined();
  });

  it("单字段：升序与降序序列化正确", () => {
    expect(buildOrderByInfo([{ propertyPath: "name" }])?.toString()).toBe("name.asc()");
    expect(
      buildOrderByInfo([{ propertyPath: "age", descending: true }])?.toString(),
    ).toBe("age.desc()");
  });

  it("多字段按数组顺序保留优先级", () => {
    const info = buildOrderByInfo([
      { propertyPath: "name" },
      { propertyPath: "age", descending: true },
      { propertyPath: "" },
    ]);
    expect(info?.toString()).toBe("name.asc(),age.desc()");
    expect(info?.items).toHaveLength(2);
  });
});
