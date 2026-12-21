<script setup lang="ts">
import { computed } from "vue";
import type { PropType } from "vue";
import type { TableAction, TableApi } from "@ys-knife-crud/core";
import YsSelectionBar from "../table/selectionBar.vue";

/**
 * 表格级命令面板（commandBar）：数据驱动渲染表级命令按钮 + 内置选中提示条。
 *
 * 与行操作列（rowActionsColumn）对照：
 *  - rowActionsColumn 渲染的是行级命令（Action<T>，execute 接收 item + table）；
 *  - commandBar 渲染的是表级命令（TableAction，execute 只接收 table），作用域为整个表格。
 *
 * 三段式布局：
 *  [leftbar 插槽（按内容宽度）] [actions（flex:1 占满剩余）] [rightbar 插槽（按内容宽度）]
 * actions 内部依次渲染：align !== 'right' 的命令 → 内置 SelectionBar → align === 'right' 的命令
 * （右侧命令 margin-left:auto，换行时仍恒定居 actions 最右）。
 * 原默认插槽已移除，等价能力请用 rightbar 插槽。
 *
 * table 允许为 null——未就绪时按钮照常渲染，点击被忽略；选中提示条待 table 就绪后才出现。
 *
 * 内置表格操作下拉（刷新/导出/列设置/视图切换等）不再由 commandBar 自动渲染——
 * 需要时请作为 TableAction 自行加入（可设 align: 'right' 放到右侧），
 * 或在 leftbar / rightbar 中放置自定义按钮 / YsTableActionMenuButton。
 */
const props = defineProps({
  /** 表级命令列表，每条渲染为一个 el-button（type/plain/icon/desc/align），click 调 execute(table) */
  actions: { type: Array as PropType<TableAction[]>, required: true, default: () => [] },
  /** 当前表格实例；允许 null（表格未挂载时按钮仍可渲染，点击不执行，选中提示条隐藏） */
  table: { type: Object as PropType<TableApi | null>, default: null },
  /** actions 命令按钮尺寸；不传（默认）表示沿用 el-button 默认尺寸 */
  size: { type: String as PropType<"small" | "default" | "large" | undefined>, default: undefined },
});

defineSlots<{
  /** 左侧区域（宽度按内容，不伸缩），如视图切换 / 选择开关 */
  leftbar?: () => unknown;
  /** 右侧区域（宽度按内容，不伸缩），原默认插槽的语义迁移到这里 */
  rightbar?: () => unknown;
}>();

/** 左侧命令组：align 非 right（含未设置）且 show 未返回 false 的命令 */
const leftActions = computed(() =>
  props.actions.filter(
    (a) => a.align !== "right" && (props.table == null || a.show?.(props.table) !== false),
  ),
);
/** 右侧命令组：align === right 且 show 未返回 false 的命令，margin-left:auto 推到最右 */
const rightActions = computed(() =>
  props.actions.filter(
    (a) => a.align === "right" && (props.table == null || a.show?.(props.table) !== false),
  ),
);

/** 不可用：table 就绪且 enable 显式返回 false（table 为 null 时按钮照常渲染、点击被忽略） */
function isDisabled(action: TableAction): boolean {
  return props.table != null && action.enable?.(props.table) === false;
}
</script>

<template>
  <div class="yk-command-bar">
    <!-- 左侧插槽：宽度按内容，不伸缩 -->
    <div v-if="$slots.leftbar" class="yk-command-bar__bar">
      <slot name="leftbar" />
    </div>
    <!-- 中间命令区：flex:1 占满剩余宽度；内部依次为左命令 → 选中提示条 → 右命令 -->
    <div class="yk-command-bar__actions">
      <el-button
        v-for="action in leftActions"
        :key="action.name"
        :type="action.type === 'default' ? undefined : action.type"
        :size="props.size"
        :plain="action.plain"
        :disabled="isDisabled(action)"
        @click="props.table && action.execute(props.table)"
      >
        <component v-if="action.icon" :is="action.icon" class="yk-command-bar__icon" />
        {{ action.desc }}
      </el-button>
      <!-- 内置选中提示条：table 有选中行时自动显示（SelectionBar 内部 count>0 才渲染），
           全选/反选仅当前页，清空含跨页 -->
      <YsSelectionBar
        v-if="props.table"
        :count="props.table.selectedRows.length"
        @select-all="props.table?.selectAllOnPage()"
        @invert="props.table?.invertSelectionOnPage()"
        @clear="props.table?.clearSelection()"
      />
      <!-- 右侧命令组：align=right 的命令，margin-left:auto 推到命令区最右，换行时仍恒定居最右 -->
      <div v-if="rightActions.length" class="yk-command-bar__right">
        <el-button
          v-for="action in rightActions"
          :key="action.name"
          :type="action.type === 'default' ? undefined : action.type"
          :size="props.size"
          :plain="action.plain"
          :disabled="isDisabled(action)"
          @click="props.table && action.execute(props.table)"
        >
          <component v-if="action.icon" :is="action.icon" class="yk-command-bar__icon" />
          {{ action.desc }}
        </el-button>
      </div>
    </div>
    <!-- 右侧插槽：宽度按内容，不伸缩 -->
    <div v-if="$slots.rightbar" class="yk-command-bar__bar">
      <slot name="rightbar" />
    </div>
  </div>
</template>

<style scoped>
/* 命令面板容器：flex 流式布局，宽度不足时整体换行 */
.yk-command-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin: 12px 0;
}

/* 中间命令区：flex:1 占满左右插槽之外的剩余宽度 */
.yk-command-bar__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  flex: 1 1 auto;
  min-width: 0;
}

/* 左右插槽区域：宽度按内容，不伸缩 */
.yk-command-bar__bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  flex: 0 0 auto;
}

/* 右侧命令组：margin-left:auto 推到面板最右端，换行时仍恒定居最右 */
.yk-command-bar__right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-left: auto;
}

/* 命令按钮图标与文字对齐（el-button 内 inline-flex，图标经 margin-right + vertical-align 微调） */
.yk-command-bar__icon {
  margin-right: 4px;
  vertical-align: -2px;
}
</style>
