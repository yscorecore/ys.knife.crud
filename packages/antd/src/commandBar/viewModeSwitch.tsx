import { useEffect, useState } from "react";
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
  /** 本地记录点击后的视图：TableApi 是命令式句柄，点击后需本组件自己重渲染才能高亮，
   *  table 实例变化（切换页面）时清空，回落到 table.viewMode */
  const [localMode, setLocalMode] = useState<ViewMode | null>(null);
  useEffect(() => setLocalMode(null), [table]);

  if (!table) return null;
  const modes = availableModes(table);
  if (modes.length <= 1) return null;

  const current = localMode ?? table.viewMode;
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
            setLocalMode(mode);
            table.setViewMode(mode);
          }}
        >
          {labelOf(mode)}
        </Button>
      ))}
    </Button.Group>
  );
}
