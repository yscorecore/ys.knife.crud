import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { FilterInfo, emptyFilter } from "@ys-knife-crud/core";
import type { FilterItemApi } from "@ys-knife-crud/core";

/**
 * 搜索面板（FilterPanel）聚合子 FilterItem 的 FilterInfo 的逻辑：UI 库无关。
 *
 * React 版用 Context 替代 Vue 的 provide/inject：
 * - 面板 useFilterPanel() 创建 register(api) 与 notify()，经 FilterPanelContext 下发
 * - 子 FilterItem 挂载时把自己的 FilterItemApi 注册进来，卸载时反注册
 * - 子项值变化后调用 notify()，面板重算 filter（AND 聚合）
 *
 * 与 Vue 版保持相同的契约：FilterItemApi 只有 `filter` 与 `reset()`。
 */

/** 已注册项的最小契约（同 core 的 FilterItemApi） */
export type { FilterItemApi };

/** 面板对子项暴露的内部接口 */
export interface FilterPanelApi {
  /** 聚合所有已注册 FilterItem 的 FilterInfo；全部为空时返回 emptyFilter() */
  readonly filter: FilterInfo;
  /** 重置所有已注册子项 */
  reset(): void;
  /** 子项注册（返回反注册函数） */
  register(api: FilterItemApi): () => void;
  /** 子项值变化后通知面板重算 */
  notify(): void;
  /** 面板是否要求「控件变化立即查询」（对应 YsFilterPanel 的 searchOnChange 属性）。
   *  为 true 时文本类子项对 notify 做去抖，false / 未提供时即时通知 */
  readonly searchOnChange?: boolean;
}

/** 文本类条件 notify 的去抖毫秒：面板开启 searchOnChange 时，值稳定这么久才通知面板 */
export const SEARCH_ON_CHANGE_TEXT_DEBOUNCE = 500;

export const FilterPanelContext = createContext<FilterPanelApi | null>(null);

/**
 * 面板级 label 显隐 context（默认 true）：
 * FilterItemLayout 未显式传 showLabel 时继承该值，便于面板统一隐藏所有条件标签。
 * 单独用 boolean 值而非塞进 FilterPanelApi，避免切换显隐时影响子项注册 effect 的依赖。
 */
export const FilterPanelShowLabelContext = createContext<boolean>(true);

/** 聚合多个 FilterInfo：过滤 null 后 createAnd，全空返回 emptyFilter() */
function aggregate(apis: FilterItemApi[]): FilterInfo {
  const nonNull = apis
    .map((a) => a.filter)
    .filter((f): f is FilterInfo => f !== null);
  if (nonNull.length === 0) return emptyFilter() as unknown as FilterInfo;
  return FilterInfo.createAnd(...(nonNull as unknown as FilterInfo[])) as unknown as FilterInfo;
}

/** useFilterPanel 的返回：在面板 API 之外补一个同步读取聚合结果的方法 */
export interface UseFilterPanelResult extends FilterPanelApi {
  /**
   * 同步现算当前聚合条件（读注册表最新内容，不等 React 提交）。
   *
   * 子项在各自的 effect 中注册，注册引起的重渲染发生在挂载 effect 全部执行完之后；
   * 父级（如 YsTablePage）若在挂载 effect 里读 `filter`（状态快照）会拿到注册前的空条件。
   * 需要「首帧即拿到面板默认值」时用它。
   */
  getFilter(): FilterInfo;
}

/** 面板侧：创建聚合容器（无 UI） */
export function useFilterPanel(): UseFilterPanelResult {
  const [items, setItems] = useState<Map<string, FilterItemApi>>(() => new Map());
  /** 注册表镜像：与 items 同步维护，但不受「状态提交时机」影响，供 getFilter 同步读取 */
  const itemsRef = useRef(items);
  const counter = useRef(0);

  const register = useCallback((api: FilterItemApi): (() => void) => {
    const key = String(++counter.current);
    itemsRef.current.set(key, api);
    setItems(new Map(itemsRef.current));
    return () => {
      if (!itemsRef.current.has(key)) return;
      itemsRef.current.delete(key);
      setItems(new Map(itemsRef.current));
    };
  }, []);

  const notify = useCallback((): void => {
    setItems(new Map(itemsRef.current));
  }, []);

  const filter = useMemo(() => aggregate([...items.values()]), [items]);

  const getFilter = useCallback(
    (): FilterInfo => aggregate([...itemsRef.current.values()]),
    [],
  );

  const reset = useCallback((): void => {
    for (const api of itemsRef.current.values()) api.reset();
  }, []);

  return { filter, getFilter, register, notify, reset };
}

/**
 * 子项侧：把当前 FilterItemApi 注册到父面板，并在 filter 值变化时 notify。
 * 返回父面板（可能不存在，此时返回 null）。
 *
 * @param notifyDelayMs 变化到 notify 的延迟毫秒（输入类控件传 SEARCH_ON_CHANGE_TEXT_DEBOUNCE）。
 *   仅当面板开启 searchOnChange 时才生效：此时值稳定 notifyDelayMs 后才通知面板触发查询；
 *   未开启时始终即时通知（保持「点查询才查」的原有行为，聚合条件随输入同步更新）。
 *   连续变化会重置计时（尾触发去抖）。
 */
export function useFilterItem(
  api: FilterItemApi,
  notifyDelayMs: number = 0,
): FilterPanelApi | null {
  const panel = useContext(FilterPanelContext);
  const apiRef = useRef(api);
  apiRef.current = api;

  // 稳定代理：面板持有它，调用时读取最新的 api
  const proxy = useMemo<FilterItemApi>(
    () => ({
      get filter() {
        return apiRef.current.filter;
      },
      reset: () => apiRef.current.reset(),
    }),
    [],
  );

  useEffect(() => {
    if (!panel) return;
    return panel.register(proxy);
  }, [panel, proxy]);

  /** 挂载后的首次 notify 跳过：注册本身已经刷过聚合，重复通知会引发多余查询 */
  const notifiedRef = useRef(false);

  // filter 值（对象身份）变化时通知面板重算（按需去抖）
  useEffect(() => {
    if (!notifiedRef.current) {
      notifiedRef.current = true;
      return;
    }
    const delay = notifyDelayMs > 0 && panel?.searchOnChange ? notifyDelayMs : 0;
    if (delay > 0) {
      const timer = setTimeout(() => panel?.notify(), delay);
      return () => clearTimeout(timer);
    }
    panel?.notify();
  }, [api.filter, panel, notifyDelayMs]);

  return panel;
}

/** 无面板时的空聚合结果（供独立使用的 FilterItem 兜底） */
export function emptyFilterInfo(): FilterInfo {
  return emptyFilter() as unknown as FilterInfo;
}
