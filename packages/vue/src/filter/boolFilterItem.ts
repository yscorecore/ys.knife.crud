import { computed, ref } from "vue";
import { filter, con, Operator } from "@ys-knife-crud/core";
import type { FilterInfo } from "@ys-knife-crud/core";

/**
 * 布尔（boolean）单字段查询条件逻辑：UI 库无关（与 React 版 useBoolFilterItem 对应）。
 *
 * 与枚举（enum）的关系：布尔本质是「固定两项的枚举」，选项由 core 的
 * fromBool(trueLabel, falseLabel) 构造（value 固定 true / false，label 由调用方指定），
 * 因此本 composable 只关心布尔值本身的选中与过滤，不关心两个 label 文案。
 *
 * - value 为 boolean | null（null 表示未选）
 * - 值为 null 时 filterInfo 返回 null（表示「无查询条件」，panel 端聚合时跳过）
 * - 非空时 filter(propertyPath, op, con(value))；false 也是合法值，不会被当成空
 * - op 缺省 Operator.Equals
 *
 * 文本去抖 / 立即查询（searchOnChange）与其它非文本控件一致：布尔是选择型控件，
 * 变化即生效，无需 flush 与去抖。
 */

export interface BoolFilterItemProps {
  /** 实体属性路径（FilterInfo.left），如 "enabled" / "user.isActive" */
  readonly propertyPath: string;
  /** 初始值；缺省 null（未选）。传 false 表示默认「否」 */
  readonly defaultValue?: boolean | null;
  /** 运算符；缺省 Operator.Equals */
  readonly op?: Operator;
}

/** 初始值归一：只接受真正的 boolean，其余（undefined/null）视为未选 */
function initialValue(v: boolean | null | undefined): boolean | null {
  return typeof v === "boolean" ? v : null;
}

export function useBoolFilterItem(props: BoolFilterItemProps) {
  const value = ref<boolean | null>(initialValue(props.defaultValue));

  const filterInfo = computed<FilterInfo | null>(() => {
    // false 是合法选中值，只有 null/undefined 才视为未选（el-select 清空时写 undefined）
    if (value.value == null) return null;
    // con 的 ValueType 类型签名只覆盖 string/number/(string|null)[] 等，
    // 布尔值运行时可正常包装为 Constant，这里断言绕过静态检查
    return filter(
      props.propertyPath,
      props.op ?? Operator.Equals,
      con(value.value as unknown as string),
    );
  });

  function reset(): void {
    value.value = initialValue(props.defaultValue);
  }

  return { value, filter: filterInfo, reset };
}
