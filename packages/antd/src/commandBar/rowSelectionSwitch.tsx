import { useEffect, useState } from "react";
import { Switch } from "antd";
import type { TableApi } from "@ys-knife-crud/core";
import type { ViewModeSwitchSize } from "./viewModeSwitch";

/** 统一尺寸 → antd Switch size（antd Switch 只有 small / default） */
const ANTD_SWITCH_SIZE: Record<ViewModeSwitchSize, "small" | "default"> = {
  small: "small",
  default: "default",
  large: "default",
};

/**
 * YsRowSelectionSwitch（React + antd）：行选择开关。
 *
 * - 用 antd Switch 渲染，右侧固定文案说明用途（默认「选择行」）
 * - 关闭 = 隐藏 checkbox 列（table.setSelectable(false)，会同时清空累计选中）
 * - 开启 = 显示 checkbox 列
 * - 尺寸默认 small；table 未就绪时不渲染
 */
export interface YsRowSelectionSwitchProps {
  /** 当前表格实例；为 null / undefined 时不渲染（表格未挂载） */
  table?: TableApi | null;
  /** 开关尺寸，默认 "small"（可选 "default" / "large"，antd Switch 无大号，按 default 处理） */
  size?: ViewModeSwitchSize;
  /** 开关右侧文案，默认 "选择行" */
  label?: string;
}

export function YsRowSelectionSwitch(props: YsRowSelectionSwitchProps) {
  const { table = null, size = "small", label = "选择行" } = props;

  /** 本地记录开关状态：TableApi 是命令式句柄，点击后需本组件自己重渲染；
   *  table 实例变化（切换页面）时清空，回落到 table.selectable */
  const [localSelectable, setLocalSelectable] = useState<boolean | null>(null);
  useEffect(() => setLocalSelectable(null), [table]);

  if (!table) return null;

  const current = localSelectable ?? table.selectable;

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <Switch
        size={ANTD_SWITCH_SIZE[size]}
        checked={current}
        onChange={(checked) => {
          setLocalSelectable(checked);
          table.setSelectable(checked);
        }}
      />
      <span>{label}</span>
    </span>
  );
}
