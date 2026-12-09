import { forwardRef, useImperativeHandle, useMemo } from "react";
import { Select } from "antd";
import type { EnumOptionsSource, FilterItemApi, Operator } from "@ys-knife-crud/core";
import { useEnumFilterItem } from "@ys-knife-crud/react";
import { YsFilterItemLayout } from "./filterItemLayout";
import "./enumFilterItem.css";

export interface EnumFilterItemProps {
  /** 显示标签（渲染在控件上方） */
  label: string;
  /** 运算符；仅单选模式使用，缺省 Operator.Equals；多选模式按 1 项 Equals / 2+ 项 In 自动派生 */
  op?: Operator;
  /** 实体属性路径（FilterInfo.left），如 "status" / "user.roleId" */
  propertyPath: string;
  /** 初始值；单选为单值（null=未选），多选为数组（空数组=未选） */
  defaultValue?: string | number | boolean | (string | number | boolean)[] | null;
  /** 占位文本 */
  placeholder?: string;
  /** 选项数据源：同步返回 EnumOption[]（字典由使用方预先加载） */
  optionsSource: EnumOptionsSource;
  /** 是否可清空，默认 true */
  clearable?: boolean;
  /** 是否多选；默认 false */
  multiple?: boolean;
}

/**
 * YsEnumFilterItem：枚举单字段查询条件控件，支持单选与多选。
 * 选项由 optionsSource 异步加载；单选使用声明方 op，多选自动派生 Equals / In。
 */
export const YsEnumFilterItem = forwardRef<FilterItemApi, EnumFilterItemProps>(
  function YsEnumFilterItem(props, ref) {
    const { value, setValue, filter, reset } = useEnumFilterItem({
      op: props.op,
      propertyPath: props.propertyPath,
      defaultValue: props.defaultValue as never,
      multiple: props.multiple,
    });

    // 选项直接来自传入的数组（字典由使用方预先加载），父级更新时自动重算
    const selectOptions = useMemo(
      () =>
        props.optionsSource.map((opt) => ({
          label: opt.label,
          value: opt.value as string | number,
        })),
      [props.optionsSource],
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

    return (
      <YsFilterItemLayout label={props.label} api={api}>
        {props.multiple ? (
          <Select
            mode="multiple"
            value={Array.isArray(value) ? (value as (string | number)[]) : []}
            options={selectOptions}
            onChange={(v: (string | number)[]) => setValue(v)}
            placeholder={props.placeholder}
            allowClear={props.clearable ?? true}
          />
        ) : (
          <Select
            value={(value ?? undefined) as string | number | undefined}
            options={selectOptions}
            onChange={(v: string | number) => setValue(v ?? null)}
            placeholder={props.placeholder}
            allowClear={props.clearable ?? true}
          />
        )}
      </YsFilterItemLayout>
    );
  },
);
