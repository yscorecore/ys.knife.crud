/// <reference types="vite/client" />
import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { FilterInfo, emptyFilter } from "@ys-knife-crud/core";
import { FilterPanelContext, FilterPanelShowLabelContext, useFilterPanel } from "@ys-knife-crud/react";
import type { FilterPanelApi } from "@ys-knife-crud/react";
import "./rootFilterPanel.css";

export interface RootFilterPanelProps {
  /**
   * 外部追加条件：与子项的条件按 AND 合并。
   * 传 null / 不传时忽略。
   */
  extraFilter?: FilterInfo | null;
  /**
   * 是否开启「控件变化立即查询」：为 true 时文本类子项对 notify 做去抖，
   * 其余子项变化立即通知。
   */
  searchOnChange?: boolean;
  /**
   * 是否显示子项的 label（默认 true）：经 context 下发给各 FilterItemLayout，
   * 子项未显式传 showLabel 时继承该值。
   */
  showLabel?: boolean;
  /** 子项值变化（notify）后的回调，父面板据此实现 searchOnChange 自动查询 */
  onItemsChange?: () => void;
  children?: ReactNode;
}

/** 暴露给父面板的聚合 API（与 Vue 版 defineExpose 一致） */
export interface RootFilterPanelHandle {
  /** 当前聚合后的查询条件（extraFilter AND 所有子项） */
  readonly filter: FilterInfo;
  /** 重置所有已注册子项（extraFilter 由外部自行维护） */
  reset(): void;
}

/**
 * YsRootFilterPanel —— 无 UI 的筛选条件聚合容器（antd 版）。
 *
 * 只做两件事，不渲染任何视觉元素：
 * 1. 提供注册通道：FilterPanelContext.Provider，子 FilterItem 经 useFilterItem 注册/注销
 * 2. 聚合查询条件：所有已注册子项的 FilterInfo + extraFilter 按 AND 合并；
 *    全空时返回 emptyFilter()
 */
export const YsRootFilterPanel = forwardRef<RootFilterPanelHandle, RootFilterPanelProps>(
  function YsRootFilterPanel(props, ref) {
    const panel = useFilterPanel();
    const panelRef = useRef(panel);
    panelRef.current = panel;

    /** props 快照：context 需要稳定引用，读取时取最新 props */
    const propsRef = useRef(props);
    propsRef.current = props;

    /**
     * context 值保持稳定引用：@ys-knife-crud/react 的 useFilterItem 以 context 身份作为
     * 注册 effect 的依赖，若每次渲染都产生新对象会反复注销/注册并触发更新死循环。
     * 只暴露稳定的 register / notify，filter/reset 用 getter 读取最新内部状态。
     * notify 额外回调 props.onItemsChange（父面板的自动查询入口）；子项注册/注销
     * 不经过 notify，因此挂载期不会误触发查询。
     */
    const contextValue = useMemo<FilterPanelApi>(
      () => ({
        get filter() {
          return panelRef.current.filter;
        },
        get searchOnChange() {
          return propsRef.current.searchOnChange === true;
        },
        reset: () => panelRef.current.reset(),
        register: panel.register,
        notify: () => {
          panelRef.current.notify();
          propsRef.current.onItemsChange?.();
        },
      }),
      [panel.register],
    );

    /** 最终查询条件：extraFilter + 子项聚合，按 AND 合并；全空时返回 emptyFilter()。
     *  取值时现算——子项注册发生在各自 effect 中，若用渲染期快照，
     *  父级（YsTablePage）在挂载 effect 里读到的会是注册前的空条件。 */
    const currentFilter = useCallback((): FilterInfo => {
      const parts: FilterInfo[] = [];
      if (props.extraFilter) parts.push(props.extraFilter);
      const inner = panelRef.current.getFilter();
      if (inner && !inner.isEmpty()) parts.push(inner);
      if (parts.length === 0) return emptyFilter() as unknown as FilterInfo;
      if (parts.length === 1) return parts[0] as FilterInfo;
      return FilterInfo.createAnd(
        ...(parts as unknown as FilterInfo[]),
      ) as unknown as FilterInfo;
    }, [props.extraFilter]);

    useImperativeHandle(
      ref,
      () => ({
        get filter() {
          return currentFilter();
        },
        reset: () => panelRef.current.reset(),
      }),
      [currentFilter],
    );

    return (
      <FilterPanelContext.Provider value={contextValue}>
        <FilterPanelShowLabelContext.Provider value={props.showLabel !== false}>
          {props.children}
        </FilterPanelShowLabelContext.Provider>
      </FilterPanelContext.Provider>
    );
  },
);
