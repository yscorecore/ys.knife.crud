import { forwardRef, useImperativeHandle, useMemo } from "react";
import { Segmented } from "antd";
import type { FilterItemApi } from "@ys-knife-crud/core";
import { usePresetFilterItem, type PresetFilterOption } from "@ys-knife-crud/react";
import { YsFilterItemLayout } from "./filterItemLayout";

export interface PresetFilterItemProps {
  /** 显示标签（渲染在控件上方） */
  label: string;
  /** 「全部」选项文字，默认 "全部"；选中它时不产生 FilterInfo */
  defaultText?: string;
  /** 选项：文字 + 该选项对应的预设查询条件 */
  options: PresetFilterOption[];
  /**
   * 选中项变化回调（可选）：index 为选项下标，null 表示选中了 defaultText（全部）。
   * 面板外需要即时筛选（不点「查询」）时使用，例如标签式联动本地列表。
   */
  onChange?: (index: number | null) => void;
}

/** Segmented 内部用 -1 表示「全部」，对外仍是 null */
const DEFAULT_VALUE = -1;

/**
 * YsPresetFilterItem：预设条件筛选控件（标签式单选）。
 *
 * 与 YsEnumFilterItem 的区别：不需要 propertyPath / optionsSource，
 * 每个选项自带一段完整的 FilterInfo（可以是多字段组合、不同运算符等），
 * 选中即套用；首项固定为 defaultText（默认「全部」），选中它时不产生查询条件。
 * 适合「我的订单」「本月新增」「文件类型」这类无法用单字段字典表达的快捷条件。
 */
export const YsPresetFilterItem = forwardRef<FilterItemApi, PresetFilterItemProps>(
  function YsPresetFilterItem(props, ref) {
    const { value, setValue, filter, reset } = usePresetFilterItem({
      options: props.options,
    });

    // 首项固定「全部」，其余为业务选项；选项下标即选中值（文字允许重复，下标稳定）
    const segmentedOptions = useMemo(
      () => [
        { label: props.defaultText ?? "全部", value: DEFAULT_VALUE },
        ...props.options.map((opt, index) => ({ label: opt.label, value: index })),
      ],
      [props.options, props.defaultText],
    );

    const api = useMemo<FilterItemApi>(
      () => ({
        get filter() {
          return filter;
        },
        reset,
      }),
      [filter, reset],
    );

    useImperativeHandle(ref, () => api, [api]);

    /** 选中项变化：内部用 -1 表示「全部」，对外回调统一为 null */
    const handleChange = (next: string | number): void => {
      const index = next === DEFAULT_VALUE ? null : Number(next);
      setValue(index);
      props.onChange?.(index);
    };

    return (
      <YsFilterItemLayout label={props.label} api={api}>
        <Segmented
          size="small"
          options={segmentedOptions}
          value={value == null ? DEFAULT_VALUE : value}
          onChange={handleChange}
        />
      </YsFilterItemLayout>
    );
  },
);
