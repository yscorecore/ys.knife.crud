import { useCallback, useSyncExternalStore, useState } from "react";
import { Button } from "antd";
import type { TableApi, ViewMode } from "@ys-knife-crud/core";

/**
 * YsViewModeSwitch（React + antd）：表格 / 卡片 / 列表视图切换按钮组。
 *
 * - 用 antd Button.Group 渲染，当前视图按钮为主色（primary）
 * - 可用视图由 TableApi.slotNames 推导：表格恒有，卡片 / 列表需表格声明了对应插槽
 * - 只有一种可用视图（或 table 尚未就绪）时整个按钮组不渲染
 * - 点击经 table.setViewMode(mode) 驱动，与「表格操作」菜单里的视图切换等价
 */
/** 按钮尺寸：两端统一取值（default 在 antd 侧映射为 middle） */
export type ViewModeSwitchSize = "small" | "default" | "large";

/** 统一尺寸 → antd Button size */
const ANTD_SIZE: Record<ViewModeSwitchSize, "small" | "middle" | "large"> = {
  small: "small",
  default: "middle",
  large: "large",
};

export interface YsViewModeSwitchProps {
  /** 当前表格实例；为 null / undefined 时不渲染（表格未挂载） */
  table?: TableApi | null;
  /** 按钮尺寸，默认 "small"（可选 "default" / "large"） */
  size?: ViewModeSwitchSize;
  /** 「表格」按钮文案，默认 "表格" */
  tableText?: string;
  /** 「卡片」按钮文案，默认 "卡片" */
  cardText?: string;
  /** 「列表」按钮文案，默认 "列表" */
  listText?: string;
}

/** 按 slotNames 推导可用视图：表格恒有，卡片 / 列表需对应插槽存在 */
function availableModes(table: TableApi): ViewMode[] {
  const modes: ViewMode[] = ["table"];
  if (table.slotNames.includes("card")) modes.push("card");
  if (table.slotNames.includes("list")) modes.push("list");
  return modes;
}

export function YsViewModeSwitch(props: YsViewModeSwitchProps) {
  const { table = null, size = "small", tableText = "表格", cardText = "卡片", listText = "列表" } = props;

  /** 订阅表格状态：视图被其它入口（如内置操作菜单）切换后，本组件随即重渲染。
   *  不在组件内缓存视图值——TableApi 是命令式句柄，缓存会读到过期快照。 */
  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) =>
      table?.subscribe?.(onStoreChange) ?? (() => {}),
    [table],
  );
  /** 当前视图直接取 TableApi.viewMode：订阅回调与自身点击都会重新取值 */
  const current = useSyncExternalStore<ViewMode>(subscribe, () => table?.viewMode ?? "table");
  /** 兜底重渲染：TableApi 未实现 subscribe 时，点击后靠它刷新高亮 */
  const [, forceRender] = useState(0);

  if (!table) return null;
  const modes = availableModes(table);
  if (modes.length <= 1) return null;

  const labelOf = (mode: ViewMode): string =>
    mode === "table" ? tableText : mode === "card" ? cardText : listText;

  return (
    <Button.Group>
      {modes.map((mode) => (
        <Button
          key={mode}
          size={ANTD_SIZE[size]}
          type={current === mode ? "primary" : "default"}
          onClick={() => {
            table.setViewMode(mode);
            forceRender((v) => v + 1);
          }}
        >
          {labelOf(mode)}
        </Button>
      ))}
    </Button.Group>
  );
}
