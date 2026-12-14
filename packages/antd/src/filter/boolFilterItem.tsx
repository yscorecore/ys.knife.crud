import { forwardRef, useImperativeHandle, useMemo } from "react";
import { Select } from "antd";
import { fromBool } from "@ys-knife-crud/core";
import type { FilterItemApi, Operator } from "@ys-knife-crud/core";
import { useBoolFilterItem } from "@ys-knife-crud/react";
import { YsFilterItemLayout } from "./filterItemLayout";
import "./enumFilterItem.css";

export interface BoolFilterItemProps {
  /** 显示标签（渲染在控件上方） */
  label: string;
  /** 实体属性路径（FilterInfo.left），如 "enabled" */
  propertyPath: string;
  /** 运算符；缺省 Operator.Equals */
  op?: Operator;
  /** 初始值；缺省 null（未选）。传 false 表示默认「否」 */
  defaultValue?: boolean | null;
  /** 选中 true 时显示的文案，默认 "是" */
  trueLabel?: string;
  /** 选中 false 时显示的文案，默认 "否" */
  falseLabel?: string;
  /** 占位文本 */
  placeholder?: string;
  /** 是否可清空，默认 true */
  clearable?: boolean;
}

/**
 * YsBoolFilterItem：布尔单字段查询条件控件（是/否、启用/禁用等二值字段）。
 *
 * 与 YsEnumFilterItem 同源：布尔就是「固定两项的枚举」，选项由 core 的
 * fromBool(trueLabel, falseLabel) 构造（value 固定 true / false），
 * 过滤交给 useBoolFilterItem（未选返回 null，选中按 op ?? Equals 生成 filter）。
 */
export const YsBoolFilterItem = forwardRef<FilterItemApi, BoolFilterItemProps>(
  function YsBoolFilterItem(props, ref) {
    const { value, setValue, filter, reset } = useBoolFilterItem({
      propertyPath: props.propertyPath,
      op: props.op,
      defaultValue: props.defaultValue,
    });

    // 两个文案 → 选项：antd Select 的 value 类型不含 boolean，运行时按值比较即可
    const selectOptions = useMemo(
      () =>
        fromBool(props.trueLabel ?? "是", props.falseLabel ?? "否").map((opt) => ({
          label: opt.label,
          value: opt.value as unknown as string | number,
        })),
      [props.trueLabel, props.falseLabel],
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
        <Select
          value={(value ?? undefined) as unknown as string | undefined}
          options={selectOptions}
          onChange={(v: string | number) =>
            setValue(v == null ? null : (v as unknown as boolean))
          }
          placeholder={props.placeholder ?? "请选择"}
          allowClear={props.clearable ?? true}
        />
      </YsFilterItemLayout>
    );
  },
);
