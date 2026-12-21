<script setup lang="ts">
import { computed, type PropType } from "vue";
import type { TableApi, ViewMode } from "@ys-knife-crud/core";

// 组件名统一带 ys 前缀：模板中以 <ys-view-mode-switch>（或 <YsViewModeSwitch>）使用。
defineOptions({ name: "YsViewModeSwitch" });

/**
 * YsViewModeSwitch：表格 / 卡片 / 列表视图切换按钮组。
 *
 * - 用 el-button-group 渲染，当前视图按钮为主色（primary）
 * - 可用视图由 TableApi.slotNames 推导：表格恒有，卡片 / 列表需表格声明了对应插槽
 * - 只有一种可用视图（或 table 尚未就绪）时整个按钮组不渲染
 * - 点击经 table.setViewMode(mode) 驱动，与「表格操作」菜单里的视图切换等价
 */
const props = defineProps({
  /** 当前表格实例；为 null 时不渲染（表格未挂载） */
  table: { type: Object as PropType<TableApi | null>, default: null },
  /** 按钮尺寸，默认 "small"（可选 "default" / "large"），两端取值一致 */
  size: {
    type: String as PropType<"small" | "default" | "large">,
    default: "small",
  },
  /** 「表格」按钮文案，默认 "表格" */
  tableText: { type: String, default: "表格" },
  /** 「卡片」按钮文案，默认 "卡片" */
  cardText: { type: String, default: "卡片" },
  /** 「列表」按钮文案，默认 "列表" */
  listText: { type: String, default: "列表" },
});

/** 按 slotNames 推导可用视图：表格恒有，卡片 / 列表需对应插槽存在 */
const modes = computed<ViewMode[]>(() => {
  if (!props.table) return [];
  const list: ViewMode[] = ["table"];
  if (props.table.slotNames.includes("card")) list.push("card");
  if (props.table.slotNames.includes("list")) list.push("list");
  return list;
});

/** 当前视图（table.viewMode 在 Vue 端是响应式的，切换后高亮自动更新） */
const current = computed<ViewMode>(() => props.table?.viewMode ?? "table");

function labelOf(mode: ViewMode): string {
  if (mode === "table") return props.tableText;
  if (mode === "card") return props.cardText;
  return props.listText;
}
</script>

<template>
  <el-button-group v-if="props.table && modes.length > 1">
    <el-button
      v-for="mode in modes"
      :key="mode"
      :size="props.size"
      :type="current === mode ? 'primary' : undefined"
      @click="props.table?.setViewMode(mode)"
    >
      {{ labelOf(mode) }}
    </el-button>
  </el-button-group>
</template>
