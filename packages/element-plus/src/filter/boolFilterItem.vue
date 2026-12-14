<script setup lang="ts">
import { computed, type PropType } from "vue";
import { Operator, fromBool } from "@ys-knife-crud/core";
import type { EnumOption, FilterItemApi } from "@ys-knife-crud/core";
import { useBoolFilterItem, type BoolFilterItemProps } from "@ys-knife-crud/vue";
import YsFilterItemLayout from "./filterItemLayout.vue";

// 组件名统一带 ys 前缀：模板中以 <ys-bool-filter-item>（或 <YsBoolFilterItem>）使用。
defineOptions({ name: "YsBoolFilterItem" });

/**
 * YsBoolFilterItem：布尔单字段查询条件控件（是/否、启用/禁用等二值字段）。
 *
 * 设计原则：与 YsEnumFilterItem 同源——布尔就是「固定两项的枚举」，
 * 因此内部用 core 的 fromBool(trueLabel, falseLabel) 把两个文案转换成
 * EnumOption[]（[{label: trueLabel, value: true}, {label: falseLabel, value: false}]），
 * 再交给统一的 el-select 渲染与 useBoolFilterItem 过滤，不重复实现选项组装逻辑。
 *
 * - 值：true / false / null（null=未选），false 是合法选中值，不会被当成空条件
 * - 未选时 filterInfo 返回 null（panel 端聚合时跳过）
 * - 选中时 filter(propertyPath, op, con(value))，op 缺省 Operator.Equals
 * - 选择型控件，变化即生效（非文本，无去抖）
 */
const props = defineProps({
  /** 显示标签（渲染在控件上方） */
  label: { type: String, required: true },
  /** 实体属性路径（FilterInfo.left），如 "enabled" / "user.isActive" */
  propertyPath: { type: String, required: true },
  /** 运算符；缺省 Operator.Equals（字符串 enum 跨包用 String as PropType<Operator>） */
  op: { type: String as PropType<Operator>, required: false, default: Operator.Equals },
  /** 初始值；缺省 null（未选）。传 false 表示默认「否」 */
  defaultValue: {
    type: Boolean as PropType<boolean | null>,
    required: false,
    default: null,
  },
  /** 选中 true 时显示的文案，默认 "是" */
  trueLabel: { type: String, default: "是" },
  /** 选中 false 时显示的文案，默认 "否" */
  falseLabel: { type: String, default: "否" },
  /** 占位文本 */
  placeholder: { type: String, required: false },
  /** 是否可清空，默认 true */
  clearable: { type: Boolean, default: true },
});

const { value, filter: filterInfo, reset } = useBoolFilterItem(props as BoolFilterItemProps);

/* el-select 的 v-model 在清空时写入 undefined，而 composable 只认 boolean|null，
 * 用可写 computed 归一：非 boolean 一律落成 null（未选）。 */
const selectValue = computed<boolean | null>({
  get: () => value.value,
  set: (v: unknown) => {
    value.value = typeof v === "boolean" ? v : null;
  },
});

/* 选项：两个文案 → EnumOption[]（value 固定 true / false），文案变化时自动重算 */
const options = computed<EnumOption[]>(() => fromBool(props.trueLabel, props.falseLabel));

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
    <el-select
      v-model="selectValue"
      :placeholder="placeholder"
      :clearable="clearable"
    >
      <el-option
        v-for="opt in options"
        :key="String(opt.value)"
        :value="opt.value"
        :label="opt.label"
      />
    </el-select>
  </YsFilterItemLayout>
</template>

<style scoped></style>
