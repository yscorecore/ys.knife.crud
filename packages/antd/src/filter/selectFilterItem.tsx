import { forwardRef, useImperativeHandle, useMemo, useState } from "react";
import { Select } from "antd";
import { FilterInfo, type FilterItemApi, type SelectFilterOption } from "@ys-knife-crud/core";
import { YsFilterItemLayout } from "./filterItemLayout";
import "./enumFilterItem.css";

export interface SelectFilterItemProps {
  label: string;
  options: readonly SelectFilterOption[];
  defaultValue?: number | number[] | null;
  placeholder?: string;
  clearable?: boolean;
  multiple?: boolean;
  /** 多选时可自定义条件组合，默认使用 OR。参数为选项下标。 */
  combineFilters?: (indices: number[]) => FilterInfo | null;
  onChange?: (value: number | number[] | null) => void;
}

export const YsSelectFilterItem = forwardRef<FilterItemApi, SelectFilterItemProps>(
  function YsSelectFilterItem(props, ref) {
    const initial = (): number | number[] | null => props.multiple
      ? Array.isArray(props.defaultValue) ? [...props.defaultValue] : []
      : typeof props.defaultValue === "number" ? props.defaultValue : null;
    const [value, setValue] = useState<number | number[] | null>(initial);
    const filter = useMemo(() => {
      if (Array.isArray(value)) {
        const indices = value.filter(i => props.options[i] != null);
        if (!indices.length) return null;
        if (props.combineFilters) return props.combineFilters(indices);
        const filters = indices.map(i => props.options[i]!.filter);
        return filters.length === 1 ? filters[0]! : FilterInfo.createOr(...filters);
      }
      return value == null ? null : props.options[value]?.filter ?? null;
    }, [value, props.options, props.combineFilters]);
    const api = useMemo<FilterItemApi>(() => ({ filter, reset: () => setValue(initial()) }),
      [filter, props.multiple, props.defaultValue]);
    useImperativeHandle(ref, () => api, [api]);
    const options = props.options.map((opt, index) => ({ label: opt.label, value: index }));
    const change = (next: number | number[] | undefined) => {
      const normalized = next ?? null;
      setValue(normalized);
      props.onChange?.(normalized);
    };
    return <YsFilterItemLayout label={props.label} api={api}>
      {props.multiple
        ? <Select<number[]> mode="multiple" options={options} value={Array.isArray(value) ? value : []}
            onChange={change} placeholder={props.placeholder} allowClear={props.clearable ?? true} />
        : <Select<number> options={options} value={typeof value === "number" ? value : undefined}
            onChange={change} placeholder={props.placeholder} allowClear={props.clearable ?? true} />}
    </YsFilterItemLayout>;
  },
);
