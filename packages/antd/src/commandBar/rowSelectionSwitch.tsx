import { useCallback, useSyncExternalStore, useState } from "react";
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

  /** 订阅表格状态：选择列显隐被其它入口（如内置操作菜单）切换后，本组件随即重渲染。
   *  不在组件内缓存开关状态——TableApi 是命令式句柄，缓存会读到过期快照。 */
  const subscribe = useCallback(
    (onStoreChange: () => void): (() => void) =>
      table?.subscribe?.(onStoreChange) ?? (() => {}),
    [table],
  );
  /** 当前状态直接取 TableApi.selectable：订阅回调与自身切换都会重新取值 */
  const checked = useSyncExternalStore(subscribe, () => table?.selectable ?? false);
  /** 兜底重渲染：TableApi 未实现 subscribe 时，切换后靠它刷新开关 */
  const [, forceRender] = useState(0);

  if (!table) return null;

  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <Switch
        size={ANTD_SWITCH_SIZE[size]}
        checked={checked}
        onChange={(value) => {
          table.setSelectable(value);
          forceRender((v) => v + 1);
        }}
      />
      <span>{label}</span>
    </span>
  );
}
