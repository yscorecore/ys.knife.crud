import { describe, expect, it, vi } from "vitest";
import {
  constMetaFunc,
  formatCellValue,
  getValueByPath,
  patchColumns,
  patchMetaFunc,
  type Column,
  type Meta,
} from "../meta";

const meta: Meta = {
  displayName: "用户列表",
  description: null,
  columns: [
    { propertyPath: "id", displayName: "ID" },
    { propertyPath: "status", displayName: "状态" },
    { propertyPath: "secret", displayName: "隐藏列" },
  ],
};

describe("formatCellValue", () => {
  it("列未声明 formatter 时取原值，null/undefined 归一为 null", () => {
    const column: Column = { propertyPath: "name" };
    expect(formatCellValue(column, { name: "Alice" })).toBe("Alice");
    expect(formatCellValue(column, { name: null })).toBeNull();
    expect(formatCellValue(column, {})).toBeNull();
  });

  it("列声明 formatter 时用其返回值，并传入 row / value / column", () => {
    const column: Column = {
      propertyPath: "status",
      formatter: (row, value, col) =>
        `${(row as { status: number }).status}|${value}|${col.propertyPath}`,
    };
    expect(formatCellValue(column, { status: 3 })).toBe("3|3|status");
  });

  it("嵌套 propertyPath（导航属性）正确深入取值", () => {
    const column: Column = { propertyPath: "stockOut.orgCode" };
    const row = { stockOut: { orgCode: "46020201", date: "2026-07-05" } };
    expect(formatCellValue(column, row)).toBe("46020201");
  });

  it("嵌套路径 + formatter：value 参数是深入取到的正确值", () => {
    const column: Column = {
      propertyPath: "stockOut.isNutritious",
      formatter: (_row, value) => (value ? "是" : "否"),
    };
    const row = { stockOut: { isNutritious: true } };
    expect(formatCellValue(column, row)).toBe("是");
    const row2 = { stockOut: { isNutritious: false } };
    expect(formatCellValue(column, row2)).toBe("否");
  });

  it("嵌套父对象为 null 时返回 null（不抛错）", () => {
    const column: Column = { propertyPath: "stockOut.orgCode" };
    expect(formatCellValue(column, { stockOut: null })).toBeNull();
    expect(formatCellValue(column, {})).toBeNull();
    expect(formatCellValue(column, { stockOut: {} })).toBeNull();
  });
});

describe("getValueByPath", () => {
  it("顶层字段直接浅取，零额外开销", () => {
    expect(getValueByPath({ name: "Alice" }, "name")).toBe("Alice");
    expect(getValueByPath({ name: undefined }, "name")).toBeUndefined();
  });

  it("含单级点号路径", () => {
    expect(getValueByPath({ stockOut: { orgCode: "A" } }, "stockOut.orgCode")).toBe("A");
  });

  it("含多级点号路径", () => {
    expect(getValueByPath({ a: { b: { c: 42 } } }, "a.b.c")).toBe(42);
  });

  it("中间节点为 null 时返回 undefined 不抛错", () => {
    expect(getValueByPath({ a: null }, "a.b")).toBeUndefined();
    expect(getValueByPath({ a: undefined }, "a.b.c")).toBeUndefined();
  });

  it("末级值为 0 / 空串 / false 时原样返回（不误判为不存在）", () => {
    expect(getValueByPath({ a: { b: 0 } }, "a.b")).toBe(0);
    expect(getValueByPath({ a: { b: "" } }, "a.b")).toBe("");
    expect(getValueByPath({ a: { b: false } }, "a.b")).toBe(false);
  });
});

describe("patchMetaFunc", () => {
  it("按声明顺序执行，前一个的输出是后一个的输入", () => {
    const calls: string[] = [];
    const patched = patchMetaFunc(
      constMetaFunc(meta),
      (current) => {
        calls.push(`first:${current.columns.length}`);
        return { ...current, columns: current.columns.map((c) => ({ ...c, displayName: `A-${c.propertyPath}` })) };
      },
      (current) => {
        calls.push(`second:${current.columns[0]?.displayName}`);
        return { ...current, displayName: `${current.displayName}-patched` };
      },
    );

    return patched().then((result) => {
      expect(calls).toEqual(["first:3", "second:A-id"]);
      expect(result.displayName).toBe("用户列表-patched");
      expect(result.columns.map((c) => c.displayName)).toEqual(["A-id", "A-status", "A-secret"]);
    });
  });

  it("首个 patch 拿到浅拷贝，原地修改不会污染原 Meta", async () => {
    const patched = patchMetaFunc(constMetaFunc(meta), (current) => {
      current.columns.sort((a, b) => b.propertyPath.localeCompare(a.propertyPath));
      current.columns.splice(0, 1);
      return current;
    });

    const result = await patched();
    expect(result.columns).toHaveLength(2);
    expect(meta.columns.map((c) => c.propertyPath)).toEqual(["id", "status", "secret"]);
  });

  it("无 patch 时等价于原 metaFun", async () => {
    const metaFun = vi.fn(constMetaFunc(meta));
    const patched = patchMetaFunc(metaFun);
    expect(await patched()).toBe(meta);
    expect(metaFun).toHaveBeenCalledTimes(1);
  });

  it("signal 原样透传给内层 metaFun", async () => {
    const controller = new AbortController();
    const metaFun = vi.fn(constMetaFunc(meta));
    await patchMetaFunc(metaFun, (current) => current)(controller.signal);
    expect(metaFun).toHaveBeenCalledWith(controller.signal);
  });

  it("patch 抛错直接向上抛", async () => {
    const patched = patchMetaFunc(constMetaFunc(meta), () => {
      throw new Error("patch failed");
    });
    await expect(patched()).rejects.toThrow("patch failed");
  });
});

describe("patchColumns", () => {
  it("只改 columns，其余 Meta 字段保留", async () => {
    const patch = patchColumns((columns) => columns.filter((c) => c.propertyPath !== "secret"));
    const result = patch(meta);
    expect(result.displayName).toBe("用户列表");
    expect(result.description).toBeNull();
    expect(result.columns.map((c) => c.propertyPath)).toEqual(["id", "status"]);
  });
});
