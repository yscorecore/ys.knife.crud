<script setup lang="ts">
import { computed, type PropType } from "vue";
import type { TableApi } from "@ys-knife-crud/core";

// 组件名统一带 ys 前缀：模板中以 <ys-row-selection-switch>（或 <YsRowSelectionSwitch>）使用。
defineOptions({ name: "YsRowSelectionSwitch" });

/**
 * YsRowSelectionSwitch：行选择开关。
 *
 * - 用 el-switch 渲染，右侧固定文案说明用途（默认「选择行」）
 * - 关闭 = 隐藏 checkbox 列（table.setSelectable(false)，会同时清空累计选中）
 * - 开启 = 显示 checkbox 列
 * - 尺寸默认 small；table 未就绪时不渲染
 */
const props = defineProps({
  /** 当前表格实例；为 null 时不渲染（表格未挂载） */
  table: { type: Object as PropType<TableApi | null>, default: null },
  /** 开关尺寸，默认 "small"（可选 "default" / "large"），两端取值一致 */
  size: {
    type: String as PropType<"small" | "default" | "large">,
    default: "small",
  },
  /** 开关右侧文案，默认 "选择行" */
  label: { type: String, default: "选择行" },
});

/** 当前是否处于选择模式（table.selectable 在 Vue 端响应式，切换后文案自动更新） */
const current = computed<boolean>(() => props.table?.selectable ?? false);

function onToggle(value: string | number | boolean): void {
  props.table?.setSelectable(value === true);
}
</script>

<template>
  <span v-if="props.table" style="display: inline-flex; align-items: center; gap: 6px">
    <el-switch
      :model-value="current"
      :size="props.size"
      @update:model-value="onToggle"
    />
    <span>{{ props.label }}</span>
  </span>
</template>
