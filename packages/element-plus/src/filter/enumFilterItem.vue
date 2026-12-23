<script setup lang="ts">
import { computed, ref, type PropType } from "vue";
import { Operator, enumSelectOptions, enumSelectDefault, enumSelectMultiple,
  type EnumOptionsSource, type FilterItemApi } from "@ys-knife-crud/core";
import YsSelectFilterItem from "./selectFilterItem.vue";

defineOptions({ name: "YsEnumFilterItem" });
const props = defineProps({
  label: { type: String, required: true },
  op: { type: String as PropType<Operator>, default: Operator.Equals },
  propertyPath: { type: String, required: true },
  defaultValue: { type: [String, Number, Boolean, Array] as PropType<string | number | boolean | (string | number | boolean)[] | null>, default: null },
  placeholder: String,
  optionsSource: { type: Array as PropType<EnumOptionsSource>, required: true },
  clearable: { type: Boolean, default: true },
  multiple: { type: Boolean, default: false },
});
const child = ref<FilterItemApi | null>(null);
const options = computed(() => enumSelectOptions(props.optionsSource, props.propertyPath, props.multiple ? Operator.Equals : props.op));
const initial = computed(() => enumSelectDefault(props.optionsSource, props.defaultValue, props.multiple));
function combine(indices: number[]) { return enumSelectMultiple(props.optionsSource, props.propertyPath, indices); }
const api = { get filter() { return child.value?.filter ?? null; }, reset() { child.value?.reset(); } } as FilterItemApi;
defineExpose(api);
</script>

<template>
  <YsSelectFilterItem ref="child" :label="label" :options="options" :default-value="initial"
    :multiple="multiple" :combine-filters="combine" :placeholder="placeholder" :clearable="clearable" />
</template>
