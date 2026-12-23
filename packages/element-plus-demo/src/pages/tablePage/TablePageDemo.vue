<script setup lang="ts">
import { ref, shallowRef } from "vue";
import {
  constData,
  getValueByPath,
  loadLocalStorageSortConfig,
  Operator,
  saveLocalStorageSortConfig,
  type LoadDataFunc,
  type OrderByInfo,
  type TableApi,
} from "@ys-knife-crud/core";
import { YsTablePage, YsTextFilterItem, YsViewModeSwitch, YsRowSelectionSwitch } from "@ys-knife-crud/element-plus";
import { ElMessage } from "element-plus";
import { createExcelJsExportApiFunc } from "@ys-knife-crud/export-exceljs";
import DemoPageLayout from "../shared/DemoPageLayout.vue";
import { manyRows, metaFun } from "../shared/demoData";
import { useLocalCustomConfig } from "../shared/useLocalCustomConfig";
import { tableCommands } from "../shared/tableCommands";

defineEmits<{
  (e: "back"): void;
}>();

/** YsTablePage 实例引用（暴露 table: TableApi / filterPanel: {filter, reset, mode}） */
const pageRef = shallowRef<{
  table: TableApi | null;
  filterPanel: { filter: { toString(): string; isEmpty(): boolean }; mode: { value: "simple" | "advanced" }; reset: () => void } | null;
} | null>(null);

const lastFilterString = ref<string>("");
/** 是否显示查询面板中各条件的 label（透传给 YsTablePage 的 showLabel） */
const showFilterLabel = ref<boolean>(true);
/** 命令栏 actions 按钮尺寸（undefined = 不设置，沿用框架默认） */
const commandBarSize = ref<"small" | "large" | undefined>(undefined);
/** el-select 用空串表示「不设置」 */
function onCommandBarSizeChange(value: string): void {
  commandBarSize.value = value === "" ? undefined : (value as "small" | "large");
}
/** 最近一次请求携带的排序（用于演示 orderByObj 链路） */
const lastOrderBy = ref<string>("");

/** 列设置持久化（独立 localStorage key，与其它演示页互不覆盖） */
const { loadCustomConfigFun, saveCustomConfigFun } = useLocalCustomConfig(
  "yk-crud-demo-table-page",
);

/** 用户自定义排序持久化（独立 key）：保存后查询优先使用它，覆盖页面固定 orderBy */
const loadSortConfigFun = loadLocalStorageSortConfig("yk-crud-demo-table-page-sort");
const saveSortConfigFun = saveLocalStorageSortConfig("yk-crud-demo-table-page-sort");

/** 真实导出实现（ExcelJS），由命令栏右对齐的「导出 Excel」经 TableApi 驱动 */
const exportorFunc = createExcelJsExportApiFunc();

/**
 * 解析单条件 FilterInfo.toString()（`name contains "VALUE"`）中的 contains 值。
 * core 未公开 FilterInfo 求值器，demo 仅演示简单模式姓名过滤——真实项目里 dataFun
 * 通常把 filter 透传给后端，不在前端求值。
 * 注意：FilterInfo 的右值是 Constant，其 toString 用 JSON.stringify 包裹
 * （字符串值会带双引号），这里用 JSON.parse 反解一次还原原始值。
 */
function extractContains(s: string): string {
  const m = /contains\s+(.+)$/i.exec(s);
  const raw = m?.[1]?.trim() ?? "";
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "string" ? parsed : raw;
  } catch {
    return raw;
  }
}

/**
 * demo 侧按 orderByObj 排序（真实项目把 orderBy 透传后端，不在前端排）。
 * OrderByInfo.toString() 形如 `age.desc(),name.asc()`，这里解析后逐个字段比较。
 */
function applyOrderBy<T>(rows: T[], orderBy?: OrderByInfo): T[] {
  const text = orderBy?.toString().trim();
  if (!text) return rows;
  const specs = text
    .split(",")
    .map((segment) => {
      const matched = /^(.+)\.(asc|desc)\(\)$/.exec(segment.trim());
      return matched ? { path: matched[1]!, desc: matched[2] === "desc" } : null;
    })
    .filter((spec): spec is { path: string; desc: boolean } => spec !== null);
  if (specs.length === 0) return rows;
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      const av = getValueByPath(a as Record<string, unknown>, spec.path) as
        | number
        | string
        | null
        | undefined;
      const bv = getValueByPath(b as Record<string, unknown>, spec.path) as
        | number
        | string
        | null
        | undefined;
      if (av === bv) continue;
      if (av === null || av === undefined) return -1;
      if (bv === null || bv === undefined) return 1;
      const result = av < bv ? -1 : 1;
      return spec.desc ? -result : result;
    }
    return 0;
  });
}

/**
 * 增强签名 dataFun：(req, signal) => Promise<PagedList>，当前查询条件在 req.filterObj。
 * YsTablePage 自动把 filterPanel 的查询条件注入 filterObj，并回第 1 页重载。
 * 这里按 name contains 在前端过滤 manyRows，并按 orderByObj 排序，
 * 证明 filter / orderBy → table 的自动联动。
 */
const dataFun: LoadDataFunc = (req, signal) => {
  lastOrderBy.value = req.orderByObj?.toString() || "(none)";
  const filter = req.filterObj;
  const rows = !filter || filter.isEmpty()
    ? manyRows
    : manyRows.filter((r) => r.name.includes(extractContains(filter.toString())));
  return constData(applyOrderBy(rows, req.orderByObj))(req, signal);
};

/** 搜索事件：YsTablePage 已据此重载表格，这里仅记录 filter 字符串用于展示 */
function onSearch(filter: { toString(): string; isEmpty(): boolean }): void {
  lastFilterString.value = filter.isEmpty() ? "(empty)" : filter.toString();
}

function onReset(): void {
  lastFilterString.value = "";
}
</script>

<template>
  <DemoPageLayout
    title="查询 + 命令 + 表格三合一（YsTablePage 自动联动）"
    hint="YsTablePage 把 YsFilterPanel + YsCommandBar + YsTable 收敛为一个组件，并自动接好 filterPanel 的查询条件到 table 的数据加载：dataFun 用增强签名 (req, filter, signal)，搜索 / 重置时自动回第 1 页重载。commandBar 左侧表级命令 + 内置选中提示条，右侧 align:right 的导出 Excel / 列设置命令（视图切换等见「表格/卡片/列表视图切换」页）。姓名框输入片段（如 User1、5）→ 回车或点查询，表格仅显示匹配行并回第 1 页。"
    @back="$emit('back')"
  >
    <div class="table-page-demo__switch">
      <el-switch
        v-model="showFilterLabel"
        active-text="显示查询标签"
        inactive-text="隐藏查询标签"
      />
      <span class="table-page-demo__label">命令按钮尺寸</span>
      <el-select
        :model-value="commandBarSize ?? ''"
        size="small"
        style="width: 150px"
        @change="onCommandBarSizeChange"
      >
        <el-option label="默认（不设置）" value="" />
        <el-option label="small" value="small" />
        <el-option label="large" value="large" />
      </el-select>
    </div>

    <ys-table-page
      ref="pageRef"
      :meta-fun="metaFun"
      :data-fun="dataFun"
      :actions="tableCommands"
      :show-label="showFilterLabel"
      :command-bar-size="commandBarSize"
      :load-custom-config-fun="loadCustomConfigFun"
      :save-custom-config-fun="saveCustomConfigFun"
      :load-sort-config-fun="loadSortConfigFun"
      :save-sort-config-fun="saveSortConfigFun"
      :exportor-func="exportorFunc"
      :page-size="10"
      show-checkbox
      @search="onSearch"
      @reset="onReset"
    >
      <!-- filter items：经 YsTablePage 默认插槽透传给 filterPanel -->
      <ys-text-filter-item
        label="姓名（contains）"
        property-path="name"
        :op="Operator.Contains"
        placeholder="输入姓名片段，如 User1、5"
      />

      <!-- 命令栏左侧插槽：视图切换按钮组 + 选择行开关（宽度按内容，紧靠最左侧） -->
      <template #command-bar-left>
        <YsViewModeSwitch :table="pageRef?.table ?? null" />
        <YsRowSelectionSwitch :table="pageRef?.table ?? null" />
      </template>

      <!-- 命令栏右侧插槽：自定义内容（宽度按内容，紧靠最右侧） -->
      <template #command-bar-right>
        <el-button size="small" @click="ElMessage.info('来自右侧插槽的按钮')">
          右侧插槽
        </el-button>
      </template>

      <template #card="{ row }">
        <div class="user-card">
          <div class="user-card__name">{{ row.name }} <span class="user-card__id">#{{ row.id }}</span></div>
          <div class="user-card__meta">{{ row.email }} · {{ row.age }} 岁</div>
        </div>
      </template>
      <template #list="{ row }">
        <div class="user-card">
          <span class="user-card__name">{{ row.name }}</span>
          <span class="user-card__meta">{{ row.email }} · {{ row.age }} 岁 · #{{ row.id }}</span>
        </div>
      </template>
    </ys-table-page>

    <div class="table-page-demo__info">
      <p>
        当前 FilterInfo.toString()：
        <code>{{ pageRef?.filterPanel?.filter?.toString() || "(empty)" }}</code>
      </p>
      <p v-if="lastFilterString">
        上次查询提交的 FilterInfo：<code>{{ lastFilterString }}</code>
      </p>
      <p>
        最近一次请求的 orderByObj：<code>{{ lastOrderBy || "(none)" }}</code>
        （操作菜单 →「排序设置」可自定义多字段排序，保存后优先于页面固定 orderBy）
      </p>
    </div>
  </DemoPageLayout>
</template>

<style scoped>
/* 「隐藏查询标签」开关 + 命令按钮尺寸选择 */
.table-page-demo__switch {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.table-page-demo__label {
  font-size: 13px;
  color: #909399;
}

/* 卡片 / 列表视图的简单内容 */
.user-card__name {
  font-weight: 600;
}

.user-card__id {
  margin-left: 4px;
  color: #909399;
  font-weight: 400;
  font-size: 0.85em;
}

.user-card__meta {
  margin-top: 4px;
  color: #909399;
  font-size: 12px;
}

.table-page-demo__info {
  margin-top: 16px;
  padding: 12px 16px;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 4px;
  font-size: 0.92em;
}

.table-page-demo__info p {
  margin: 4px 0;
  color: var(--el-text-color-regular, #606266);
}

code {
  background: #eef2f7;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 0.9em;
}
</style>
