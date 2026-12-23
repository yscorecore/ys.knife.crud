import type { SelectFilterOption } from "./filter";
import type { EnumOptionsSource } from "./enumOptionsSource";

/** 列内容对齐方式：与 antd / element-plus 的 align 取值一致 */
export type ColumnAlign = "left" | "center" | "right";

/**
 * 列的数据种类：C# `DataTypeAttribute.DataType` 枚举值的小写形式。
 * 与后端约定 dataKind 只能取以下值之一，缺省 / null 表示未设置。
 */
export type ColumnDataKind =
  | "custom"
  | "datetime"
  | "date"
  | "time"
  | "duration"
  | "phonenumber"
  | "currency"
  | "text"
  | "html"
  | "multilinetext"
  | "emailaddress"
  | "password"
  | "url"
  | "imageurl"
  | "creditcard"
  | "postalcode"
  | "upload";


export interface Column {
  /** 唯一必填：行数据的取值路径，也是自定义配置/导出寻址的 key */
  propertyPath: string;
  /** 显示名；缺省时 UI 层回落到 propertyPath */
  displayName?: string;
  description?: string | null;
  /** 是否在表格中显示；缺省视为 true */
  showForDisplay?: boolean;
  /**
   * 可选。是否禁止该字段作为查询条件：为 true 时高级查询的字段下拉中不出现该列
   * （与 showForDisplay === false 一样被过滤），缺省 / null / false 视为可查询。
   * 与 showForDisplay 相互独立——列可以正常展示在表格里，但不允许参与筛选。
   */
  ignoreFilter?: boolean | null;
  /**
   * 可选。是否禁止该字段参与排序：为 true 时「排序设置」的候选字段中不出现该列
   * （与 showForDisplay === false 一样被过滤），缺省 / null / false 视为可排序。
   * 与 showForDisplay / ignoreFilter 相互独立——列可以展示、可以查询，但不允许排序。
   */
  ignoreOrderBy?: boolean | null;
  displayFormat?: string | null;
  isArray?: boolean;
  dataTypeName?: string;
  /**
   * 可选。对应 C# `DataTypeAttribute` 上设置的数据种类，取值见 ColumnDataKind
   * （C# DataType 枚举的小写形式），由后端元数据原样透传，可为空。
   * 库内不消费该字段，仅作为元数据的一部分保留，供下游系统读取。
   */
  dataKind?: ColumnDataKind | null;
  /**
   * 可选。高级查询（YsAdvancedFilterPanel）的枚举选项数据源。
   * 声明后该字段在高级查询中按 enum 渲染（优先级高于 dataTypeName），
   * 值区域渲染带异步选项的下拉；数据源在字段被选中时按需加载一次并缓存。
   * 与 render / formatter 一样，属前端在 metaFun / patchColumns 里叠加的配置，
   * 后端返回的原始列元数据通常不带此字段。
   */
  enumOptionsSource?: EnumOptionsSource;
  /** 高级查询的自定义条件选项。存在时优先于 enumOptionsSource。 */
  selectOptionsSource?: SelectFilterOption[];
  /** 显示顺序权重；缺省按 columns 数组中的顺序 */
  displayOrder?: number;
  dataSource?: unknown | null;
  queryFilter?: unknown | null;
  /**
   * 可选。数据单元格的水平对齐方式；缺省交给 UI 层默认值（左对齐）。
   * 仅作用于表格视图的数据单元格——列头不跟随 align，两端（antd / element-plus）始终居中；
   * 导出不受影响。
   */
  align?: ColumnAlign | null;
  /**
   * 可选。单位（如 "元"、"kg"）。有值时列头显示为「显示名(单位)」，
   * 导出 Excel 的表头同样拼接；列设置对话框、卡片/列表视图仍用原始 displayName。
   */
  unit?: string | null;
  /**
   * 可选。业务自定义标签字典，库内不消费，仅供调用方按 key 读取
   * （如 { sensitive: true, format: "money" }）。
   */
  tags?: Record<string, string | number | boolean> | null;
  /**
   * 可选。自定义单元格渲染：存在时优先于 formatter 与默认的「按 propertyPath 取值显示」。
   * 返回字符串按文本渲染，返回 VNode 按节点渲染（由 UI 层呈现）。
   * 参数 row 为当前行数据、value 为按 propertyPath 取到的默认值；
   * formattedValue 为格式化值——列 formatter 有声明时为它的返回值，否则等于原始值，
   * 便于 render 在格式化文本之上包一层样式（标签/颜色等）而不必重复转换逻辑。
   * 仅影响表格显示；导出与收集的格式化由 formatter 决定。
   * 需要给一批列统一补 render / formatter 时，用 patchColumns 包装 metaFun（见 patchMetaFunc）。
   */
  render?: CellRenderer;
  /**
   * 可选。值格式化函数，默认 null。三处消费：
   * 1. 表格展示：render 优先，缺省时用 formatter 的返回值作为单元格文本；
   * 2. 导出 Excel：存在时优先于「按 propertyPath 取原始值」；
   * 3. 收集数据：openCollectDialog(collectorFunc, { format }) 为 true（默认）时，声明了 formatter 的列
   *    以格式化值进入回调结果，其余字段保持原值。
   * 参数 row 为当前行数据、value 为按 propertyPath 取到的默认值、column 为当前列定义。
   * 需要按列批量套用格式化时，用 patchColumns 包装 metaFun 统一加工（见 patchMetaFunc）。
   */
  formatter?: CellFormatter;
  /**
   * 列宽（px 字符串，如 "120"）：由 UI 层基于自定义配置写入，
   * 表格组件据此设置 el-table-column 的 width。
   * meta 原始列不带 width（undefined），由 useCustomConfig 在合并
   * CustomConfig.columns[propertyPath].width 时附到返回的列对象上。
   */
  width?: string;
}

export interface Meta {
  displayName: string;
  description: string | null;
  columns: Column[];
}



export type MetaFunc = (signal?: AbortSignal) => Promise<Meta>;

/**
 * 单元格格式化函数：row 为行数据、value 为按 propertyPath 取到的原值、
 * column 为列定义（实现里可据 dataTypeName / dataSource 等分派，如日期、枚举字典）。
 */
export type CellFormatter = (row: unknown, value: unknown, column: Column) => unknown;

/**
 * 单元格渲染函数：row 为行数据、value 为按 propertyPath 取到的原值、
 * formattedValue 为格式化值、column 为当前列定义。
 * 返回字符串按文本渲染，返回 VNode / React 元素按节点渲染（由 UI 层呈现）。
 */
export type CellRenderer = (
  row: unknown,
  value: unknown,
  formattedValue: unknown,
  column: Column,
) => unknown;

/**
 * 按 "." 路径深入取值；任一级为 null/undefined 即返回 undefined。
 * 顶层字段（不含 "."）直接浅取，零额外开销。
 * 导出方便 antd / element-plus 等 UI 层做同样的嵌套取值，避免各包各写一份。
 */
export function getValueByPath(
  record: Record<string, unknown>,
  path: string,
): unknown {
  if (!path.includes(".")) return record[path];
  return path.split(".").reduce<unknown>((obj, key) => {
    if (obj === null || obj === undefined) return undefined;
    return (obj as Record<string, unknown>)[key];
  }, record);
}

/**
 * 按 "." 路径写值；中间层不存在或不是对象时创建普通对象。
 * 用于收集数据「仅可见列」且不平铺时还原嵌套结构（与 getValueByPath 配对）。
 */
export function setValueByPath(
  record: Record<string, unknown>,
  path: string,
  value: unknown,
): void {
  const keys = path.split(".");
  let current = record;
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i]!;
    const next = current[key];
    if (next === null || typeof next !== "object") current[key] = {};
    current = current[key] as Record<string, unknown>;
  }
  current[keys[keys.length - 1]!] = value;
}

/**
 * 单元格取值：列声明了 formatter 时用其返回值，否则取原始值。
 * 表格展示、导出 Excel 与「收集数据」格式化共用，避免各处逻辑漂移。
 * 支持 propertyPath 含 "." 的嵌套导航属性（如 "stockOut.orgCode"）。
 * 需要按列批量套用格式化时，用 patchColumns 在 metaFun 外层加工，
 * 而不是注册全局默认 formatter（库内不维护任何全局格式化状态）。
 */
export function formatCellValue(column: Column, row: unknown): unknown {
  const record = row as Record<string, unknown>;
  const value = getValueByPath(record, column.propertyPath) ?? null;
  return column.formatter ? column.formatter(row, value, column) : value;
}

/**
 * 列头文本：displayName（缺省回落 propertyPath）；声明了 unit 时拼成「显示名(单位)」。
 * 表格列头与导出 Excel 表头共用，避免两处规则漂移。
 */
export function formatColumnHeader(column: Column): string {
  const title = column.displayName ?? column.propertyPath;
  return column.unit ? `${title}(${column.unit})` : title;
}

/** Meta 补丁：接收当前 Meta，返回加工后的 Meta（纯函数，不应修改入参） */
export type MetaPatch = (meta: Meta) => Meta;

/** 把「只关心列」的补丁收敛成 MetaPatch：fn 只处理 columns，其余 Meta 字段原样保留 */
export function patchColumns(fn: (columns: Column[]) => Column[]): MetaPatch {
  return (meta) => ({ ...meta, columns: fn(meta.columns) });
}

/**
 * 把多个 MetaPatch 与一个 MetaFunc 合成新的 MetaFunc。
 * - patch 从左到右依次执行，前一个的输出即后一个的输入
 * - 第一个 patch 拿到的是 { ...meta, columns: [...meta.columns] } 浅拷贝，
 *   即使 patch 内部原地 sort/splice 也不会污染 metaFun 返回的原对象
 * - signal 原样透传给内层 metaFun；patch 抛错直接向上抛（AbortError 等语义不变）
 */
export function patchMetaFunc(metaFun: MetaFunc, ...patches: MetaPatch[]): MetaFunc {
  return async (signal?: AbortSignal): Promise<Meta> => {
    const meta = await metaFun(signal);
    if (patches.length === 0) return meta;
    return patches.reduce<Meta>((current, patch) => patch(current), {
      ...meta,
      columns: [...meta.columns],
    });
  };
}
/**
 * 对一组列依次应用多个列补丁：每个补丁拿到列的浅拷贝，
 * 返回新列则替换，返回 undefined 视为原地修改。
 */
export function patchColumnList(
  columns: readonly Column[],
  ...patches: ((column: Column) => Column | void)[]
): Column[] {
  if (patches.length === 0) return [...columns];
  return columns.map((column) => {
    let current: Column = { ...column };
    for (const patch of patches) {
      const next = patch(current);
      if (next !== undefined) current = next;
    }
    return current;
  });
}

export function constMetaFunc(constValue: Meta): MetaFunc {
  return () => Promise.resolve(constValue);
}
