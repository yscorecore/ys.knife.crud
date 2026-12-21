import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import { message } from "antd";
import type {
  AggInfo,
  Column,
  CollectOpenOptions,
  CollectorFunc,
  ExportApiFunc,
  FilterInfo,
  LoadDataFunc,
  Meta,
  MetaFunc,
  OrderByInfo,
  SortConfig,
  SortItemConfig,
  TableAction,
  TableApi,
  TableProps as CoreTableProps,
  ViewMode,
} from "@ys-knife-crud/core";
import { buildOrderByInfo, combineFilter, emptyFilter } from "@ys-knife-crud/core";
import type { SavedQuery } from "../advancedFilter/advancedFilterContext";
import { YsFilterPanel } from "../filter/filterPanel";
import { YsCommandBar, type CommandButtonSize } from "../commandBar/commandBar";
import { YsTableActionMenuButton } from "../commandBar/tableActionMenuButton";
import { YsTable } from "../table/table";
import { YsSortConfigDialog } from "./sortConfigDialog";
import type { SortCandidate } from "./sortConfigDialog";
import "./tablePage.css";

/** 默认分页大小 / 可选条数 / 空集合常量：保持引用稳定，避免无谓重渲染 */
const DEFAULT_PAGE_SIZES: number[] = [10, 20, 50, 100];
const EMPTY_COLUMNS: Column[] = [];
const EMPTY_ACTIONS: TableAction[] = [];
const EMPTY_ROWS: unknown[] = [];
const EMPTY_RECORDS: Record<string, unknown>[] = [];
const EMPTY_SLOT_NAMES: readonly string[] = [];

/** card / list 插槽：渲染函数，或直接给一段静态内容（每行重复渲染） */
export type TablePageRowSlot =
  | ReactNode
  | ((row: Record<string, unknown>, index: number) => ReactNode);

/** empty / loading / footer 插槽：ReactNode 或零参渲染函数 */
export type TablePageSimpleSlot = ReactNode | (() => ReactNode);

/** YsTablePage 的 props：与 Vue 版 tablePage.vue 一致，事件改为回调 props */
export interface YsTablePageProps {
  metaFun: MetaFunc;
  dataFun: LoadDataFunc;
  /** 固定筛选条件（可为空）：与界面筛选按 AND 组合后交给 dataFun */
  filter?: FilterInfo;
  /** 固定排序条件（可为空）：作为 orderByObj 交给 dataFun；
   *  用户保存过自定义排序（非空）时被自定义排序覆盖 */
  orderBy?: OrderByInfo;
  /** 固定聚合条件（可为空）：透传给 YsTable，最终作为 aggObj 交给 dataFun */
  agg?: AggInfo;
  rowActionsFunc?: NonNullable<CoreTableProps["rowActionsFunc"]>;
  pageSize?: number;
  pageSizes?: number[];
  showCheckbox?: boolean;
  columnResizable?: boolean;
  stickyHeader?: boolean;
  loadCustomConfigFun?: NonNullable<CoreTableProps["loadCustomConfigFun"]>;
  /** 业务预设的默认列设置/默认分页大小：首次使用或重置列设置后生效 */
  loadDefaultConfigFun?: NonNullable<CoreTableProps["loadDefaultConfigFun"]>;
  saveCustomConfigFun?: NonNullable<CoreTableProps["saveCustomConfigFun"]>;
  exportPageSize?: number;
  exportorFunc?: ExportApiFunc;
  rowKey?: string;
  viewMode?: ViewMode;
  actions?: TableAction[];
  /** 是否渲染整个查询区（filter 面板 + 右侧 filter-extra），默认 true；false 时整行不渲染、不占位 */
  showFilter?: boolean;
  showSearch?: boolean;
  showReset?: boolean;
  /** 是否显示查询面板中各条件的 label，默认 true；透传给内置 YsFilterPanel */
  showLabel?: boolean;
  searchButtonText?: string;
  resetButtonText?: string;
  enableAdvancedFilter?: boolean;
  showQuickQuery?: boolean;
  quickQueries?: SavedQuery[];
  /** 异步加载快速查询列表：可返回 null（无结果 / 已取消），signal 卸载时 abort */
  loadQuickQueryFun?: (signal?: AbortSignal) => Promise<SavedQuery[] | null>;
  saveQuickQueryFun?: (queries: SavedQuery[]) => Promise<void | SavedQuery[]>;
  singleLine?: boolean;
  /** 简单查询控件变化是否立即触发查询（文本输入去抖 500ms），默认 false（点「查询」才查） */
  searchOnChange?: boolean;
  /** 加载用户自定义排序；返回 null 表示尚未保存过（回落到 orderBy） */
  loadSortConfigFun?: (signal?: AbortSignal) => Promise<SortConfig | null>;
  /** 保存用户自定义排序（全量覆盖提交） */
  saveSortConfigFun?: (config: SortConfig, signal?: AbortSignal) => Promise<void>;
  /** 是否在操作菜单中渲染内置「排序设置」入口，默认 true；
   *  关掉后能力仍在，外部可经 ref 的 openSortDialog() 打开 */
  showSortSetting?: boolean;

  /** 查询回调（替代 search 事件） */
  onSearch?: (filter: FilterInfo) => void;
  /** 重置回调（替代 reset 事件） */
  /** 重置回调：携带重置后（子项恢复默认值）的聚合条件 */
  onReset?: (filter: FilterInfo) => void;
  /** 快速查询列表更新回调（替代 update:quickQueries 事件） */
  onUpdateQuickQueries?: (queries: SavedQuery[]) => void;
  /** 表格每次成功加载数据后回调（替代 data-loaded 事件） */
  onDataLoaded?: (paged: Awaited<ReturnType<CoreTableProps["dataFun"]>>) => void;
  /** 视图模式切换回调（替代 update:viewMode 事件） */
  onUpdateViewMode?: (mode: ViewMode) => void;
  /** 选择列显隐切换回调（替代 update:showCheckbox 事件） */
  onUpdateShowCheckbox?: (show: boolean) => void;
  /** 列宽拖动开关切换回调（替代 update:columnResizable 事件） */
  onUpdateColumnResizable?: (resizable: boolean) => void;
  /** 表头锁定开关切换回调（替代 update:stickyHeader 事件） */
  onUpdateStickyHeader?: (sticky: boolean) => void;
  /** 内部 YsTable 实例就绪时回调（参数即 TableApi），实例重建时再次触发。
   *  React 不追踪 ref.current 的赋值，消费方若把 ref.current.table 直接放进 JSX
   *  会一直拿到 null；用它把 table 存进 state 即可安全驱动依赖 table 的渲染，
   *  如自定义 filterExtra 里的 YsTableActionMenuButton。 */
  onTableApiChange?: (api: TableApi) => void;

  /** filterPanel 默认插槽：查询条件子项 */
  children?: ReactNode;
  /** commandBar 左侧区域（对应 YsCommandBar 的 leftbar，宽度按内容） */
  commandBarLeft?: ReactNode;
  /** commandBar 右侧区域（对应 YsCommandBar 的 rightbar，宽度按内容） */
  commandBarRight?: ReactNode;
  /** commandBar 中 actions 按钮尺寸；不传（默认）表示沿用框架默认尺寸 */
  commandBarSize?: CommandButtonSize;
  /** filter 右侧自定义区域：占用 filter 右侧空白，宽度按内容自适应；
   *  不传（undefined）时默认渲染 YsTableActionMenuButton；传 null / 空片段则容器为空、filter 横向占满 */
  filterExtra?: ReactNode;
  /** table 的 card / list 插槽 */
  card?: TablePageRowSlot;
  list?: TablePageRowSlot;
  empty?: TablePageSimpleSlot;
  loading?: TablePageSimpleSlot;
  footer?: TablePageSimpleSlot;
}

/** 对外暴露的 API：TableApi 全量转发，另附 table / filterPanel 实例与页面级排序能力 */
export interface YsTablePageApi extends TableApi {
  /** 内部 YsTable 实例（未挂载时 null） */
  readonly table: TableApi | null;
  /** 内部 YsFilterPanel 实例（未挂载时 null） */
  readonly filterPanel: ComponentRef<typeof YsFilterPanel> | null;
  /** 当前用户自定义排序（null / 空数组表示未自定义，回落到 orderBy） */
  readonly sortConfig: SortConfig | null;
  /** 打开内置「排序设置」对话框（showSortSetting=false 时外部自定义入口用） */
  openSortDialog(): void;
}

/** 把行级插槽归一为 (row, index) 渲染函数（静态节点包装为每行重复） */
function normalizeRowSlot(
  slot: TablePageRowSlot | undefined,
): ((row: Record<string, unknown>, index: number) => ReactNode) | undefined {
  if (slot == null) return undefined;
  if (typeof slot === "function") {
    return slot as (row: Record<string, unknown>, index: number) => ReactNode;
  }
  return () => slot;
}

/** 把零参插槽归一为 ReactNode（渲染函数就地调用） */
function normalizeSimpleSlot(slot: TablePageSimpleSlot | undefined): ReactNode {
  if (typeof slot === "function") return (slot as () => ReactNode)();
  return slot;
}

/**
 * YsTablePage（React + antd）：查询面板 + 命令面板 + 表格的组合页。
 *
 * 与 Vue 版 tablePage.vue 一致：filterPanel 聚合查询条件，commandBar 渲染表级命令，
 * table 负责数据与视图。tablePage 独有的增强在 dataFun——消费者只传
 * (req, signal) 签名的 LoadDataFunc（req.filterObj 为当前筛选条件），本组件把
 * filterObj 注入请求后适配成 PageFunc；搜索 / 重置时自动回到第 1 页重新拉取。
 *
 * 事件全部改为回调 props（onDataLoaded / onUpdateViewMode 等），插槽改为
 * camelCase props（children / commandBarLeft / commandBarRight / card / list / empty / loading / footer）。
 */
export const YsTablePage = forwardRef<YsTablePageApi, YsTablePageProps>(
  function YsTablePage(props, ref) {
    const {
      metaFun,
      dataFun,
      rowActionsFunc,
      pageSize = 20,
      pageSizes = DEFAULT_PAGE_SIZES,
      showCheckbox = false,
      columnResizable = true,
      stickyHeader = false,
      loadCustomConfigFun,
      loadDefaultConfigFun,
      saveCustomConfigFun,
      exportPageSize = 1000,
      exportorFunc,
      rowKey = "id",
      viewMode = "table",
      actions = EMPTY_ACTIONS,
      showFilter = true,
      showSearch = true,
      showReset = true,
      showLabel = true,
      searchButtonText = "查询",
      resetButtonText = "重置",
      enableAdvancedFilter = false,
      showQuickQuery = false,
      quickQueries,
      loadQuickQueryFun,
      saveQuickQueryFun,
      singleLine = false,
      searchOnChange = false,
      showSortSetting = true,
    } = props;

    /** 当前查询条件：由 filterPanel 的 search/reset 驱动，随 dataFun 一起下发给 Table */
    const currentFilter = useRef<FilterInfo>(emptyFilter() as unknown as FilterInfo);

    /** 用户保存的自定义排序；null / 空数组表示未自定义（回落 orderBy） */
    const [sortConfig, setSortConfig] = useState<SortConfig | null>(null);
    /** 排序设置对话框状态：能力本体常驻渲染，showSortSetting 只控制菜单入口 */
    const [sortDialogVisible, setSortDialogVisible] = useState(false);
    const [sortDraft, setSortDraft] = useState<SortItemConfig[]>([]);
    const [sortCandidates, setSortCandidates] = useState<SortCandidate[]>([]);
    /** sortConfig 的镜像：回调里读取最新值，避免闭包过期 */
    const sortConfigRef = useRef<SortConfig | null>(null);
    sortConfigRef.current = sortConfig;
    /** props 镜像：加载/保存函数始终按最新引用调用（换引用不重载） */
    const propsRef = useRef(props);
    propsRef.current = props;
    /** 待重查标记：排序生效后需等新的 dataFun（含 orderByObj）传到 Table 再 goto，
     *  否则会用旧 dataFun 查一遍（表现为保存后还要手动刷新才生效） */
    const pendingSortReload = useRef(false);

    /** YsTable 实例（同时用 state 触发 commandBar 在挂载后拿到 table） */
    const tableRef = useRef<ComponentRef<typeof YsTable> | null>(null);
    const [table, setTable] = useState<TableApi | null>(null);
    const filterPanelRef = useRef<ComponentRef<typeof YsFilterPanel> | null>(null);

    /** 高级查询字段：由 YsTable 从 metaFun 加载的列元数据同步而来，调用方无需重复传 advancedColumns */
    const [advancedColumns, setAdvancedColumns] = useState<Column[]>(EMPTY_COLUMNS);
    const handleMetaLoaded = useCallback((meta: Meta): void => {
      setAdvancedColumns(meta.columns);
    }, []);

    const attachTable = useCallback(
      (instance: ComponentRef<typeof YsTable> | null): void => {
        tableRef.current = instance;
        setTable(instance as unknown as TableApi | null);
      },
      [],
    );

    const currentTable = useCallback(
      (): TableApi | null => tableRef.current as unknown as TableApi | null,
      [],
    );

    /**
     * 首屏把查询面板的默认条件（子项的 defaultValue）并入首个数据请求：
     * 子项在各自 effect 中注册到面板，本组件的 effect 在它们之后执行，
     * 此时面板聚合结果已包含默认值，直接作为「当前条件」使用，用户无需先点一次「查询」。
     * Table 的首个数据请求在列配置加载完成后才发出，一定晚于这里。
     * 用户首次点「查询」时按面板当时的条件整体替换，不会与默认值叠加成重复条件。
     */
    useEffect(() => {
      const initial = filterPanelRef.current?.filter;
      if (initial && !initial.isEmpty()) currentFilter.current = initial;
    }, []);

    /**
     * 挂载时加载用户自定义排序（只加载一次；换函数引用不重载）。
     * 组件卸载时 abort：返回后不再回填，也不触发重查。
     */
    useEffect(() => {
      const fn = propsRef.current.loadSortConfigFun;
      if (!fn) return;
      const controller = new AbortController();
      fn(controller.signal)
        .then((loaded) => {
          if (controller.signal.aborted || !loaded) return;
          setSortConfig(loaded);
          // 自定义排序可能晚于首个数据请求返回：标记重查（等新 dataFun 生效后回第 1 页）
          if (loaded.length > 0) pendingSortReload.current = true;
        })
        .catch(() => {
          if (!controller.signal.aborted) message.error("加载排序设置失败");
        });
      return () => controller.abort();
    }, []);

    /** 打开内置「排序设置」对话框：候选列取 meta 中所有可显示列（含被列设置隐藏的列），
     *  排除 showForDisplay === false 与 ignoreOrderBy === true 的列 */
    const openSortDialog = useCallback((): void => {
      const columns = currentTable()?.meta?.columns ?? EMPTY_COLUMNS;
      const seen = new Set<string>();
      const candidates: SortCandidate[] = [];
      for (const col of columns) {
        if (col.showForDisplay === false || col.ignoreOrderBy === true || seen.has(col.propertyPath)) continue;
        seen.add(col.propertyPath);
        candidates.push({
          propertyPath: col.propertyPath,
          displayName: col.displayName ?? col.propertyPath,
        });
      }
      setSortCandidates(candidates);
      setSortDraft((sortConfigRef.current ?? []).map((item) => ({ ...item })));
      setSortDialogVisible(true);
    }, [currentTable]);

    /** 传给操作菜单的页面能力对象：菜单直接引用页面实例，避免为每个页面级入口单独传回调 */
    const pageSurface = useMemo(() => ({ openSortDialog }), [openSortDialog]);

    /** 保存排序设置：持久化（如有）→ 生效 → 回第 1 页重查 */
    const handleSortSave = useCallback((): void => {
      const next: SortConfig = sortDraft
        .filter((item) => !!item.propertyPath)
        .map((item) => ({ propertyPath: item.propertyPath, descending: !!item.descending }));
      void (async () => {
        try {
          await propsRef.current.saveSortConfigFun?.(next);
        } catch {
          message.error("保存排序设置失败");
          return;
        }
        setSortConfig(next);
        setSortDialogVisible(false);
        pendingSortReload.current = true;
      })();
    }, [sortDraft, currentTable]);

    /** table 实例就绪 / 重建后抛给外部：ref 赋值不会触发父级重渲染，
     *  消费方需通过回调把 TableApi 放进自己的 state 才能安全渲染依赖它的内容 */
    const onTableApiChangeRef = useRef(props.onTableApiChange);
    onTableApiChangeRef.current = props.onTableApiChange;
    useEffect(() => {
      if (table) onTableApiChangeRef.current?.(table);
    }, [table]);

    /** 选中变化版本号：强制本组件重渲染。
     *  React 的 ref 句柄不是响应式的——命令栏内置选中条读取 table.selectedRows，
     *  若本组件不因选中变化重渲染，条会读到过期计数（不出现/数字不对）。 */
    const [, setSelectionVersion] = useState(0);
    const handleSelectionChange = useCallback((): void => {
      setSelectionVersion((v) => v + 1);
    }, []);

    /** 增强 dataFun：把界面筛选与固定 filter 按 AND 组合后注入请求；
     *  orderBy 优先用用户自定义排序（非空时），否则用固定 orderBy；agg 原样透传。
     *  组合为空时兜底 emptyFilter()，业务 dataFun 始终能拿到 FilterInfo。
     *  Table 只负责分页取数，这三个条件统一在页面层拼装。 */
    const fixedFilter = props.filter;
    const fixedOrderBy = props.orderBy;
    const fixedAgg = props.agg;
    const effectiveOrderBy = useMemo(
      () => buildOrderByInfo(sortConfig) ?? fixedOrderBy,
      [sortConfig, fixedOrderBy],
    );
    const adaptedDataFun = useCallback<LoadDataFunc>(
      (req, signal) =>
        dataFun(
          {
            ...req,
            filterObj: combineFilter(currentFilter.current, fixedFilter) ?? emptyFilter(),
            orderByObj: effectiveOrderBy,
            aggObj: fixedAgg,
          },
          signal,
        ),
      [dataFun, fixedFilter, effectiveOrderBy, fixedAgg],
    );

    /** 排序变化后的重查：在 effectiveOrderBy 已更新（新的 dataFun 已传给 Table）后再 goto */
    useEffect(() => {
      if (!pendingSortReload.current) return;
      pendingSortReload.current = false;
      currentTable()?.goto(1);
    }, [effectiveOrderBy, currentTable]);

    /** 查询：更新当前条件 → 通知外部 → 回到第 1 页重新加载数据（不重载 meta / 用户配置） */
    const handleSearch = useCallback(
      (filter: FilterInfo): void => {
        currentFilter.current = filter;
        props.onSearch?.(filter);
        tableRef.current?.goto(1);
      },
      [props.onSearch],
    );

    /** 重置：采用面板重置后的条件（子项可带默认值，例如默认日期区间）→ 通知外部 → 回到第 1 页重新加载数据 */
    const handleReset = useCallback(
      (filter: FilterInfo): void => {
        currentFilter.current = filter;
        props.onReset?.(filter);
        tableRef.current?.goto(1);
      },
      [props.onReset],
    );

    useImperativeHandle(
      ref,
      () => ({
        get table() {
          return currentTable();
        },
        get filterPanel() {
          return filterPanelRef.current;
        },
        get meta() {
          return currentTable()?.meta ?? null;
        },
        get paged() {
          return currentTable()?.paged ?? null;
        },
        get currentPage() {
          return currentTable()?.currentPage ?? 1;
        },
        get viewMode() {
          return currentTable()?.viewMode ?? "table";
        },
        get selectable() {
          return currentTable()?.selectable ?? false;
        },
        get columnResizable() {
          return currentTable()?.columnResizable ?? true;
        },
        get stickyHeader() {
          return currentTable()?.stickyHeader ?? false;
        },
        get slotNames() {
          return currentTable()?.slotNames ?? EMPTY_SLOT_NAMES;
        },
        get selectedRows() {
          return currentTable()?.selectedRows ?? EMPTY_ROWS;
        },
        get rows() {
          return currentTable()?.rows ?? EMPTY_RECORDS;
        },
        reload: () => {
          currentTable()?.reload();
        },
        refresh: () => {
          currentTable()?.refresh();
        },
        goto: (page = 1) => {
          currentTable()?.goto(page);
        },
        setViewMode: (mode: ViewMode) => {
          currentTable()?.setViewMode(mode);
        },
        setSelectable: (selectable: boolean) => {
          currentTable()?.setSelectable(selectable);
        },
        setColumnResizable: (resizable: boolean) => {
          currentTable()?.setColumnResizable(resizable);
        },
        setStickyHeader: (sticky: boolean) => {
          currentTable()?.setStickyHeader(sticky);
        },
        clearSelection: () => {
          currentTable()?.clearSelection();
        },
        selectAllOnPage: () => {
          currentTable()?.selectAllOnPage();
        },
        invertSelectionOnPage: () => {
          currentTable()?.invertSelectionOnPage();
        },
        openConfigDialog: () => {
          currentTable()?.openConfigDialog();
        },
        openExportDialog: () => {
          currentTable()?.openExportDialog();
        },
        openCollectDialog: (collectorFunc: CollectorFunc, options?: CollectOpenOptions) => {
          currentTable()?.openCollectDialog(collectorFunc, options);
        },
        get sortConfig() {
          return sortConfig;
        },
        openSortDialog: () => {
          openSortDialog();
        },
      }),
      [currentTable, sortConfig, openSortDialog],
    );

    return (
      <div className="yk-table-page">
        {/* filter 行：左侧面板占满剩余宽度，右侧 filter-extra 按内容宽度自适应；
            未传 filterExtra 时默认渲染 YsTableActionMenuButton，传空则 :empty 隐藏、filter 横向占满 */}
        {showFilter && (
        <div className="yk-table-page__filter-row">
          <div className="yk-table-page__filter">
            <YsFilterPanel
              ref={filterPanelRef}
              showSearch={showSearch}
            showReset={showReset}
            showLabel={showLabel}
            searchButtonText={searchButtonText}
            resetButtonText={resetButtonText}
            enableAdvancedFilter={enableAdvancedFilter}
            advancedColumns={advancedColumns}
            showQuickQuery={showQuickQuery}
            quickQueries={quickQueries}
            loadQuickQueryFun={loadQuickQueryFun}
            saveQuickQueryFun={saveQuickQueryFun}
            singleLine={singleLine}
            searchOnChange={searchOnChange}
            onSearch={handleSearch}
            onReset={handleReset}
            onUpdateQuickQueries={props.onUpdateQuickQueries}
            >
              {props.children}
            </YsFilterPanel>
          </div>
          <div className="yk-table-page__filter-extra">
            {/* 仅未传 filterExtra（undefined）时渲染默认按钮；传 null/空片段则容器为空，:empty 隐藏、filter 占满 */}
            {props.filterExtra === undefined
              ? table
                ? (
                  <YsTableActionMenuButton
                    table={table}
                    page={showSortSetting ? pageSurface : undefined}
                  />
                )
                : null
              : props.filterExtra}
          </div>
        </div>
        )}

        <div className="yk-table-page__command">
          <YsCommandBar
            actions={actions}
            table={table}
            size={props.commandBarSize}
            leftbar={props.commandBarLeft}
            rightbar={props.commandBarRight}
          />
        </div>

        <div className="yk-table-page__table">
          <YsTable
            ref={attachTable}
            metaFun={metaFun}
            dataFun={adaptedDataFun}
            rowActionsFunc={rowActionsFunc}
            pageSize={pageSize}
            pageSizes={pageSizes}
            showCheckbox={showCheckbox}
            columnResizable={columnResizable}
            stickyHeader={stickyHeader}
            loadCustomConfigFun={loadCustomConfigFun}
            loadDefaultConfigFun={loadDefaultConfigFun}
            saveCustomConfigFun={saveCustomConfigFun}
            exportPageSize={exportPageSize}
            exportorFunc={exportorFunc}
            rowKey={rowKey}
            viewMode={viewMode}
            onDataLoaded={props.onDataLoaded}
            onMetaLoaded={handleMetaLoaded}
            onUpdateViewMode={props.onUpdateViewMode}
            onUpdateShowCheckbox={props.onUpdateShowCheckbox}
            onUpdateColumnResizable={props.onUpdateColumnResizable}
            onUpdateStickyHeader={props.onUpdateStickyHeader}
            onSelectionChange={handleSelectionChange}
            card={normalizeRowSlot(props.card)}
            list={normalizeRowSlot(props.list)}
            empty={normalizeSimpleSlot(props.empty)}
            loading={normalizeSimpleSlot(props.loading)}
            footer={normalizeSimpleSlot(props.footer)}
          />
        </div>

        {/* 排序设置对话框：能力本体常驻渲染（showSortSetting 只控制菜单入口） */}
        <YsSortConfigDialog
          open={sortDialogVisible}
          items={sortDraft}
          candidates={sortCandidates}
          onItemsChange={setSortDraft}
          onCancel={() => setSortDialogVisible(false)}
          onSave={handleSortSave}
          onReset={() => setSortDraft([])}
        />
      </div>
    );
  },
);

YsTablePage.displayName = "YsTablePage";

export default YsTablePage;
