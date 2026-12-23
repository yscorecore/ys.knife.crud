<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toRef, useSlots, watch, type PropType, type Ref } from "vue";
import type {
  Action,
  CollectOpenOptions,
  CollectorFunc,
  Column,
  TableApi,
  TableProps as CoreTableProps,
  ViewMode,
} from "@ys-knife-crud/core";
import { formatColumnHeader, getValueByPath } from "@ys-knife-crud/core";
import { useDefault, useRowActions, useSelection, visibleActions, isEnabled } from "@ys-knife-crud/vue";
import ExportExcelDialog from "./exportExcelDialog.vue";
import CollectDataDialog from "./collectDataDialog.vue";
import ColumnConfigDialog from "./columnConfigDialog.vue";
import RowActionsColumn from "./rowActionsColumn.vue";
import CardView from "./cardView.vue";
import ListView from "./listView.vue";
import ContextMenu from "./contextMenu.vue";

// 组件名统一带 ys 前缀：模板中以 <ys-table>（或 <YsTable>）使用，
// 同时保证全局注册（app.component）、递归组件与 devtools 中名称稳定。
defineOptions({ name: "YsTable" });

/**
 * Table 组件的 props = core 的 TableProps（metaFun + dataFun），
 * 另加展示相关的可选字段。
 * - metaFun：异步获取列定义（Meta）
 * - dataFun：异步获取分页数据（PagedList），表格渲染其 items
 *
 * 注意：这里刻意用「运行时 props 声明 + PropType」，而不是
 * `defineProps<Props extends CoreTableProps>()` 类型语法。
 * 原因：SFC 编译器把类型转成运行时 props 声明时，对跨包 re-export 的类型
 * （如 core 间接引用 ys.knife.query.js 的 PagedList）解析失败时会静默丢弃
 * 该 prop 成员，导致父组件传入的 dataFun 变成 fallthrough attribute，
 * 组件内 props.dataFun 为 undefined。运行时声明不依赖类型静态分析，无此问题。
 */
const props = defineProps({
  metaFun: { type: Function as PropType<CoreTableProps["metaFun"]>, required: true },
  dataFun: { type: Function as PropType<CoreTableProps["dataFun"]>, required: true },
  /** 可选。存在时在每一行最后一列显示可执行的操作 */
  rowActionsFunc: { type: Function as PropType<NonNullable<CoreTableProps["rowActionsFunc"]>>, required: false },
  /** 每页条数，默认 20；数据超过一页时表格下方自动出现分页组件 */
  pageSize: { type: Number, default: 20 },
  /** 分页组件「每页条数」下拉的可选项，默认 [10, 20, 50, 100] */
  pageSizes: { type: Array as PropType<number[]>, default: () => [10, 20, 50, 100] },
  /** 为 true 时第一列显示 checkbox（表头含全选/取消全选），默认 false */
  showCheckbox: { type: Boolean, default: false },
  /**
   * 是否允许拖动表头列边界调整列宽（透传 el-table-column 的 resizable），默认 true。
   * 受控与非受控皆可：用 v-model:column-resizable 时由父级驱动；不绑定时可经
   * TableApi.setColumnResizable 切换（组件内部维护状态，同时照常派发 update 事件）。
   */
  columnResizable: { type: Boolean, default: true },
  /**
   * 是否锁定表头（sticky header），默认 false。仅表格视图生效：当内容区出现纵向
   * 滚动条时，表头粘在视图区顶部始终可见，不随内容滚走。实现上是给 el-table 的
   * .el-table__header-wrapper 加 position:sticky（table-layout 默认 fixed 下该节点独立
   * 渲染）。卡片 / 列表视图无表头，不受影响。
   * 受控与非受控皆可：用 v-model:sticky-header 时由父级驱动；不绑定时可经
   * TableApi.setStickyHeader 切换（组件内部维护状态，同时照常派发 update 事件）。
   */
  stickyHeader: { type: Boolean, default: false },
  /** 加载自定义配置（含列设置与用户默认分页大小；返回 null 或 columns 为空时回落到默认配置） */
  loadCustomConfigFun: { type: Function as PropType<NonNullable<CoreTableProps["loadCustomConfigFun"]>>, required: false },
  /** 业务预设的默认列设置/默认分页大小：首次使用或重置列设置后生效 */
  loadDefaultConfigFun: { type: Function as PropType<NonNullable<CoreTableProps["loadDefaultConfigFun"]>>, required: false },
  /** 保存自定义配置（含列设置与用户默认分页大小） */
  saveCustomConfigFun: { type: Function as PropType<NonNullable<CoreTableProps["saveCustomConfigFun"]>>, required: false },
  /** 导出「所有数据」时每次分页拉取的条数，默认 1000（独立于界面分页大小） */
  exportPageSize: { type: Number, default: 1000 },
  /** 导出实现工厂：每次导出调用它得到一个全新的 ExportApi 实例，组件只经该接口写文件。
   *  缺省使用内置 ExcelJS 实现（createExcelJsExportApiFunc）；
   *  将来可替换为其它实现（CSV、服务端导出等），组件无需改动 */
  exportorFunc: { type: Function as PropType<NonNullable<CoreTableProps["exportorFunc"]>>, required: false },
  /** 行 key，默认 "id" */
  rowKey: { type: String, default: "id" },
  /**
   * 展示形态，默认 "table"（表格视图）；设为 "card" 时以卡片网格渲染当前页行，
   * 设为 "list" 时以列表渲染（一行一条全宽，内容经 #list 插槽自定义）。
   * 受控与非受控皆可：用 v-model:view-mode 时由父级驱动；不绑定时可经
   * TableApi.setViewMode 切换（组件内部维护状态，同时照常派发 update:viewMode）。
   * Table 不内置任何视图切换控件，切换入口一律由外部实现。
   */
  viewMode: { type: String as PropType<ViewMode>, default: "table" },
});

/** 单次加载完成后的结果（PagedList）；组件对外事件基于此类型 */
type PagedResult = Awaited<ReturnType<CoreTableProps["dataFun"]>>;

/** 对外事件：data-loaded 在每次 dataFun 成功返回后触发，携带本次加载的分页结果 */
const emit = defineEmits<{
  (e: "data-loaded", paged: PagedResult): void;
  /** 视图模式切换时触发，配合 viewMode prop 做 v-model:view-mode */
  (e: "update:viewMode", mode: ViewMode): void;
  /** 选择列显隐切换时触发，配合 showCheckbox prop 做 v-model:show-checkbox */
  (e: "update:showCheckbox", show: boolean): void;
  /** 列宽拖动开关切换时触发，配合 columnResizable prop 做 v-model:column-resizable */
  (e: "update:columnResizable", resizable: boolean): void;
  /** 表头锁定开关切换时触发，配合 stickyHeader prop 做 v-model:sticky-header */
  (e: "update:stickyHeader", sticky: boolean): void;
}>();

/* ---------------- 默认状态（useDefault） ----------------
 * useDefault 内聚与 innerPageSize 无关的部分：meta/paged/rows/两类 loading/
 * currentPage/total/totalKnown/loadMeta。依赖 innerPageSize 的 loadData/showPagination
 * 留在本组件——innerPageSize 是视图层解析（列设置对话框 defaultPageSize ?? props.pageSize），
 * 不耦合到 agnostic composable。
 * 函数型 prop（dataFun / metaFun / rowActionsFunc / loadCustomConfigFun）只在调用处读取
 * props（Vue 中始终是最新值），换引用不会触发重载——需要时显式调 reload()。 */
const {
  meta,
  paged,
  rows,
  metaLoading,
  dataLoading,
  currentPage,
  total,
  totalKnown,
  loadMeta,
} = useDefault(props);

/* ---------------- 行选择（checkbox 列） ---------------- */

/** el-table 实例引用（clearSelection / toggleRowSelection 等公开方法；卡片视图下为 null） */
const tableEl = ref<{
  clearSelection?: () => void;
  toggleRowSelection?: (row: unknown, selected?: boolean) => void;
} | null>(null);

const {
  selectedRows,
  onSelectionChange,
  isRowSelected,
  toggleRowSelection,
  restoreSelection,
  clearSelection,
  selectAllOnPage,
  invertSelectionOnPage,
} = useSelection({ tableEl, rows, rowKey: toRef(props, "rowKey") });


/* ---------------- 子组件引用（列设置 / 导出） ---------------- */

/**
 * 行操作状态提升到 Table：
 * - 修复视图切换往返后操作列消失——RowActionsColumn 在 v-if 内会被卸载重建，
 *   若 actions 归它所有，重建后初始为空且不会重新加载；
 * - 卡片视图的右键菜单与表格视图的操作列共用同一份 actions。
 * 经 getter 合成 props：composable 内每次调用都读到最新的 rowActionsFunc。
 */
const rowActionsProps = {
  get rowActionsFunc() {
    return props.rowActionsFunc;
  },
};
const { actions, actionsLoading, loadActions } = useRowActions(rowActionsProps);

/** 列设置对话框实例引用（经 defineExpose 暴露 columns/defaultPageSize/updateDefaultPageSize/loadCustomConfigs/customConfigLoading/openDialog） */
const configDialogRef = shallowRef<{
  columns: Column[];
  /** 当前用户默认分页大小（加载到保存值时回写；undefined 表示未保存过分页大小） */
  defaultPageSize: number | undefined;
  /** 用户切换每页条数时调用：更新内部状态并持久化为默认值 */
  updateDefaultPageSize: (size: number) => void;
  loadCustomConfigs: (signal?: AbortSignal) => Promise<void>;
  /** 自定义配置加载态（loadCustomConfigs 进行中为 true） */
  customConfigLoading: boolean;
  /** 打开列设置面板（工具栏「⚙ 列设置」按钮） */
  openDialog: () => void;
  /** 拖动列宽结束（header-dragend）时写回配置并防抖持久化 */
  updateColumnWidth: (propertyPath: string, width: number) => void;
} | null>(null);

/** 最终显示列（已含 meta/customConfig 两层过滤与排序，customConfig 的 width 也写在 col.width 上），对话框挂载前为空 */
const columns = computed(() => configDialogRef.value?.columns ?? []);

/** 全部列（meta 原始列）：收集数据 flat=true 且 visibleColumnsOnly=false 时据此平铺 */
const allColumns = computed(() => meta.value?.columns ?? []);

/** 未配置列宽时的最小宽度（el-table-column 的 min-width，列多时据此产生横向滚动） */
const DEFAULT_COLUMN_WIDTH = 120;

/** 视图区引用：测量可用高度交给 el-table 的 height，让表体内部滚动 */
const viewAreaEl = ref<HTMLElement | null>(null);
/** el-table 高度（= view-area 高度）；未测量到或非表格视图时为 undefined（表格自然撑开） */
const tableHeight = ref<number | undefined>(undefined);

/** 重新测量：表格视图且开启「锁定表头」时把 view-area 的高度交给 el-table，
 *  由表格自己承担横竖滚动（表头固定）；未锁定时不设高度，表格自然撑开、表头随内容滚走 */
function measureTableHeight(): void {
  const el = viewAreaEl.value;
  if (!el || currentViewMode.value !== "table" || !currentStickyHeader.value) {
    tableHeight.value = undefined;
    return;
  }
  const height = el.clientHeight;
  tableHeight.value = height > 0 ? height : undefined;
}

let heightObserver: ResizeObserver | null = null;

/**
 * 当前生效的每页条数：优先取 ColumnConfigDialog 暴露的 defaultPageSize
 * （用户保存的默认值——由 loadCustomConfigs 加载、updateDefaultPageSize 写入），
 * 若未保存过分页大小（defaultPageSize 为 undefined）则回落到 props.pageSize。
 * 与 columns 同源——皆由 ColumnConfigDialog 经 defineExpose 提供，不再单独维护 ref。
 */
const innerPageSize = computed(() => configDialogRef.value?.defaultPageSize ?? props.pageSize);

const customConfigLoading = computed(() => configDialogRef.value?.customConfigLoading ?? false);

/** 导出对话框实例引用（按钮经 ref 调 openExportDialog() 触发导出入口） */
const exportDialogRef = ref<{ openExportDialog: () => void } | null>(null);

/** 收集数据对话框实例引用（经 ref 调 openCollectDialog() 触发收集入口） */
const collectDialogRef = ref<{ openCollectDialog: (collectorFunc: CollectorFunc, options?: CollectOpenOptions) => void } | null>(null);

/* ---------------- 数据加载与分页（依赖 innerPageSize，故留本组件） ---------------- */

/** 加载当前页数据（dataFun）；offset 由 (currentPage-1)*innerPageSize 计算 */
async function loadData(signal?: AbortSignal): Promise<void> {
  dataLoading.value = true;
  try {
    const offset = (currentPage.value - 1) * innerPageSize.value;
    const result = await props.dataFun({ limit: innerPageSize.value, offset }, signal);
    paged.value = result;
    // 请求成功才通知外部；取消（AbortError）/异常时 await 直接抛出，不会走到这里
    emit("data-loaded", result);
  } finally {
    dataLoading.value = false;
  }
}

/**
 * 数据超过一页（或已知还有下一页）时自动显示分页组件。
 * 阈值取「当前每页条数」与「可选条数最小值」的较小者：
 * 用户把每页调大（如 100）后即使一页装得下，分页组件也不消失，还能再调回来。
 * totalCount 未知时 total 为估算值（当前页已加载数 + hasNext 的 ghost 页），
 * 同样满足「有数据/有下一页 → 显示」的语义。
 */
const showPagination = computed(() => {
  const threshold = Math.min(innerPageSize.value, ...props.pageSizes);
  return total.value > threshold || (paged.value?.hasNext ?? false);
});

/** 视图层加载态（表格 / 卡片网格共用同一个遮罩） */
const viewLoading = computed(
  () => metaLoading.value || dataLoading.value || actionsLoading.value || customConfigLoading.value,
);

/* ---------------- 分页交互 ---------------- */

/** 翻页：更新页码并重新请求对应 offset 的数据 */
function onPageChange(page: number): void {
  currentPage.value = page;
  loadData();
}

/** 切换每页条数：先经对话框持久化为默认值（同步更新 defaultPageSize，
 *  computed innerPageSize 立即反映新值），再回到第一页按新 limit 重新请求 */
function onSizeChange(size: number): void {
  configDialogRef.value?.updateDefaultPageSize(size);
  currentPage.value = 1;
  loadData();
}

/**
 * 列宽拖拽结束（el-table header-dragend）：把新宽度写进自定义配置
 * （表格立即生效）并防抖持久化到列设置。勾选列/行操作列没有 property，跳过。
 */
function onColumnResize(newWidth: number, _oldWidth: number, column: { property?: string }): void {
  if (!column.property) return;
  configDialogRef.value?.updateColumnWidth(column.property, newWidth);
}

/* ---------------- 生命周期 ---------------- */

/**
 * 重新加载：metaFun / 行操作 / 列自定义配置 三者并行加载，全部完成后再 loadData。
 * 必须等 loadCustomConfigs 完成——它写回 defaultPageSize，computed innerPageSize 才
 * 反映用户保存的默认分页大小，loadData 才用正确的 limit。
 */
async function reload(): Promise<void> {
  await Promise.all([
    loadMeta(),
    loadActions(),
    configDialogRef.value?.loadCustomConfigs(),
  ]);
  currentPage.value = 1;
  loadData();
}

/**
 * 仅刷新当前页数据：直接重发当前页码 / 每页条数下的 dataFun 请求，
 * 保留分页、筛选与选中状态，不重载 meta / 行操作 / 列自定义配置。
 */
function refresh(): void {
  loadData();
}

/**
 * 跳转到指定页并仅重新加载数据（缺省第一页）：不重载 meta / 行操作 / 列自定义配置。
 * 供 YsTablePage 的查询 / 重置使用——筛选条件变化时只需从第一页重查数据，
 * 避免元数据与用户配置的重复请求以及列重建造成的页面闪烁。
 */
function goto(page = 1): void {
  currentPage.value = Math.max(1, Math.floor(page));
  loadData();
}

onMounted(reload);
// 外部 pageSize 变化：走与用户下拉切换同一路径——持久化为默认值、回第一页、重新加载
// （dataFun / metaFun 换引用不重载：调用处始终读 props 最新值，需要时由父级调 reload() 或换 key）
watch(() => props.pageSize, (size) => {
  onSizeChange(size);
});

/* ---------------- 展示形态（受控 / 非受控皆可） ---------------- */

/**
 * 内部实际生效的视图模式：
 * - 父级用 v-model:view-mode（受控）：set 时 emit，父级回写 prop，下面的 watch 再同步回来；
 * - 父级只给初始值或根本不传（非受控）：内置切换控件直接改本地态即可生效，
 *   同时照常 emit update:viewMode（外部需要感知时可监听）。
 */
const innerViewMode = ref<ViewMode>(props.viewMode);
watch(() => props.viewMode, (mode) => {
  innerViewMode.value = mode;
});
const currentViewMode = computed<ViewMode>({
  get: () => innerViewMode.value,
  set: (mode) => {
    innerViewMode.value = mode;
    emit("update:viewMode", mode);
  },
});

// 卡片 → 表格：el-table 重新挂载后把累计选中恢复到勾选态（restoreSelection 内含 nextTick）
watch(currentViewMode, (mode) => {
  if (mode === "table") void restoreSelection();
});

// 表格视图用 el-table 内部滚动：挂载后测量 view-area 高度、随容器尺寸变化重新测量，
// 切回表格视图时重新测量（卡片/列表视图不设 height，仍由 view-area 滚动）
onMounted(() => {
  measureTableHeight();
  if (viewAreaEl.value) {
    heightObserver = new ResizeObserver(() => measureTableHeight());
    heightObserver.observe(viewAreaEl.value);
  }
});
onBeforeUnmount(() => {
  heightObserver?.disconnect();
  heightObserver = null;
});
watch(currentViewMode, () => measureTableHeight());

/**
 * 内部实际生效的选择列显隐，模式与 currentViewMode 一致：
 * - 父级用 v-model:show-checkbox（受控）：set 时 emit，父级回写 prop，watch 再同步回来；
 * - 父级只给初始值或不传（非受控）：经 TableApi.setSelectable 直接改本地态即可生效，
 *   同时照常 emit update:showCheckbox。
 */
const innerShowCheckbox = ref(props.showCheckbox);
watch(() => props.showCheckbox, (show) => {
  innerShowCheckbox.value = show;
});
const currentShowCheckbox = computed<boolean>({
  get: () => innerShowCheckbox.value,
  set: (show) => {
    innerShowCheckbox.value = show;
    emit("update:showCheckbox", show);
    // 关闭选择列时清空累计选中，避免隐藏状态下残留选择影响导出范围
    if (!show) clearSelection();
  },
});

/** TableApi 入口：切换视图模式（受控 / 非受控均由 currentViewMode setter 统一处理） */
function setViewMode(mode: ViewMode): void {
  currentViewMode.value = mode;
}

/** TableApi 入口：切换行可选择状态（选择列显隐；setter 内含关闭时清空选中） */
function setSelectable(selectable: boolean): void {
  currentShowCheckbox.value = selectable;
}

/**
 * 内部实际生效的列宽拖动开关，模式与 currentShowCheckbox 一致：
 * - 父级用 v-model:column-resizable（受控）：set 时 emit，父级回写 prop，watch 再同步；
 * - 非受控：经 TableApi.setColumnResizable 直接改本地态即可生效，同时照常 emit。
 */
const innerColumnResizable = ref(props.columnResizable);
watch(() => props.columnResizable, (resizable) => {
  innerColumnResizable.value = resizable;
});
const currentColumnResizable = computed<boolean>({
  get: () => innerColumnResizable.value,
  set: (resizable) => {
    innerColumnResizable.value = resizable;
    emit("update:columnResizable", resizable);
  },
});

/** TableApi 入口：切换列宽拖动开关 */
function setColumnResizable(resizable: boolean): void {
  currentColumnResizable.value = resizable;
}

/**
 * 内部实际生效的表头锁定开关，模式与 currentColumnResizable 一致：
 * - 父级用 v-model:sticky-header（受控）：set 时 emit，父级回写 prop，watch 再同步回来；
 * - 非受控：经 TableApi.setStickyHeader 直接改本地态即可生效，同时照常 emit。
 */
const innerStickyHeader = ref(props.stickyHeader);
watch(() => props.stickyHeader, (sticky) => {
  innerStickyHeader.value = sticky;
});
const currentStickyHeader = computed<boolean>({
  get: () => innerStickyHeader.value,
  set: (sticky) => {
    innerStickyHeader.value = sticky;
    emit("update:stickyHeader", sticky);
  },
});

/** TableApi 入口：切换表头锁定开关 */
function setStickyHeader(sticky: boolean): void {
  currentStickyHeader.value = sticky;
}

// 锁定开关变化后重新测量：关闭时不再给 el-table 固定高度（表头随内容滚走）
watch(currentStickyHeader, () => measureTableHeight());

/**
 * 父组件已提供的插槽名列表。slots 是响应式 proxy，Object.keys 在 computed 内
 * 调用会被追踪；外部菜单据此决定「卡片 / 列表视图」入口是否显示
 *（没提供 #card/#list 插槽时切过去只有 JSON 兜底，不应暴露入口）。
 */
const slots = useSlots();
// 过滤内部 "_" 标记（normalizeSlot 标记位），只保留真实具名插槽
const slotNames = computed<string[]>(() =>
  Object.keys(slots).filter((name) => name !== "_" && typeof slots[name] === "function"),
);

/* ---------------- 暴露 API ---------------- */

/**
 * core 的 TableApi 是「父组件视角」的输出契约（状态为解包后的值），
 * 而组件内部每个状态都是 Ref。这里用映射类型把 TableApi 翻译成
 * 「实现侧形状」：方法保持原签名，状态包一层 Ref。
 * satisfies 会强制 exposed 覆盖契约的全部成员——少实现任何一个
 * 方法/状态都会编译报错；多暴露（未来新增成员）也会因多余属性报错，
 * 提醒同步更新 core 的 TableApi。
 */
type ExposedShape = {
  readonly [K in keyof TableApi]: TableApi[K] extends (...args: infer A) => infer R
  ? (...args: A) => R
  : Ref<TableApi[K]>;
};

/**
 * 打开内置列设置对话框——委托 ColumnConfigDialog 的 openDialog。
 * Table 不渲染入口按钮，由外部自实现按钮经此入口打开（如 YsCommandBar 下拉项）。
 */
function openConfigDialog(): void {
  configDialogRef.value?.openDialog();
}

/**
 * 打开内置导出 Excel 对话框——委托 ExportExcelDialog 的 openExportDialog。
 * Table 不渲染入口按钮，由外部自实现按钮经此入口打开（如 YsCommandBar 下拉项）。
 */
function openExportDialog(): void {
  exportDialogRef.value?.openExportDialog();
}

/**
 * 打开内置「收集数据」对话框——委托 CollectDataDialog 的 openCollectDialog。
 * Table 不渲染入口按钮，由外部自实现按钮经此入口打开。
 */
function openCollectDialog(collectorFunc: CollectorFunc, options?: CollectOpenOptions): void {
  collectDialogRef.value?.openCollectDialog(collectorFunc, options);
}

/** 单元格内容：列 render 优先，缺省用格式化值。
 *  el-table 的 prop 只做浅取不支持点号拆解，
 *  所有 propertyPath 含 "." 的列强制走插槽由这里深入取值。
 *  value 已取好，直接套 formatter——不再调 formatCellValue 避免重复取值 */
function cellContent(col: Column, row: Record<string, unknown>): unknown {
  const value = getValueByPath(row, col.propertyPath);
  const formatted = col.formatter ? col.formatter(row, value, col) : value;
  if (col.render) return col.render(row, value, formatted, col);
  return formatted;
}

/** 卡片 checkbox 勾选：el-checkbox change 值（string|number|boolean）归一为 boolean 后写入选中集合 */
function onCardCheck(row: Record<string, unknown>, checked: string | number | boolean): void {
  toggleRowSelection(row, Boolean(checked));
}

/* ---------------- 卡片视图：行操作右键菜单 ---------------- */

/** 当前打开的右键菜单（null 表示关闭）；记录点击位置与目标行 */
const cardMenu = ref<{ x: number; y: number; row: Record<string, unknown> } | null>(null);

/** 菜单当前应对目标行展示的可见操作（action.show 缺省视为可见） */
const cardMenuActions = computed<Action<unknown>[]>(() =>
  cardMenu.value ? visibleActions(actions.value, cardMenu.value.row) : [],
);

/**
 * 卡片右键：存在行操作时拦截浏览器默认菜单并弹出自定义菜单。
 * 位置做视口边界收敛，避免菜单溢出屏幕。
 */
function onCardContextMenu(event: MouseEvent, row: Record<string, unknown>): void {
  // 该行没有任何可见行操作（action.show 过滤后为空）：不拦截，保留浏览器原生右键菜单，
  // 避免弹出一个没有菜单项的空菜单。
  const itemCount = cardMenuItemsCount(row);
  if (itemCount === 0) return;
  event.preventDefault();
  const menuWidth = 176;
  const itemHeight = 34;
  const menuHeight = itemCount * itemHeight + 8;
  cardMenu.value = {
    x: Math.min(event.clientX, window.innerWidth - menuWidth - 8),
    y: Math.min(event.clientY, window.innerHeight - menuHeight - 8),
    row,
  };
}

/** 该右键位置下可见操作数量（用于打开前估算菜单高度做边界收敛） */
function cardMenuItemsCount(row: Record<string, unknown>): number {
  return visibleActions(actions.value, row).length;
}

/** 执行菜单项：先关闭菜单再执行 action（execute 可能触发弹层/reload） */
function onCardMenuAction(action: Action<unknown>): void {
  const row = cardMenu.value?.row;
  cardMenu.value = null;
  if (row) void action.execute(row, tableApi);
}

/** Esc 关闭菜单 */
function onCardMenuKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape") cardMenu.value = null;
}

onMounted(() => window.addEventListener("keydown", onCardMenuKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onCardMenuKeydown));

const exposed = {
  meta,
  paged,
  currentPage,
  viewMode: currentViewMode,
  selectable: currentShowCheckbox,
  columnResizable: currentColumnResizable,
  stickyHeader: currentStickyHeader,
  slotNames,
  selectedRows,
  rows,
  reload,
  refresh,
  goto,
  setViewMode,
  setSelectable,
  setColumnResizable,
  setStickyHeader,
  clearSelection,
  selectAllOnPage,
  invertSelectionOnPage,
  openConfigDialog,
  openExportDialog,
  openCollectDialog,
} satisfies ExposedShape;

defineExpose(exposed);

/**
 * TableApi 的「已解包视图」：exposed 是 Ref 形态（satisfies ExposedShape），
 * 直接传入会拿到 Ref 对象而非值。这里经 getter 读 .value，方法直接复用，
 * 供 action.execute(row, table) 与 RowActionsColumn :table 使用。
 * getter 在 render/action 执行时才求值，读取 .value 仍响应式。
 */
const tableApi: TableApi = {
  get meta() { return meta.value },
  get paged() { return paged.value },
  get currentPage() { return currentPage.value },
  get viewMode() { return currentViewMode.value },
  get selectable() { return currentShowCheckbox.value },
  get columnResizable() { return currentColumnResizable.value },
  get stickyHeader() { return currentStickyHeader.value },
  get slotNames() { return slotNames.value },
  get selectedRows() { return selectedRows.value },
  get rows() { return rows.value },
  reload,
  refresh,
  goto,
  setViewMode,
  setSelectable,
  setColumnResizable,
  setStickyHeader,
  clearSelection,
  selectAllOnPage,
  invertSelectionOnPage,
  openConfigDialog,
  openExportDialog,
  openCollectDialog,
}
</script>

<template>
  <div class="yk-table">
    <!-- 注意：Table 不再内置任何顶部工具栏（选中提示条 / 列设置 / 导出 / 视图切换）。
         这些 UI 一律由外部实现——选中提示条可用 YsSelectionBar（或 YsCommandBar 内置），
         列设置 / 导出对话框经 TableApi.openConfigDialog()/openExportDialog() 打开，
         视图切换经 v-model:view-mode 或 TableApi.setViewMode() 驱动。 -->

    <!-- 视图区域：三视图二选一 + 统一加载遮罩。view-area 为遮罩提供定位上下文（position:relative）
         表格视图改用 el-table 内部滚动（height 模式），view-area 自身不再出滚动条 -->
    <div ref="viewAreaEl" class="yk-table__view-area"
      :class="{ 'yk-table__view-area--native-scroll': currentViewMode === 'table' && currentStickyHeader }">
      <!-- 表格视图：v-if 与卡片视图二选一；切回本视图后由 useSelection.restoreSelection
           把跨页累计选中恢复到勾选列（选中状态以 rowKey Map 为准，不再用 reserve-selection） -->
      <div v-if="currentViewMode === 'table'" class="yk-table__table-wrap"
        :class="{ 'yk-table__table-wrap--sticky-header': currentStickyHeader }">
        <el-table ref="tableEl" :data="rows" :height="tableHeight"
          :row-key="rowKey" border @selection-change="onSelectionChange" @header-dragend="onColumnResize">
          <!-- 空数据提示：使用者经 #empty 插槽自定义（表格/卡片/列表三种视图共享，见下方两个视图分支）；
               仅在使用者提供了插槽时才声明，否则保留 el-table 默认的「暂无数据」空态 -->
          <template v-if="$slots.empty" #empty>
            <slot name="empty" />
          </template>
          <!-- 勾选列：跨页保留由 useSelection 的 rowKey Map 受控维护，表头 checkbox 全选/取消全选当前页。
               不绑 resizable——EP 对 type=selection 固定宽列默认不可拖，显式绑 true 反而会放开 -->
          <el-table-column v-if="currentShowCheckbox" type="selection" width="48" />
          <!-- 数据列：col.render 优先（返回字符串/VNode 均可，经函数式组件呈现），
               缺省时用 col.formatter 的文本值，都没有则走默认的 propertyPath 取值显示。
               嵌套导航属性（propertyPath 含 "."）强制走插槽——el-table 的 prop 只做浅取
               不支持点号拆解，必须由 cellContent 里的 getValueByPath 深入取值。
               resizable 跟随列宽拖动开关（el-table-column 默认 true，需显式透传才能关）。
               未配置宽度的列给 min-width：列多到放不下时由 el-table 自己算出总宽并出横向滚动条 -->
          <el-table-column v-for="col in columns" :key="col.propertyPath" :prop="col.propertyPath"
            :label="formatColumnHeader(col)" :align="col.align ?? undefined" header-align="center"
            :width="col.width" :min-width="col.width ? undefined : DEFAULT_COLUMN_WIDTH"
            :resizable="currentColumnResizable" show-overflow-tooltip>
            <!-- 列头：description 有值时在标题后渲染问号图标，hover 显示说明 -->
            <template #header>
              <span class="yk-table__col-title">
                {{ formatColumnHeader(col) }}
                <el-tooltip v-if="col.description?.trim()" :content="col.description" placement="top">
                  <span class="yk-table__col-help" :aria-label="col.description">?</span>
                </el-tooltip>
              </span>
            </template>
            <template v-if="col.render || col.formatter || col.propertyPath.includes('.')" #default="{ row }">
              <component :is="() => cellContent(col, row)" />
            </template>
          </el-table-column>
          <!-- 行操作列：actions 状态归 Table 所有（视图切换往返不丢失；卡片右键菜单共用） -->
          <RowActionsColumn v-if="props.rowActionsFunc" :actions="actions" :table="tableApi"
            :resizable="currentColumnResizable" />
        </el-table>
      </div>

      <!-- 卡片视图：渲染委托 CardView；#card / #empty 插槽透传，未提供时由子组件兜底。
           checkbox 跨页选中状态经 isRowSelected/emit check 驱动；右键菜单由本组件 Table 承载。
           加载遮罩不在此处——由外层 view-area 统一渲染，三视图共用 -->
      <CardView v-else-if="currentViewMode === 'card'"
        :rows="rows" :row-key="rowKey" :show-checkbox="currentShowCheckbox"
        :loading="viewLoading" :has-actions="actions.length > 0"
        :is-selected="isRowSelected"
        @check="onCardCheck" @contextmenu="onCardContextMenu">
        <template v-if="$slots.card" #default="{ row, index }">
          <slot name="card" :row="row" :index="index" />
        </template>
        <template v-if="$slots.empty" #empty><slot name="empty" /></template>
      </CardView>

      <!-- 列表视图：渲染委托 ListView；#list / #empty 插槽透传，未提供时由子组件兜底。
           checkbox 跨页选中状态经 isRowSelected/emit check 驱动；右键菜单与卡片视图共用同一套 -->
      <ListView v-else
        :rows="rows" :row-key="rowKey" :show-checkbox="currentShowCheckbox"
        :loading="viewLoading" :has-actions="actions.length > 0"
        :is-selected="isRowSelected"
        @check="onCardCheck" @contextmenu="onCardContextMenu">
        <template v-if="$slots.list" #default="{ row, index }">
          <slot name="list" :row="row" :index="index" />
        </template>
        <template v-if="$slots.empty" #empty><slot name="empty" /></template>
      </ListView>

      <!-- 加载遮罩：三视图共用 #loading 插槽；未提供插槽时渲染内置 spinner。
           遮罩挂在 view-area 内，覆盖当前视图（表格/卡片/列表）整个区域 -->
      <transition name="yk-loading-fade">
        <div v-if="viewLoading" class="yk-table__loading-mask">
          <slot name="loading">
            <span class="yk-table__loading-spinner" aria-label="加载中" />
          </slot>
        </div>
      </transition>
    </div>

    <!-- 卡片/列表视图行操作右键菜单：渲染委托 ContextMenu 组件（teleport 到 body）。
         菜单项可见性经 cardMenuActions（visibleActions 过滤）传入，可用性经 isEnabled 判断；
         点选 emit select → onCardMenuAction 执行；点遮罩/外部 emit close → cardMenu 置空。
         Esc 关闭仍由本组件 onCardMenuKeydown 处理 -->
    <ContextMenu :menu="cardMenu" :actions="cardMenuActions" :is-enabled="isEnabled"
      @close="cardMenu = null" @select="onCardMenuAction" />

    <!-- 底部栏：左侧 footer 插槽（占剩余空间，可放统计/自定义内容）+ 右侧分页组件。
         align-items:center 使分页垂直居中对齐左侧插槽；插槽内容过高时撑大底部栏高度。
         分页优先占右侧，footer 插槽取剩余空间；无分页且无 footer 插槽时不渲染整个底部栏 -->
    <div v-if="showPagination || $slots.footer" class="yk-table__footer">
      <div class="yk-table__footer-extra">
        <slot name="footer" />
      </div>
      <!-- 数据超过一页时自动显示的分页组件；sizes 支持用户切换每页条数。
           两种模式：totalCount 已知 → layout 含 total，显示「共 N 条」；
           未知 → 隐藏「共 N 条」，total 绑定 hasNext 推导的估算值，
           仅驱动页码与上一页/下一页按钮状态（有下一页时可点） -->
      <el-pagination v-if="showPagination" class="yk-table__pagination" size="small" background
        :layout="totalKnown ? 'total, sizes, prev, pager, next' : 'sizes, prev, pager, next'"
        :total="total" :page-sizes="pageSizes" :page-size="innerPageSize" :current-page="currentPage"
        @current-change="onPageChange" @size-change="onSizeChange" />
    </div>

    <!-- 导出 Excel 对话框组（范围选择 / 进度 / 取消询问）—— 内部自管 useExportExcel。
         始终挂载：Table 不渲染入口按钮，外部自实现按钮经 expose 的 openExportDialog() 打开。
         props 按相关性分组：数据管道 → 列定义 → 当前页快照 → 选择。
         total 传界面当前总数作为进度条初始分母；导出过程中响应带回 totalCount 时会修正 -->
    <ExportExcelDialog ref="exportDialogRef" :current-rows="rows" :selected-rows="selectedRows"
      :data-fun="props.dataFun" :export-page-size="props.exportPageSize" :total="total"
      :total-known="totalKnown"
      :exportor-func="props.exportorFunc"
      :table-name="meta?.displayName ?? '数据'" :columns="columns" :has-more-page="showPagination"
      :export-selected="currentShowCheckbox" />

    <!-- 收集数据对话框：始终挂载，Table 不渲染入口按钮，外部经 openCollectDialog() 打开。
         分页逐页拉取完成后由 useCollectData 调 collectorFunc 交出原始行对象数组 -->
    <CollectDataDialog ref="collectDialogRef" :current-rows="rows" :selected-rows="selectedRows"
      :data-fun="props.dataFun" :all-columns="allColumns" :columns="columns"
      :total="total" :total-known="totalKnown" :has-more-page="showPagination" :selectable="currentShowCheckbox" />

    <!-- 列设置对话框（内部自管 useCustomConfig；始终挂载，columns 也来自它——
         customConfig 的 width 直接写在 col.width 上，表格读 col.width 即可；
         Table 不渲染入口按钮，外部经 openConfigDialog() 打开；
         innerPageSize 经 defineExpose 暴露 defaultPageSize/updateDefaultPageSize 由 Table 主动读写） -->
    <ColumnConfigDialog ref="configDialogRef" :load-custom-config-fun="loadCustomConfigFun"
      :load-default-config-fun="loadDefaultConfigFun"
      :save-custom-config-fun="saveCustomConfigFun" :meta="meta" />
  </div>
</template>

<style scoped>
/* ---------------- 根容器：flex 纵向，支持「占满父容器 → 内容滚动 + 分页固定」 ---------------- */
/* 默认无高度时行为不变（内容多高就多高）。当外部给 .yk-table 设高度（如 height:100%）时，
   view-area 经 flex:1 撑满剩余空间并滚动，footer 固定底部不被压缩。 */
.yk-table {
  display: flex;
  flex-direction: column;
}

/* ---------------- 视图区域 + 加载遮罩（三视图统一由 Table 渲染） ---------------- */
/* view-area 为加载遮罩提供定位上下文；三种视图（表格/卡片/列表）二选一在此区域内渲染。
   flex:1 + min-height:0 让它占满 .yk-table 剩余高度并可收缩滚动；overflow:auto 在内容超出时出滚动条 */
.yk-table__view-area {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: auto;
}

/* 表格视图改用 el-table 内部滚动（height 模式）：滚动由表体承担，
   view-area 不再滚动，避免出现「表格外面又加了一根滚动条」的观感 */
.yk-table__view-area--native-scroll {
  overflow: hidden;
}

/* 表格视图的外层包裹（仅表格视图用；卡片/列表视图的容器在其各自组件内） */
.yk-table__table-wrap {
  position: relative;
}

/* 表头锁定：height 模式下 el-table 把 header-wrapper 与 body-wrapper 分开渲染，
   表头天然固定在表体上方，滚动条从表头下方开始（不再需要 sticky hack）。
   保留 el-table 的 overflow:visible，避免遮罩/阴影被裁切。 */
.yk-table__table-wrap--sticky-header :deep(.el-table) {
  overflow: visible;
}

/* ---------------- 列头问号提示 ---------------- */
/* 列声明了 description 时，列头标题后跟一个问号小图标，hover 显示说明文本 */
.yk-table__col-title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.yk-table__col-help {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 13px;
  height: 13px;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 9px;
  line-height: 1;
  cursor: help;
  opacity: 0.65;
}
.yk-table__col-help:hover {
  opacity: 1;
}

.yk-table__loading-mask {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--el-mask-color, rgba(255, 255, 255, 0.9));
  border-radius: 4px;
}

/* 默认 spinner：纯 CSS 圆环旋转（不依赖 @element-plus/icons-vue） */
.yk-table__loading-spinner {
  width: 28px;
  height: 28px;
  border: 3px solid var(--el-color-primary, #409eff);
  border-top-color: transparent;
  border-radius: 50%;
  animation: yk-table-loading-spin 0.8s linear infinite;
}

@keyframes yk-table-loading-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 遮罩淡入淡出：自制 transition，不依赖 element-plus 的 el-loading-fade 样式 */
.yk-loading-fade-enter-active,
.yk-loading-fade-leave-active {
  transition: opacity 0.3s;
}

.yk-loading-fade-enter-from,
.yk-loading-fade-leave-to {
  opacity: 0;
}

/* 底部栏：左侧 footer 插槽 + 右侧分页，flex 布局；分页垂直居中对齐左侧插槽内容。
   flex-shrink:0 保证占满父容器时 footer 不被压缩，始终固定在底部可见 */
.yk-table__footer {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  margin-top: 8px;
  gap: 12px;
}

/* 左侧 footer 插槽区域：占剩余空间，min-width:0 防止内容撑破 flex 布局 */
.yk-table__footer-extra {
  flex: 1;
  min-width: 0;
}

.yk-table__pagination {
  flex-shrink: 0;
  justify-content: flex-end;
}
</style>
