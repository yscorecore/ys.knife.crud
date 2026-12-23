<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, type PropType, type Ref } from "vue";
import { ElMessage } from "element-plus";
import type {
  AggInfo,
  FilterInfo,
  LoadDataFunc,
  OrderByInfo,
  PagedList,
  SortConfig,
  SortItemConfig,
  TableAction,
  TableApi,
  TableProps as CoreTableProps,
  ViewMode,
} from "@ys-knife-crud/core";
import { buildOrderByInfo, combineFilter, emptyFilter } from "@ys-knife-crud/core";
import type { SavedQuery } from "../advancedFilter/advancedFilterContext";
import YsFilterPanel from "../filter/filterPanel.vue";
import YsCommandBar from "../commandBar/commandBar.vue";
import YsTableActionMenuButton from "../commandBar/tableActionMenuButton.vue";
import YsTable from "../table/table.vue";
import YsSortConfigDialog from "./sortConfigDialog.vue";

defineOptions({ name: "YsTablePage" });

const props = defineProps({
  metaFun: { type: Function as PropType<CoreTableProps["metaFun"]>, required: true },
  dataFun: { type: Function as PropType<LoadDataFunc>, required: true },
  /** 固定筛选条件（可为空）：与界面筛选按 AND 组合后交给 dataFun */
  filter: { type: Object as PropType<FilterInfo>, required: false },
  /** 固定排序条件（可为空）：作为 orderByObj 交给 dataFun；
   *  用户保存过自定义排序（非空）时被自定义排序覆盖 */
  orderBy: { type: Object as PropType<OrderByInfo>, required: false },
  /** 固定聚合条件（可为空）：作为 aggObj 交给 dataFun */
  agg: { type: Object as PropType<AggInfo>, required: false },
  rowActionsFunc: { type: Function as PropType<NonNullable<CoreTableProps["rowActionsFunc"]>>, required: false },
  pageSize: { type: Number, default: 20 },
  pageSizes: { type: Array as PropType<number[]>, default: () => [10, 20, 50, 100] },
  showCheckbox: { type: Boolean, default: false },
  columnResizable: { type: Boolean, default: true },
  stickyHeader: { type: Boolean, default: false },
  loadCustomConfigFun: { type: Function as PropType<NonNullable<CoreTableProps["loadCustomConfigFun"]>>, required: false },
  /** 业务预设的默认列设置/默认分页大小：首次使用或重置列设置后生效 */
  loadDefaultConfigFun: { type: Function as PropType<NonNullable<CoreTableProps["loadDefaultConfigFun"]>>, required: false },
  saveCustomConfigFun: { type: Function as PropType<NonNullable<CoreTableProps["saveCustomConfigFun"]>>, required: false },
  exportPageSize: { type: Number, default: 1000 },
  exportorFunc: { type: Function as PropType<NonNullable<CoreTableProps["exportorFunc"]>>, required: false },
  rowKey: { type: String, default: "id" },
  viewMode: { type: String as PropType<ViewMode>, default: "table" },
  actions: { type: Array as PropType<TableAction[]>, default: () => [] },
  /** 命令栏 actions 按钮尺寸；不传（默认）表示沿用 el-button 默认尺寸 */
  commandBarSize: {
    type: String as PropType<"small" | "default" | "large" | undefined>,
    default: undefined,
  },
  /** 是否渲染整个查询区（filter 面板 + 右侧 filter-extra），默认 true；false 时整行不渲染、不占位 */
  showFilter: { type: Boolean, default: true },
  showSearch: { type: Boolean, default: true },
  showReset: { type: Boolean, default: true },
  searchButtonText: { type: String, default: "查询" },
  resetButtonText: { type: String, default: "重置" },
  enableAdvancedFilter: { type: Boolean, default: false },
  showQuickQuery: { type: Boolean, default: false },
  quickQueries: { type: Array as PropType<SavedQuery[]>, default: undefined },
  loadQuickQueryFun: { type: Function as PropType<(signal?: AbortSignal) => Promise<SavedQuery[] | null>>, required: false },
  saveQuickQueryFun: { type: Function as PropType<(queries: SavedQuery[]) => Promise<void | SavedQuery[]>>, required: false },
  singleLine: { type: Boolean, default: false },
  /** 简单查询控件变化是否立即触发查询（文本输入去抖 500ms），默认 false（点「查询」才查） */
  searchOnChange: { type: Boolean, default: false },
  /** 加载用户自定义排序；返回 null 表示尚未保存过（回落到 orderBy） */
  loadSortConfigFun: {
    type: Function as PropType<(signal?: AbortSignal) => Promise<SortConfig | null>>,
    required: false,
  },
  /** 保存用户自定义排序（全量覆盖提交） */
  saveSortConfigFun: {
    type: Function as PropType<(config: SortConfig, signal?: AbortSignal) => Promise<void>>,
    required: false,
  },
  /** 是否在操作菜单中渲染内置「排序设置」入口，默认 true；
   *  关掉后能力仍在，外部可经 expose 的 openSortDialog() 打开 */
  showSortSetting: { type: Boolean, default: true },
  /** 是否显示查询面板中各条件的 label，默认 true；透传给内置 YsFilterPanel */
  showLabel: { type: Boolean, default: true },
});

type PagedResult = Awaited<ReturnType<CoreTableProps["dataFun"]>>;

const emit = defineEmits<{
  (e: "search", filter: FilterInfo): void;
  /** 重置（携带面板重置后的条件：子项可能带默认值，如默认日期区间） */
  (e: "reset", filter: FilterInfo): void;
  (e: "update:quickQueries", queries: SavedQuery[]): void;
  (e: "data-loaded", paged: PagedResult): void;
  (e: "update:viewMode", mode: ViewMode): void;
  (e: "update:showCheckbox", show: boolean): void;
  (e: "update:columnResizable", resizable: boolean): void;
  (e: "update:stickyHeader", sticky: boolean): void;
}>();

// 用 shallowRef 而非 ref：ref 的 UnwrapRef 经 keyof 会丢掉 FilterInfo 的 protected 成员，
// 导致 .value 退化成仅含公开方法的形状，无法再赋给 dataFun 的 FilterInfo 形参。
// shallowRef 不深解包，.value 保持完整的 FilterInfo 类型。
const currentFilter = shallowRef<FilterInfo>(emptyFilter());
const tableRef = shallowRef<TableApi | null>(null);
const filterPanelRef = ref<{
  /** 面板聚合后的当前条件（defineExpose 经 proxyRefs 已解包为 FilterInfo） */
  filter: FilterInfo;
  reset: () => void;
  mode: Ref<"simple" | "advanced">;
} | null>(null);

/**
 * 首屏把查询面板的默认条件（子项的 defaultValue）并入首个数据请求：
 * 子项在各自 onMounted 中注册到面板（子先于父），本组件的 onMounted 后执行，
 * 此时面板聚合结果已包含默认值；Table 的 reload 先 await 元数据/配置，
 * 其 loadData 晚于这里执行，因此第一个请求就带上默认条件。
 * 用户首次点「查询」时按面板当时的条件整体替换，不会与默认值叠加成重复条件。
 */
onMounted(async () => {
  const initial = filterPanelRef.value?.filter;
  // 跨包 dts 解析会剥离 FilterInfo 的 protected 字段，运行时同一类型，显式断言绕过结构比较
  if (initial && !initial.isEmpty()) currentFilter.value = initial as unknown as FilterInfo;

  await loadSortConfig();
});

/* ---------------- 用户自定义排序 ---------------- */

/** 用户保存的自定义排序；null / 空数组表示未自定义（回落 props.orderBy） */
const sortConfig = ref<SortConfig | null>(null);
/** 排序设置对话框（常驻挂载，经 open() 打开） */
const sortDialogRef = ref<InstanceType<typeof YsSortConfigDialog> | null>(null);
/** 加载排序配置的取消控制器：组件卸载时 abort，避免回填已卸载实例 */
let sortAbortController: AbortController | null = null;

/** 实际使用的排序：用户自定义非空时优先，否则用页面固定 orderBy */
const effectiveOrderBy = computed<OrderByInfo | undefined>(() => {
  const custom = buildOrderByInfo(sortConfig.value);
  return custom ?? props.orderBy;
});

async function loadSortConfig(): Promise<void> {
  if (!props.loadSortConfigFun) return;
  sortAbortController?.abort();
  const controller = new AbortController();
  sortAbortController = controller;
  try {
    const loaded = await props.loadSortConfigFun(controller.signal);
    if (controller.signal.aborted || !loaded) return;
    sortConfig.value = loaded;
    // 自定义排序可能晚于首个数据请求返回：等新的 dataFun 传到 Table 后再回第 1 页重查
    if (loaded.length > 0) void nextTick(() => tableRef.value?.goto(1));
  } catch {
    if (!controller.signal.aborted) ElMessage.error("加载排序设置失败");
  }
}

onBeforeUnmount(() => {
  sortAbortController?.abort();
  sortAbortController = null;
});

/** 排序设置候选列：meta 中所有可显示列（含被列设置隐藏的列），
 *  排除 showForDisplay === false 与 ignoreOrderBy === true 的列，按 propertyPath 去重 */
function sortCandidates(): { propertyPath: string; displayName: string }[] {
  const seen = new Set<string>();
  const list: { propertyPath: string; displayName: string }[] = [];
  for (const col of tableRef.value?.meta?.columns ?? []) {
    if (col.showForDisplay === false || col.ignoreOrderBy === true || seen.has(col.propertyPath)) continue;
    seen.add(col.propertyPath);
    list.push({
      propertyPath: col.propertyPath,
      displayName: col.displayName ?? col.propertyPath,
    });
  }
  return list;
}

/** 打开内置「排序设置」对话框（菜单入口与外部调用共用） */
function openSortDialog(): void {
  sortDialogRef.value?.open(sortConfig.value ?? [], sortCandidates());
}

/** 传给操作菜单的页面能力对象：菜单直接引用页面实例，避免为每个页面级入口单独传回调 */
const pageApi = { openSortDialog };

/** 保存排序设置：持久化（如有）→ 生效 → 回第 1 页重查 */
async function onSortSave(items: SortItemConfig[]): Promise<void> {
  const next: SortConfig = items
    .filter((item) => !!item.propertyPath)
    .map((item) => ({ propertyPath: item.propertyPath, descending: !!item.descending }));
  try {
    await props.saveSortConfigFun?.(next);
  } catch {
    ElMessage.error("保存排序设置失败");
    return;
  }
  sortConfig.value = next;
  // 等 adaptedDataFun（含新 orderByObj）渲染进 Table 后再回第 1 页重查
  void nextTick(() => tableRef.value?.goto(1));
}

// LoadDataFunc -> LoadDataFunc：把界面筛选与固定 filter 按 AND 组合后注入请求，
// orderBy / agg 原样透传。Table 只负责分页取数，这三个条件统一在页面层拼装。
const adaptedDataFun = computed<LoadDataFunc>(() => async (req, signal) => {
  return props.dataFun(
    {
      ...req,
      // 组合结果为空时兜底 emptyFilter()：业务 dataFun 始终能拿到 FilterInfo，与既有契约一致
      filterObj: combineFilter(currentFilter.value, props.filter) ?? emptyFilter(),
      orderByObj: effectiveOrderBy.value,
      aggObj: props.agg,
    },
    signal,
  );
});

const tableProps = computed(() => ({
  metaFun: props.metaFun,
  dataFun: adaptedDataFun.value,
  rowActionsFunc: props.rowActionsFunc,
  pageSize: props.pageSize,
  pageSizes: props.pageSizes,
  showCheckbox: props.showCheckbox,
  columnResizable: props.columnResizable,
  stickyHeader: props.stickyHeader,
  loadCustomConfigFun: props.loadCustomConfigFun,
  loadDefaultConfigFun: props.loadDefaultConfigFun,
  saveCustomConfigFun: props.saveCustomConfigFun,
  exportPageSize: props.exportPageSize,
  exportorFunc: props.exportorFunc,
  rowKey: props.rowKey,
  viewMode: props.viewMode,
}));

const filterPanelProps = computed(() => ({
  showSearch: props.showSearch,
  showReset: props.showReset,
  showLabel: props.showLabel,
  searchButtonText: props.searchButtonText,
  resetButtonText: props.resetButtonText,
  enableAdvancedFilter: props.enableAdvancedFilter,
  // 高级查询字段直接用 YsTable 从 metaFun 加载的列元数据，避免调用方重复配置一份列
  advancedColumns: tableRef.value?.meta?.columns ?? [],
  showQuickQuery: props.showQuickQuery,
  quickQueries: props.quickQueries,
  loadQuickQueryFun: props.loadQuickQueryFun,
  saveQuickQueryFun: props.saveQuickQueryFun,
  singleLine: props.singleLine,
  searchOnChange: props.searchOnChange,
}));

function onSearch(filter: FilterInfo): void {
  currentFilter.value = filter;
  emit("search", filter);
  tableRef.value?.goto(1);
}

function onReset(filter?: FilterInfo): void {
  // 采用面板重置后的条件（子项恢复默认值后可能仍有条件），而不是一刀切成空
  currentFilter.value = (filter ?? emptyFilter()) as FilterInfo;
  emit("reset", currentFilter.value);
  tableRef.value?.goto(1);
}

defineExpose({
  table: tableRef,
  filterPanel: filterPanelRef,
  /** 当前用户自定义排序（null / 空数组表示未自定义） */
  sortConfig,
  /** 打开内置「排序设置」对话框（showSortSetting=false 时外部自定义入口用） */
  openSortDialog,
});
</script>

<template>
  <!-- 三段直接作为 .yk-table-page 的 flex 子项，class 经 Vue attrs 继承落到各组件根元素：
       filterPanel/commandBar flex-shrink:0 固定不被压缩，table flex:1 + min-height:0 撑满剩余。
       table 高度被父容器约束后，其内部 view-area 出滚动条、footer 分页固定底部。 -->
  <div class="yk-table-page">
    <!-- filter 行：左侧 filter 面板占满剩余宽度，右侧 filter-extra 插槽按内容宽度自适应。
         未传插槽时默认渲染 YsTableActionMenuButton；插槽内容为空时 :empty 隐藏右侧容器，filter 横向占满。 -->
    <div
      v-if="props.showFilter"
      class="yk-table-page__filter-row"
    >
      <YsFilterPanel
        ref="filterPanelRef"
        class="yk-table-page__filter"
        v-bind="filterPanelProps"
        @search="onSearch"
        @reset="onReset"
        @update:quick-queries="emit('update:quickQueries', $event)"
      >
        <slot />
      </YsFilterPanel>
      <div class="yk-table-page__filter-extra">
        <!-- 注意：默认按钮不能放在 <slot> 的 fallback 里——Vue 3 在插槽内容为空时会回退渲染
             fallback，导致「传空插槽 → filter 占满」失效。改用 $slots 存在性判断：
             传了插槽（即便内容为空）就不渲染默认按钮，空内容由 :empty 隐藏容器，filter 横向占满。 -->
        <slot name="filter-extra" />
        <YsTableActionMenuButton
          v-if="!$slots['filter-extra'] && tableRef"
          :table="tableRef"
          :page="props.showSortSetting ? pageApi : undefined"
        />
      </div>
    </div>

    <YsCommandBar
      class="yk-table-page__command"
      :actions="props.actions"
      :table="tableRef"
      :size="props.commandBarSize"
    >
      <template v-if="$slots['command-bar-left']" #leftbar>
        <slot name="command-bar-left" />
      </template>
      <template v-if="$slots['command-bar-right']" #rightbar>
        <slot name="command-bar-right" />
      </template>
    </YsCommandBar>

    <YsTable
      ref="tableRef"
      class="yk-table-page__table"
      v-bind="tableProps"
      @data-loaded="emit('data-loaded', $event)"
      @update:view-mode="emit('update:viewMode', $event)"
      @update:show-checkbox="emit('update:showCheckbox', $event)"
        @update:column-resizable="emit('update:columnResizable', $event)"
        @update:sticky-header="emit('update:stickyHeader', $event)"
    >
      <template v-if="$slots.card" #card="scope"><slot name="card" v-bind="scope" /></template>
      <template v-if="$slots.list" #list="scope"><slot name="list" v-bind="scope" /></template>
      <template v-if="$slots.empty" #empty="scope"><slot name="empty" v-bind="scope" /></template>
      <template v-if="$slots.loading" #loading="scope"><slot name="loading" v-bind="scope" /></template>
      <template v-if="$slots.footer" #footer="scope"><slot name="footer" v-bind="scope" /></template>
    </YsTable>

    <!-- 排序设置对话框：能力本体常驻挂载（showSortSetting 只控制菜单入口），
         外部可经 pageRef.openSortDialog() 打开 -->
    <YsSortConfigDialog ref="sortDialogRef" @save="onSortSave" />
  </div>
</template>

<style scoped>
.yk-table-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* filter 行：左侧面板 flex:1 占满剩余，右侧 extra 按内容宽度自适应；垂直居中对齐 */
.yk-table-page__filter-row {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.yk-table-page__filter {
  flex: 1;
  min-width: 0;
}
.yk-table-page__filter-extra {
  flex-shrink: 0;
  margin-left: 12px;
}
/* 插槽内容为空（或默认按钮未就绪）时隐藏右侧容器，filter 横向占满且不留间隙 */
.yk-table-page__filter-extra:empty {
  display: none;
}

.yk-table-page__command {
  flex-shrink: 0;
}

.yk-table-page__table {
  flex: 1;
  min-height: 0;
}
</style>
