<script setup lang="ts">
import { computed, type PropType } from "vue";
import type { FilterItemApi } from "@ys-knife-crud/core";
import { usePresetFilterItem, type PresetFilterOption } from "@ys-knife-crud/vue";
import YsFilterItemLayout from "./filterItemLayout.vue";

// 组件名统一带 ys 前缀：模板中以 <ys-preset-filter-item>（或 <YsPresetFilterItem>）使用。
defineOptions({ name: "YsPresetFilterItem" });

/**
 * YsPresetFilterItem：预设条件筛选控件（标签式单选）。
 *
 * 与 YsEnumFilterItem 的区别：不需要 propertyPath / optionsSource，
 * 每个选项自带一段完整的 FilterInfo（可以是多字段组合、不同运算符等），
 * 选中即套用；首项固定为 defaultText（默认「全部」），选中它时不产生查询条件。
 * 适合「我的订单」「本月新增」「文件类型」这类无法用单字段字典表达的快捷条件。
 *
 * - 选中某标签：filterInfo = 该选项的 FilterInfo
 * - 选中「全部」：filterInfo = null（panel 端聚合时跳过）
 * - 选择型控件，变化即生效（非文本，无去抖）
 */
const props = defineProps({
  /** 显示标签（渲染在控件上方） */
  label: { type: String, required: true },
  /** 「全部」选项文字，默认 "全部"；选中它时不产生 FilterInfo */
  defaultText: { type: String, default: "全部" },
  /** 选项：文字 + 该选项对应的预设查询条件 */
  options: {
    type: Array as PropType<PresetFilterOption[]>,
    required: true,
  },
});

const emit = defineEmits<{
  /** 选中项变化：index 为选项下标，null 表示选中了 defaultText（全部） */
  (e: "change", index: number | null): void;
}>();

const { value, filter: filterInfo, reset } = usePresetFilterItem(
  props as { options: readonly PresetFilterOption[] },
);

/** el-segmented 内部用 -1 表示「全部」，对外仍是 null */
const DEFAULT_VALUE = -1;

/** 首项固定「全部」，其余为业务选项；选项下标即选中值（文字允许重复，下标稳定） */
const segmentedOptions = computed<{ label: string; value: number }[]>(() => [
  { label: props.defaultText, value: DEFAULT_VALUE },
  ...props.options.map((opt, index) => ({ label: opt.label, value: index })),
]);

/* el-segmented 的 v-model 是 string | number：-1 归一回 null，并对外 emit change */
const segmentedValue = computed<string | number>({
  get: () => (value.value == null ? DEFAULT_VALUE : value.value),
  set: (next: string | number) => {
    const index = next === DEFAULT_VALUE ? null : Number(next);
    value.value = index;
    emit("change", index);
  },
});

/* 组装稳定 API 对象：filter 用 getter 读最新 computed，panel 端 filter computed 可 track 到值变化 */
const api = {
  get filter() {
    return filterInfo.value;
  },
  reset,
} as unknown as FilterItemApi;

defineExpose(api);
</script>

<template>
  <YsFilterItemLayout :label="label" :api="api">
    <el-segmented v-model="segmentedValue" size="small" :options="segmentedOptions" />
  </YsFilterItemLayout>
</template>

<style scoped></style>
