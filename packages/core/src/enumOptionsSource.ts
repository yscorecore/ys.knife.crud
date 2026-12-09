/**
 * 枚举选项数组契约:framework-agnostic,不依赖 Vue。
 *
 * 由 YsEnumFilterItem 与高级查询面板直接消费:
 * 组件拿到数组后直接渲染,不发起任何请求。
 * 字典需在使用方(页面/父组件)预先加载好,以数组形式传入。
 */
export type EnumOptionsSource = EnumOption[];

/**
 * 枚举选项结构:value 是选中值,label 是显示文本。
 *
 * - value: 送入 v-model 与 filter,作为 ys.knife.query.js 的 con 包装的值。
 *   允许 string | number | boolean,兼容字符串 id(如 "dev")、数字 code(如 1)
 *   与布尔枚举(如启用/禁用)三种常见形态。
 * - label: el-option :label 的来源,只能是字符串(声明方负责转字符串),
 *   组件端不再做 String() 转换,直接绑定。
 */
export interface EnumOption {
  /** 显示文本(el-option :label),只能是字符串 */
  label: string;
  /** 选中值,送入 v-model 与 filter(作为 con 包装的值) */
  value: string | number | boolean;
}

/**
 * 由选项数组建 value→label 查找表（键统一字符串化，查找 O(1)）。
 * 适合表格 formatter、列表渲染等需要高频翻译的场景；建一次复用即可。
 */
export function createEnumLabelMap(options: EnumOptionsSource): Map<string, string> {
  const map = new Map<string, string>();
  for (const opt of options) map.set(String(opt.value), opt.label);
  return map;
}

/**
 * 单次翻译：返回 value 在选项中对应的 label。
 * 找不到时回退为原值的字符串形式；value 为 null/undefined 时返回空串。
 * 高频场景请改用 createEnumLabelMap 建表后复用。
 */
export function enumLabel(options: EnumOptionsSource, value: unknown): string {
  if (value == null) return "";
  const key = String(value);
  for (const opt of options) {
    if (String(opt.value) === key) return opt.label;
  }
  return key;
}

/**
 * 恒等返回,便于统一写法(既可写裸数组,也可保留 fromOptions(...) 的形式)。
 */
export function fromOptions(options: EnumOption[]): EnumOptionsSource {
  return options;
}

/**
 * 从对象数组构造选项数组:按 labelProperty/valueProperty 提取字段。
 * 适合后端 DTO / ORM 实体等已有字段名的数据形态,不用手动 map。
 *
 * 注意:label/value 字段的运行时类型由调用方负责保证(label 必须 string,
 * value 必须是 string | number | boolean 之一);这里用 as 断言绕过静态检查,
 * 因为 keyof T 提取的属性类型无法在编译期约束成具体字面量类型。
 */
export function fromObjectItems<T>(
  items: T[],
  labelProperty: keyof T,
  valueProperty: keyof T,
): EnumOptionsSource {
  return items.map((item) => ({
    label: item[labelProperty] as string,
    value: item[valueProperty] as string | number | boolean,
  }));
}

/**
 * 从原始值数组构造选项数组:label 与 value 同源(都是该项本身)。
 * 适合状态码列表 [1, 2, 3]、标签 id 列表 ["dev", "qa"] 等简单场景。
 */
export function fromArray(items: string[] | number[] | boolean[]): EnumOptionsSource {
  return items.map((item) => ({
    label: item as string,
    value: item as string | number | boolean,
  }));
}

/**
 * 布尔二元枚举选项数组:典型场景如「启用/禁用」「是/否」。
 * value 固定为 true/false,label 由调用方指定。
 */
export function fromBool(trueLabel: string, falseLabel: string): EnumOptionsSource {
  return [
    { label: trueLabel, value: true },
    { label: falseLabel, value: false },
  ];
}
