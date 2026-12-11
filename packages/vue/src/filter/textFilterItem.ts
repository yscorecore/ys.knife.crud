import { computed, inject, onScopeDispose, ref, watch } from "vue";
import { filter, con, Operator } from "@ys-knife-crud/core";
import type { FilterInfo } from "@ys-knife-crud/core";
import { FilterPanelSearchOnChangeKey, SEARCH_ON_CHANGE_TEXT_DEBOUNCE } from "./filterPanel";

/**
 * 文本（string）单字段查询条件逻辑：UI 库无关。
 *
 * 设计原则：每个具体 FilterItem 组件（Text/Number/Date/DateRange/Bool...）只负责
 * 自己的一种类型，不在一个 composable 里实现 type 工厂模式；后续追加新类型时新建对应的
 * useXxxFilterItem + XxxFilterItemProps。
 *
 * - value 为 string，op 由声明方指定（常为 Contains）
 * - 值为空（null/空串/纯空白）时 filterInfo 返回 null（表示「无查询条件」，
 *   由 panel 端聚合时直接跳过，不参与 createAnd）
 * - 非空时 filterInfo 返回 filter(propertyPath, op, con(value))；
 *   con 把原始值包装成 Constant（ys.knife.query.js 的标准右值类型）
 *
 * 去抖：输入类控件不适合每次按键都触发查询。当所属 panel 开启 searchOnChange 时，
 * 参与聚合/查询的值改为「值稳定 SEARCH_ON_CHANGE_TEXT_DEBOUNCE 毫秒后」才提交
 * （debouncedValue），期间 panel 聚合结果不变；点「查询」/「重置」前 panel 会调
 * flush() 立即落盘。未开启 searchOnChange 或脱离 panel 单独使用时为即时生效。
 *
 * 返回结构供 TextFilterItem.vue 组装成 FilterItemApi（filter 是 getter 读 computed.value，
 * 使 panel 端的 filter computed 能 track 到本 item 的 value 变化）；value ref 留给模板 v-model 用。
 */

/**
 * 文本 FilterItem 的 props 契约：composable 与 element-plus 组件共享。
 * 不在 core 层定义通用 FilterItemProps，因各类型 props 字段差异较大
 * （daterange 不需要 op、date 需要 valueFormat、number 可能需要 min/max 等）。
 */
export interface TextFilterItemProps {
  /** 运算符；缺省 Operator.Equals，也可传 Contains/StartsWith/EndsWith 等 */
  readonly op?: Operator;
  /** 实体属性路径（FilterInfo.left），如 "name" / "user.name" */
  readonly propertyPath: string;
  /** 初始值；缺省为空字符串 */
  readonly defaultValue?: string;
}

export function useTextFilterItem(props: TextFilterItemProps) {
  const initial = typeof props.defaultValue === "string" ? props.defaultValue : "";
  const value = ref<string>(initial);
  /** 参与聚合的值：searchOnChange 时滞后于 value（去抖），否则与 value 同步 */
  const debouncedValue = ref<string>(initial);

  /** panel 是否开启「控件变化立即查询」；未注入时为 null（视为关闭） */
  const searchOnChange = inject(FilterPanelSearchOnChangeKey, null);

  let timer: ReturnType<typeof setTimeout> | null = null;

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  /** 立即把当前输入值提交为聚合值（「查询」「重置」或关闭去抖时用） */
  function flush(): void {
    clearTimer();
    debouncedValue.value = value.value;
  }

  watch(
    value,
    () => {
      // 未开启 searchOnChange：保持即时生效，聚合结果随输入同步变化
      if (!searchOnChange?.value) {
        flush();
        return;
      }
      // 开启 searchOnChange：值稳定 SEARCH_ON_CHANGE_TEXT_DEBOUNCE 后才提交
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        debouncedValue.value = value.value;
      }, SEARCH_ON_CHANGE_TEXT_DEBOUNCE);
    },
    { flush: "sync" },
  );

  onScopeDispose(clearTimer);

  function isEmpty(v: string): boolean {
    return v == null || v.trim() === "";
  }

  const filterInfo = computed<FilterInfo | null>(() => {
    if (isEmpty(debouncedValue.value)) return null;
    return filter(props.propertyPath, props.op ?? Operator.Equals, con(debouncedValue.value));
  });

  function reset(): void {
    value.value = initial;
    // reset 立即落盘：避免去抖期间残留旧条件
    debouncedValue.value = initial;
    clearTimer();
  }

  return { value, filter: filterInfo, reset, flush };
}
