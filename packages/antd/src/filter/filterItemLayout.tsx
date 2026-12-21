import { useContext, type ReactNode } from "react";
import type { FilterItemApi } from "@ys-knife-crud/core";
import { FilterPanelShowLabelContext, useFilterItem } from "@ys-knife-crud/react";
import "./filterItemLayout.css";

export interface FilterItemLayoutProps {
  /** 显示标签（渲染在控件上方，小字号次级颜色） */
  label: string;
  /**
   * 是否渲染 label，默认继承外层 YsFilterPanel 的 showLabel（最终默认 true）。
   * 显式传 true / false 时以自身为准，便于面板统一隐藏标签时单独保留某一项。
   */
  showLabel?: boolean;
  /** 最小宽度（px），默认 200；daterange 等较宽控件可传 240 */
  minWidth?: number;
  /** FilterItem 的 API 对象；layout 挂载时注册到 panel，卸载时反注册 */
  api: FilterItemApi;
  /**
   * 值变化后通知 panel 的延迟毫秒：输入类控件传 SEARCH_ON_CHANGE_TEXT_DEBOUNCE，
   * 使 panel 开启 searchOnChange 时值稳定后才触发查询；其余控件不传（即时通知）。
   */
  notifyDelayMs?: number;
  children?: ReactNode;
}

/**
 * YsFilterItemLayout：FilterItem 的统一外壳组件。
 *
 * 各具体 FilterItem 只需组装稳定 api 对象并传入 label / minWidth，
 * 控件通过 children 注入；注册与反注册逻辑统一在这里完成。
 */
export function YsFilterItemLayout(props: FilterItemLayoutProps) {
  useFilterItem(props.api, props.notifyDelayMs);

  const minWidth = props.minWidth ?? 200;
  /** 自身显式设置优先，其次继承面板设置，最后默认 true */
  const panelShowLabel = useContext(FilterPanelShowLabelContext);
  const showLabel = props.showLabel ?? panelShowLabel;

  return (
    <div className="yk-filter-item" style={{ minWidth: `${minWidth}px` }}>
      {showLabel && <label className="yk-filter-item__label">{props.label}</label>}
      <div className="yk-filter-item__control">{props.children}</div>
    </div>
  );
}
