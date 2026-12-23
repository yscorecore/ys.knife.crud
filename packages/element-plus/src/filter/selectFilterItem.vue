<script setup lang="ts">
import { computed, ref } from "vue";
import { FilterInfo, type FilterItemApi, type SelectFilterOption } from "@ys-knife-crud/core";
import YsFilterItemLayout from "./filterItemLayout.vue";

defineOptions({ name: "YsSelectFilterItem" });
const props = withDefaults(defineProps<{
  label: string;
  options: readonly SelectFilterOption[];
  defaultValue?: number | number[] | null;
  placeholder?: string;
  clearable?: boolean;
  multiple?: boolean;
  /** 多选时可自定义条件组合，默认使用 OR。参数为选项下标。 */
  combineFilters?: (indices: number[]) => FilterInfo | null;
}>(), { clearable: true, multiple: false });
const emit = defineEmits<{ (e: "change", value: number | number[] | null): void }>();

function initial(): number | number[] | null {
  if (props.multiple) return Array.isArray(props.defaultValue) ? [...props.defaultValue] : [];
  return typeof props.defaultValue === "number" ? props.defaultValue : null;
}
const value = ref<number | number[] | null>(initial());
const filterInfo = computed<FilterInfo | null>(() => {
  if (Array.isArray(value.value)) {
    const indices = value.value.filter(i => props.options[i] != null);
    if (!indices.length) return null;
    if (props.combineFilters) return props.combineFilters(indices);
    const filters = indices.map(i => props.options[i]!.filter);
    return filters.length === 1 ? filters[0]! : FilterInfo.createOr(...filters);
  }
  return value.value == null ? null : props.options[value.value]?.filter ?? null;
});
function reset() { value.value = initial(); }
const selectValue = computed({
  get: () => value.value,
  set: (next: unknown) => {
    value.value = Array.isArray(next) ? next as number[] : typeof next === "number" ? next : null;
    emit("change", value.value);
  },
});
const api = { get filter() { return filterInfo.value; }, reset } as FilterItemApi;
defineExpose(api);
</script>

<template>
  <YsFilterItemLayout :label="label" :api="api">
    <el-select v-model="selectValue" :multiple="multiple" :placeholder="placeholder" :clearable="clearable">
      <el-option v-for="(opt, index) in options" :key="index" :label="opt.label" :value="index" />
    </el-select>
  </YsFilterItemLayout>
</template>
