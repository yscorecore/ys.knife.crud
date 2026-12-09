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
}

export const FilterPanelContext = createContext<FilterPanelApi | null>(null);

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
 */
export function useFilterItem(api: FilterItemApi): FilterPanelApi | null {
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

  // filter 值（对象身份）变化时通知面板重算
  useEffect(() => {
    panel?.notify();
  }, [api.filter, panel]);

  return panel;
}

/** 无面板时的空聚合结果（供独立使用的 FilterItem 兜底） */
export function emptyFilterInfo(): FilterInfo {
  return emptyFilter() as unknown as FilterInfo;
}
