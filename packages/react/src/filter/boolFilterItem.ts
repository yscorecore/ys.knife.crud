import { useCallback, useMemo, useState } from "react";
import { filter as filterFn, con, Operator } from "@ys-knife-crud/core";
import type { FilterInfo, Operator as OperatorType } from "@ys-knife-crud/core";

/**
 * 布尔（boolean）单字段查询条件逻辑：UI 库无关（与 Vue 版 useBoolFilterItem 对应）。
 *
 * 布尔是「固定两项的枚举」：选项由 core 的 fromBool(trueLabel, falseLabel) 构造，
 * 本 composable 只关心布尔值本身的选中与过滤。
 *
 * - value 为 boolean | null（null=未选）；false 是合法选中值
 * - 未选时 filter 返回 null；选中时 filter(propertyPath, op ?? Equals, con(value))
 */
export interface BoolFilterItemProps {
  /** 实体属性路径（FilterInfo.left） */
  readonly propertyPath: string;
  /** 初始值；缺省 null（未选） */
  readonly defaultValue?: boolean | null;
  /** 运算符；缺省 Operator.Equals */
  readonly op?: OperatorType;
}

export interface BoolFilterItemState {
  value: boolean | null;
  setValue: (value: boolean | null) => void;
  filter: FilterInfo | null;
  reset: () => void;
}

/** 初始值归一：只接受真正的 boolean，其余（undefined/null）视为未选 */
function initialValue(v: boolean | null | undefined): boolean | null {
  return typeof v === "boolean" ? v : null;
}

export function useBoolFilterItem(props: BoolFilterItemProps): BoolFilterItemState {
  const initial = initialValue(props.defaultValue);
  const [value, setValue] = useState<boolean | null>(initial);

  const filter = useMemo<FilterInfo | null>(() => {
    // false 是合法选中值，只有 null/undefined 才视为未选
    if (value == null) return null;
    // con 的类型签名不覆盖 boolean（运行时可正常包装），断言绕过静态检查
    return filterFn(
      props.propertyPath,
      props.op ?? Operator.Equals,
      con(value as unknown as string),
    );
  }, [value, props.propertyPath, props.op]);

  const reset = useCallback((): void => setValue(initial), [initial]);

  return { value, setValue, filter, reset };
}
