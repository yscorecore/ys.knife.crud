import { useCallback, useMemo, useState } from "react";
import type { FilterInfo } from "@ys-knife-crud/core";

/**
 * 预设条件筛选逻辑：选项不是「字段 + 字典值」，而是
 * 「文字 + 一段 FilterInfo」。选中某个选项就等价于套用对应的预设条件。
 *
 * 单选语义：选中状态用选项下标表示（选项文字允许重复，下标才是稳定标识）；
 * null 表示「全部」——不产生任何查询条件。
 */
export interface PresetFilterOption {
  /** 选项显示文字 */
  readonly label: string;
  /** 选中该项时最终生效的查询条件 */
  readonly filter: FilterInfo;
}

export interface PresetFilterItemProps {
  /** 选项：文字 + 该选项对应的 FilterInfo */
  readonly options: readonly PresetFilterOption[];
}

export interface PresetFilterItemState {
  /** 当前选中项下标；null 表示「全部」（不产生查询条件） */
  value: number | null;
  setValue: (value: number | null) => void;
  /** 当前选中项对应的查询条件；选中「全部」时为 null */
  filter: FilterInfo | null;
  reset: () => void;
}

export function usePresetFilterItem(props: PresetFilterItemProps): PresetFilterItemState {
  const [value, setValue] = useState<number | null>(null);

  const filter = useMemo<FilterInfo | null>(
    () => (value == null ? null : props.options[value]?.filter ?? null),
    [value, props.options],
  );

  const reset = useCallback((): void => setValue(null), []);

  return { value, setValue, filter, reset };
}
