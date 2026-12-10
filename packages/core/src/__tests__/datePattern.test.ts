import { describe, expect, it } from "vitest";
import { dateValueFormatOf, normalizeDatePattern } from "../advancedFilter";

describe("normalizeDatePattern", () => {
  it("剥掉 .NET 复合格式外壳并映射日期符号", () => {
    expect(normalizeDatePattern("{0:yyyy-MM-dd}")).toBe("YYYY-MM-DD");
    expect(normalizeDatePattern("{0:yyyy/MM/dd HH:mm:ss}")).toBe("YYYY/MM/DD HH:mm:ss");
    expect(normalizeDatePattern("{0:yyyy年MM月dd日}")).toBe("YYYY年MM月DD日");
    expect(normalizeDatePattern("{0:yyyyMMdd}")).toBe("YYYYMMDD");
  });

  it("空复合格式回落默认 pattern", () => {
    expect(normalizeDatePattern("{0}")).toBe("YYYY-MM-DD");
  });

  it("已是日期库 pattern 时保持原样（幂等）", () => {
    expect(normalizeDatePattern("YYYY-MM-DD")).toBe("YYYY-MM-DD");
    expect(normalizeDatePattern("YYYY/MM/DD HH:mm:ss")).toBe("YYYY/MM/DD HH:mm:ss");
    expect(normalizeDatePattern("YYYY年MM月DD日")).toBe("YYYY年MM月DD日");
  });

  it("空值回落默认 pattern", () => {
    expect(normalizeDatePattern(null)).toBe("YYYY-MM-DD");
    expect(normalizeDatePattern(undefined)).toBe("YYYY-MM-DD");
    expect(normalizeDatePattern("")).toBe("YYYY-MM-DD");
    expect(normalizeDatePattern("   ")).toBe("YYYY-MM-DD");
  });
});

describe("dateValueFormatOf", () => {
  it("只到日的展示格式存到日", () => {
    expect(dateValueFormatOf("YYYY-MM-DD")).toBe("YYYY-MM-DD");
    expect(dateValueFormatOf("YYYY年MM月DD日")).toBe("YYYY-MM-DD");
  });

  it("含时分秒的展示格式保留到秒", () => {
    expect(dateValueFormatOf("YYYY-MM-DD HH:mm:ss")).toBe("YYYY-MM-DD HH:mm:ss");
  });
});
