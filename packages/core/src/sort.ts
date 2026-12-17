import { OrderByInfo, OrderByType, exp } from "ys.knife.query.js";

/**
 * 用户自定义排序（可持久化的纯数据）：
 *
 * - 与 FilterInfo / OrderByInfo 等类实例不同，这里是普通对象数组，可直接
 *   JSON 往返、交给后端存到用户设置里；查询前再用 buildOrderByInfo 转成
 *   ys.knife.query.js 的 OrderByInfo。
 * - 数组顺序即排序优先级：排在前面的字段优先（对应 ORDER BY a, b ...）。
 */
export interface SortItemConfig {
  /** 实体属性路径（对应 Column.propertyPath），如 "name" / "user.name" */
  propertyPath: string;
  /** 是否降序；缺省 / false 为升序 */
  descending?: boolean;
}

/** 用户自定义排序配置：空数组表示「未设置排序」，查询时回落到页面固定 orderBy */
export type SortConfig = SortItemConfig[];

/** 加载自定义排序；返回 null 表示「尚未保存过排序」，调用方回落到页面固定 orderBy */
export type loadSortConfigFunc = (signal?: AbortSignal) => Promise<SortConfig | null>;

/** 保存自定义排序（全量覆盖：每次保存都提交完整规则列表） */
export type saveSortConfigFunc = (config: SortConfig, signal?: AbortSignal) => Promise<void>;

/**
 * 把用户配置转成 OrderByInfo：过滤空字段，按数组顺序逐项 add。
 * 无有效项时返回 undefined（调用方据此回落到页面固定 orderBy）。
 */
export function buildOrderByInfo(items: readonly SortItemConfig[] | null | undefined): OrderByInfo | undefined {
  const valid = (items ?? []).filter((item) => !!item && !!item.propertyPath);
  if (valid.length === 0) return undefined;
  const info = new OrderByInfo();
  for (const item of valid) {
    info.add(exp(item.propertyPath), item.descending ? OrderByType.Desc : OrderByType.Asc);
  }
  return info;
}

/** 常量排序配置（如把业务预设的排序作为 loadSortConfigFun 传入） */
export function constSortConfig(config: SortConfig): loadSortConfigFunc {
  return () => Promise.resolve(config);
}

/** 基于 localStorage 的排序配置加载/保存助手（demo 或轻量场景直接用） */
export function loadLocalStorageSortConfig(key: string): loadSortConfigFunc {
  return () => {
    const text = localStorage.getItem(key);
    if (!text) return Promise.resolve(null);
    try {
      const parsed = JSON.parse(text) as SortConfig;
      return Promise.resolve(Array.isArray(parsed) ? parsed : null);
    } catch {
      return Promise.resolve(null);
    }
  };
}

export function saveLocalStorageSortConfig(key: string): saveSortConfigFunc {
  return (config: SortConfig) => {
    localStorage.setItem(key, JSON.stringify(config));
    return Promise.resolve();
  };
}
