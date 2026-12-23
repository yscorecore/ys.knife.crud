/// <reference types="vite/client" />
import {
  forwardRef,
  isValidElement,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Key, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { Empty, Pagination, Table, Tooltip } from "antd";
import type { ColumnType } from "antd/es/table";
import type {
  Action,
  Column,
  CustomColumnConfig,
  CustomConfig,
  DraftColumn,
  Meta,
  PagedList,
  TableApi,
  TableProps as CoreTableProps,
  ViewMode,
} from "@ys-knife-crud/core";
import { formatColumnHeader } from "@ys-knife-crud/core";
import {
  isEnabled,
  useCustomConfig,
  useCollectData,
  useDefault,
  useExportExcel,
  useRowActions,
  useSelection,
  visibleActions,
} from "@ys-knife-crud/react";
import { YsCardView } from "./cardView";
import { YsColumnConfigDialog } from "./columnConfigDialog";
import { YsContextMenu, type YsContextMenuState } from "./contextMenu";
import { YsExportExcelDialog } from "./exportExcelDialog";
import { YsCollectDataDialog } from "./collectDataDialog";
import { YsListView } from "./listView";
import { rowActionsColumn } from "./rowActionsColumn";
import "./table.css";

type RowRecord = Record<string, unknown>;

const DEFAULT_PAGE_SIZE = 20;
const DEFAULT_PAGE_SIZES = [10, 20, 50, 100];
const DEFAULT_EXPORT_PAGE_SIZE = 1000;

/** 选中提示条插槽上下文（供外部自实现选中提示条） */
export interface YsSelectionBarContext {
  selectedRows: unknown[];
  total: number;
  clearSelection: () => void;
  selectAllOnPage: () => void;
  invertSelectionOnPage: () => void;
  pageSize: number;
}

/**
 * YsTable 的 props：与 element-plus 版 table.vue 的 defineProps 同名同义。
 * - Vue 事件改为回调 props：onDataLoaded / onUpdateViewMode / onUpdateShowCheckbox /
 *   onUpdateColumnResizable / onUpdateStickyHeader；
 * - Vue 插槽改为 React props：empty/footer/loading/card/list/selectionBar。
 */
export interface YsTableProps {
  metaFun: CoreTableProps["metaFun"];
  dataFun: CoreTableProps["dataFun"];
  rowActionsFunc?: CoreTableProps["rowActionsFunc"];
  pageSize?: number;
  pageSizes?: number[];
  showCheckbox?: boolean;
  columnResizable?: boolean;
  stickyHeader?: boolean;
  loadCustomConfigFun?: CoreTableProps["loadCustomConfigFun"];
  loadDefaultConfigFun?: CoreTableProps["loadDefaultConfigFun"];
  saveCustomConfigFun?: CoreTableProps["saveCustomConfigFun"];
  exportPageSize?: number;
  exportorFunc?: CoreTableProps["exportorFunc"];
  rowKey?: string;
  viewMode?: ViewMode;
  /** 每次 dataFun 成功返回后触发，携带本次加载的分页结果 */
  onDataLoaded?: (paged: PagedList<unknown>) => void;
  /** 列元数据加载完成（含 reload）后触发，携带本次加载的 Meta。
   *  React 的 ref 句柄不是响应式的，父级需要据此重渲染才能拿到最新 meta。 */
  onMetaLoaded?: (meta: Meta) => void;
  /** 视图模式切换时触发（父级传入 viewMode 时为受控） */
  onUpdateViewMode?: (mode: ViewMode) => void;
  /** 选择列显隐切换时触发（父级传入 showCheckbox 时为受控） */
  onUpdateShowCheckbox?: (show: boolean) => void;
  /** 列宽拖动开关切换时触发（父级传入 columnResizable 时为受控） */
  onUpdateColumnResizable?: (resizable: boolean) => void;
  /** 表头锁定开关切换时触发（父级传入 stickyHeader 时为受控） */
  onUpdateStickyHeader?: (sticky: boolean) => void;
  /** 选中行集合变化时触发（跨页累计选中的行）。
   *  供父级在选中变化时刷新依赖 table.selectedRows 的 UI（如内置命令栏选中条），
   *  因为 React 的 ref 句柄不是响应式的，父级不会因表格内部选中变化而自动重渲染。 */
  onSelectionChange?: (selectedRows: unknown[]) => void;
  /** 空数据提示：表格 / 卡片 / 列表三种视图共享 */
  empty?: ReactNode;
  footer?: ReactNode;
  loading?: ReactNode;
  card?: (row: RowRecord, index: number) => ReactNode;
  list?: (row: RowRecord, index: number) => ReactNode;
  selectionBar?: (ctx: YsSelectionBarContext) => ReactNode;
}

/** 列宽字符串（"120"）解析为像素数字；非法/空值返回 undefined */
function parseColumnWidth(width?: string): number | undefined {
  if (!width) return undefined;
  const parsed = Number.parseInt(width, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * col.render 的返回值转 ReactNode：字符串/数字/React 元素直接呈现，
 * 其他值退化为文本，保证单元格始终可渲染。
 */
function renderCell(value: unknown): ReactNode {
  if (value === null || value === undefined) return null;
  if (isValidElement(value)) return value;
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

export const YsTable = forwardRef<TableApi, YsTableProps>(function YsTable(props, ref) {
  const pageSize = props.pageSize ?? DEFAULT_PAGE_SIZE;
  const pageSizes = props.pageSizes ?? DEFAULT_PAGE_SIZES;
  const rowKey = props.rowKey ?? "id";
  const exportPageSize = props.exportPageSize ?? DEFAULT_EXPORT_PAGE_SIZE;

  /** 最新 props 快照：供内部稳定回调读取父级最新传参 */
  const propsRef = useRef(props);
  propsRef.current = props;

  /* ---------------- 默认状态（useDefault） ---------------- */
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
    setPaged,
    setDataLoading,
    setCurrentPage,
  } = useDefault({ metaFun: props.metaFun, dataFun: props.dataFun, pageSize, pageSizes });

  /* ---------------- 行选择（checkbox 列） ---------------- */
  const {
    selectedRows,
    selectedRowKeys,
    onSelectionChange,
    isRowSelected,
    toggleRowSelection,
    clearSelection,
    selectAllOnPage,
    invertSelectionOnPage,
  } = useSelection({ rows, rowKey });

  /* 选中集合变化时通知父级：React 的 ref 句柄不是响应式的，
     父级（如 YsTablePage）里依赖 table.selectedRows 的 UI（命令栏内置选中条）
     不会因表格内部选中变化自动重渲染，需借此回调手动触发刷新。 */
  useEffect(() => {
    propsRef.current.onSelectionChange?.(selectedRows);
  }, [selectedRows]);

  /* ---------------- 行操作（视图切换/卡片右键与操作列共用） ---------------- */
  const { actions, actionsLoading, loadActions } = useRowActions({ rowActionsFunc: props.rowActionsFunc });

  /* ---------------- 列自定义配置（列定义 / 默认分页大小 / 列宽） ---------------- */
  const {
    customConfigs,
    customConfigLoading,
    customConfigLoaded,
    defaultPageSize,
    configDialogVisible,
    columns,
    loadCustomConfigs,
    updateDefaultPageSize,
    updateColumnWidth,
    openConfigDialog: openHookConfigDialog,
    closeConfigDialog,
    buildDefaultDraftColumns,
    isDefaultDraft,
  } = useCustomConfig(
    {
      loadCustomConfigFun: props.loadCustomConfigFun,
      loadDefaultConfigFun: props.loadDefaultConfigFun,
      saveCustomConfigFun: props.saveCustomConfigFun,
    },
    meta,
  );

  /** 当前生效的每页条数：用户保存的默认值优先，否则回落到 props.pageSize */
  const innerPageSize = defaultPageSize ?? pageSize;

  /**
   * 数据超过一页（或已知还有下一页）时自动显示分页组件。
   * 阈值取「当前每页条数」与「可选条数最小值」的较小者，调大每页后分页不消失。
   */
  const showPagination =
    total > Math.min(innerPageSize, ...pageSizes) || (paged?.hasNext ?? false);

  /* ---------------- 受控 / 非受控状态 ---------------- */
  const viewModeProp = props.viewMode;
  const [innerViewMode, setInnerViewMode] = useState<ViewMode>(viewModeProp ?? "table");
  useEffect(() => {
    if (viewModeProp !== undefined) setInnerViewMode(viewModeProp);
  }, [viewModeProp]);
  // 与 element-plus 版一致：内部态为唯一数据源，prop 只做同步来源。
  // 这样父级仅传初始值（非受控）时，TableApi.setViewMode 才能直接生效。
  const currentViewMode: ViewMode = innerViewMode;

  const showCheckboxProp = props.showCheckbox;
  const [innerShowCheckbox, setInnerShowCheckbox] = useState(showCheckboxProp ?? false);
  useEffect(() => {
    if (showCheckboxProp !== undefined) setInnerShowCheckbox(showCheckboxProp);
  }, [showCheckboxProp]);
  // 同上：受控时由父级回写 prop 触发同步；未回写时内部切换不被打回
  const currentShowCheckbox = innerShowCheckbox;

  const columnResizableProp = props.columnResizable;
  const [innerColumnResizable, setInnerColumnResizable] = useState(columnResizableProp ?? true);
  useEffect(() => {
    if (columnResizableProp !== undefined) setInnerColumnResizable(columnResizableProp);
  }, [columnResizableProp]);
  const currentColumnResizable = innerColumnResizable;

  const stickyHeaderProp = props.stickyHeader;
  const [innerStickyHeader, setInnerStickyHeader] = useState(stickyHeaderProp ?? false);
  useEffect(() => {
    if (stickyHeaderProp !== undefined) setInnerStickyHeader(stickyHeaderProp);
  }, [stickyHeaderProp]);
  const currentStickyHeader = innerStickyHeader;

  /* ---------------- 导出 Excel（useExportExcel） ---------------- */
  const {
    exportOptions,
    exportDialogVisible,
    exporting,
    exportFetched,
    exportTotal,
    exportTotalKnown,
    exportEtaSeconds,
    exportPercent,
    exportCancelledVisible,
    exportCancelledRows,
    openExportDialog,
    closeExportDialog,
    doExport,
    cancelExport,
    keepPartialExport,
    discardPartialExport,
  } = useExportExcel({
    props: { dataFun: props.dataFun, exportSelected: currentShowCheckbox, exportorFunc: props.exportorFunc },
    tableName: meta?.displayName ?? "数据",
    columns,
    currentRows: rows,
    selectedRows,
    total,
    totalKnown,
    exportPageSize,
    hasMorePage: showPagination,
  });

  /* ---------------- 收集数据（useCollectData） ---------------- */
  const {
    collectOptions,
    collectDialogVisible,
    collecting,
    collectFetched,
    collectTotal,
    collectTotalKnown,
    collectEtaSeconds,
    collectPercent,
    collectTitle,
    collectMaxCount,
    onCollectClick: openCollectDialog,
    closeCollectDialog,
    doCollect,
    cancelCollect,
  } = useCollectData({
    props: { dataFun: props.dataFun },
    selectable: currentShowCheckbox,
    currentRows: rows,
    selectedRows,
    total,
    totalKnown,
    hasMorePage: showPagination,
    columns,
    allColumns: meta?.columns ?? [],
  });

  const setViewMode = useCallback((mode: ViewMode): void => {
    setInnerViewMode(mode);
    propsRef.current.onUpdateViewMode?.(mode);
  }, []);

  const setSelectable = useCallback(
    (selectable: boolean): void => {
      setInnerShowCheckbox(selectable);
      propsRef.current.onUpdateShowCheckbox?.(selectable);
      // 关闭选择列时清空累计选中，避免隐藏状态下残留选择影响导出范围
      if (!selectable) clearSelection();
    },
    [clearSelection],
  );

  const setColumnResizable = useCallback((resizable: boolean): void => {
    setInnerColumnResizable(resizable);
    propsRef.current.onUpdateColumnResizable?.(resizable);
  }, []);

  const setStickyHeader = useCallback((sticky: boolean): void => {
    setInnerStickyHeader(sticky);
    propsRef.current.onUpdateStickyHeader?.(sticky);
  }, []);

  /* ---------------- 数据加载与分页 ---------------- */
  // 函数型 prop 一律「每帧同步到 ref + 调用走 ref.current」：
  // 消费方换函数引用不会触发重载（需要时由消费方调 reload() 或给组件换 key）。
  const dataFunRef = useRef(props.dataFun);
  dataFunRef.current = props.dataFun;
  const pageSizeRef = useRef(pageSize);
  pageSizeRef.current = pageSize;
  const defaultPageSizeRef = useRef(defaultPageSize);
  defaultPageSizeRef.current = defaultPageSize;
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const onDataLoadedRef = useRef(props.onDataLoaded);
  onDataLoadedRef.current = props.onDataLoaded;
  const onMetaLoadedRef = useRef(props.onMetaLoaded);
  onMetaLoadedRef.current = props.onMetaLoaded;

  /* meta 加载 / 重载完成后通知父级：React 的 ref 句柄不是响应式的，
     父级依赖 meta 的派生数据（如高级查询字段）需要回调触发重渲染才能更新 */
  useEffect(() => {
    if (meta) onMetaLoadedRef.current?.(meta);
  }, [meta]);

  /** 请求序号：并发加载时只应用最后一次结果，避免旧响应覆盖新数据 */
  const loadSeqRef = useRef(0);

  /** 首个数据请求是否已发出：任何来源（首屏 / reload / refresh / goto）先发即标记，
   *  首屏加载据此避免重复请求 */
  const initialLoadRef = useRef(false);

  const loadData = useCallback(
    async (options?: { limit?: number; page?: number; signal?: AbortSignal }): Promise<void> => {
      initialLoadRef.current = true;
      const seq = ++loadSeqRef.current;
      const limit = options?.limit ?? defaultPageSizeRef.current ?? pageSizeRef.current;
      const page = options?.page ?? currentPageRef.current;
      setDataLoading(true);
      try {
        const result = await dataFunRef.current({ limit, offset: (page - 1) * limit }, options?.signal);
        if (seq !== loadSeqRef.current) return;
        setPaged(result);
        // 请求成功才通知外部；异常时 await 直接抛出，不会走到这里
        onDataLoadedRef.current?.(result);
      } finally {
        if (seq === loadSeqRef.current) setDataLoading(false);
      }
    },
    [setDataLoading, setPaged],
  );

  /** 翻页：更新页码并重新请求对应 offset 的数据 */
  const onPageChange = useCallback(
    (page: number): void => {
      currentPageRef.current = page;
      setCurrentPage(page);
      void loadData({ page });
    },
    [loadData, setCurrentPage],
  );

  /**
   * 切换每页条数：先持久化为默认值（innerPageSize 立即反映新值），
   * 再回到第一页按新 limit 重新请求。
   */
  const onSizeChange = useCallback(
    (size: number): void => {
      updateDefaultPageSize(size);
      currentPageRef.current = 1;
      setCurrentPage(1);
      void loadData({ limit: size, page: 1 });
    },
    [loadData, setCurrentPage, updateDefaultPageSize],
  );

  /**
   * 首屏数据加载：等列自定义配置加载完成后再拉第一页。
   * 配置里可能带着用户保存的 pageSize，若挂载时就按 props.pageSize 先查一次、
   * 配置回填后再查一次，首个请求必然浪费（limit=20 → limit=10）。
   * 延后到挂载 effect 之后还让 YsTablePage 有机会先把查询面板默认条件并入首请求。
   * 配置缺失 / 加载失败也会置 customConfigLoaded，不会卡住首屏。
   */
  useEffect(() => {
    if (initialLoadRef.current || !customConfigLoaded) return;
    void loadData({ page: 1 });
  }, [customConfigLoaded, loadData]);

  /** reload() 触发的重载令牌：等默认分页大小等状态提交后再拉数据 */
  const [reloadToken, setReloadToken] = useState(0);
  const handledReloadTokenRef = useRef(0);
  useEffect(() => {
    if (reloadToken === handledReloadTokenRef.current) return;
    handledReloadTokenRef.current = reloadToken;
    void loadData({ page: 1 });
  }, [reloadToken, loadData]);

  /** 外部 pageSize 变化：走与用户下拉切换同一路径（持久化为默认值、回第一页、重新加载） */
  const prevPageSizeRef = useRef(pageSize);
  useEffect(() => {
    if (prevPageSizeRef.current === pageSize) return;
    prevPageSizeRef.current = pageSize;
    onSizeChange(pageSize);
  }, [pageSize, onSizeChange]);

  /**
   * 重新加载：metaFun / 行操作 / 列自定义配置 三者并行加载，
   * 全部完成后再按（可能已更新的）默认分页大小回到第一页加载数据。
   */
  async function reload(): Promise<void> {
    await Promise.all([loadMeta(), loadActions(), loadCustomConfigs()]);
    currentPageRef.current = 1;
    setCurrentPage(1);
    setReloadToken((token) => token + 1);
  }

  /**
   * 仅刷新当前页数据：保留页码 / 每页条数与选中状态，不重载 meta / 行操作 / 配置。
   */
  function refresh(): void {
    void loadData();
  }

  /**
   * 跳转到指定页并仅重新加载数据（缺省第一页）：不重载 meta / 行操作 / 列自定义配置。
   * 供 YsTablePage 的查询 / 重置使用——筛选条件变化时只需从第一页重查数据，
   * 避免元数据与用户配置的重复请求以及列重建造成的页面闪烁。
   */
  function goto(page = 1): void {
    const target = Math.max(1, Math.floor(page));
    currentPageRef.current = target;
    setCurrentPage(target);
    void loadData({ page: target });
  }

  /* ---------------- 列宽拖拽（antd 无 resizable，用表头右缘手柄自实现） ---------------- */
  const [dragWidth, setDragWidth] = useState<{ propertyPath: string; width: number } | null>(null);

  function startResize(
    event: ReactMouseEvent<HTMLElement>,
    propertyPath: string,
    startWidth: number,
  ): void {
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const widthAt = (clientX: number): number => Math.max(40, Math.round(startWidth + clientX - startX));
    const onMove = (moveEvent: MouseEvent): void => {
      setDragWidth({ propertyPath, width: widthAt(moveEvent.clientX) });
    };
    const onUp = (upEvent: MouseEvent): void => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      document.body.style.userSelect = "";
      const width = widthAt(upEvent.clientX);
      setDragWidth(null);
      updateColumnWidth(propertyPath, width);
    };
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  }

  /* ---------------- 卡片 / 列表视图：行操作右键菜单 ---------------- */
  const [cardMenu, setCardMenu] = useState<YsContextMenuState | null>(null);
  const cardMenuActions = cardMenu ? visibleActions(actions, cardMenu.row) : [];

  /**
   * 卡片右键：存在行操作时拦截浏览器默认菜单并弹出自定义菜单。
   * 位置做视口边界收敛，避免菜单溢出屏幕。
   */
  function onCardContextMenu(event: ReactMouseEvent<HTMLDivElement>, row: RowRecord): void {
    // 该行没有任何可见行操作（action.show 过滤后为空）：不拦截，保留浏览器原生右键菜单，
    // 避免弹出一个没有菜单项的空菜单。
    const rowActions = visibleActions(actions, row);
    if (rowActions.length === 0) return;
    event.preventDefault();
    const menuWidth = 176;
    const itemHeight = 34;
    const menuHeight = rowActions.length * itemHeight + 8;
    setCardMenu({
      x: Math.min(event.clientX, window.innerWidth - menuWidth - 8),
      y: Math.min(event.clientY, window.innerHeight - menuHeight - 8),
      row,
    });
  }

  function onCardCheck(row: RowRecord, checked: boolean): void {
    toggleRowSelection(row, checked);
  }

  function onCardMenuAction(action: Action<unknown>): void {
    const row = cardMenu?.row;
    setCardMenu(null);
    if (row) void action.execute(row, tableApi);
  }

  /* ---------------- 列设置对话框（草稿由本组件维护） ---------------- */
  const [draftColumns, setDraftColumns] = useState<DraftColumn[]>([]);

  /** 参与显示的列（按 displayOrder 排序），用于生成列设置草稿 */
  const displayColumns = useMemo<Column[]>(() => {
    return (meta?.columns ?? [])
      .map((col, index) => ({ col, index }))
      .filter(({ col }) => col.showForDisplay ?? true)
      .sort((a, b) => (a.col.displayOrder ?? a.index) - (b.col.displayOrder ?? b.index))
      .map(({ col }) => col);
  }, [meta]);

  function buildDraftColumns(): DraftColumn[] {
    const configColumns = customConfigs.columns;
    return displayColumns
      .map((col, index) => ({ col, config: configColumns[col.propertyPath], index }))
      .sort((a, b) => (a.config?.order ?? a.index) - (b.config?.order ?? b.index))
      .map(({ col, config }) => ({
        propertyPath: col.propertyPath,
        displayName: col.displayName ?? col.propertyPath,
        visible: config?.visible ?? true,
        width: config?.width ?? "",
      }));
  }

  function openConfigDialog(): void {
    setDraftColumns(buildDraftColumns());
    openHookConfigDialog();
  }

  /** 重置草稿：恢复到 loadDefaultConfigFun 提供的默认配置（未提供时为全部可见、按 displayOrder、空宽度） */
  function resetDraftColumns(): void {
    setDraftColumns(buildDefaultDraftColumns());
  }

  function moveDraftColumns(index: number, delta: number): void {
    setDraftColumns((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      if (!item) return prev;
      next.splice(target, 0, item);
      return next;
    });
  }

  /** 与默认配置一致（含重置后未再修改）保存空 columns（表示继续跟随默认）；否则保存全量草稿 */
  async function saveConfigDialog(): Promise<void> {
    const isDefault = isDefaultDraft(draftColumns);
    const configColumns: Record<string, CustomColumnConfig> = {};
    if (!isDefault) {
      draftColumns.forEach((draft, index) => {
        configColumns[draft.propertyPath] = {
          propertyPath: draft.propertyPath,
          visible: draft.visible,
          order: index,
          width: draft.width,
        };
      });
    }
    const configs: CustomConfig = { pageSize: defaultPageSize, columns: configColumns };
    await propsRef.current.saveCustomConfigFun?.(configs);
    closeConfigDialog();
    // 保存后重新读取配置，让 useCustomConfig 的 columns 反映最新保存结果
    // （仅提供默认配置时同样需要重载：空 columns 要回落到默认配置的列）
    if (propsRef.current.loadCustomConfigFun || propsRef.current.loadDefaultConfigFun) {
      await loadCustomConfigs();
    }
  }

  /* ---------------- 视图加载态（三视图共用同一个遮罩） ---------------- */
  const viewLoading = metaLoading || dataLoading || actionsLoading || customConfigLoading;

  /* ---------------- 已提供插槽名（供外部菜单决定视图切换入口） ---------------- */
  const slotNames: string[] = [];
  if (props.empty != null) slotNames.push("empty");
  if (props.footer != null) slotNames.push("footer");
  if (props.loading != null) slotNames.push("loading");
  if (props.card != null) slotNames.push("card");
  if (props.list != null) slotNames.push("list");
  if (props.selectionBar != null) slotNames.push("selectionBar");

  /* ---------------- TableApi（状态用 getter 返回当前值） ---------------- */
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const pagedRef = useRef(paged);
  pagedRef.current = paged;
  const viewModeRef = useRef(currentViewMode);
  viewModeRef.current = currentViewMode;
  const showCheckboxRef = useRef(currentShowCheckbox);
  showCheckboxRef.current = currentShowCheckbox;
  const columnResizableRef = useRef(currentColumnResizable);
  columnResizableRef.current = currentColumnResizable;
  const stickyHeaderRef = useRef(currentStickyHeader);
  stickyHeaderRef.current = currentStickyHeader;
  const selectedRowsRef = useRef(selectedRows);
  selectedRowsRef.current = selectedRows;
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const slotNamesRef = useRef<string[]>(slotNames);
  slotNamesRef.current = slotNames;

  /** TableApi.subscribe 的监听器集合 */
  const listenersRef = useRef<Set<() => void>>(new Set());
  const subscribe = useCallback((listener: () => void): (() => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);
  /** 视图 / 选择列状态变化后通知订阅者：放在 effect 里，确保 getter 已读到新值，
   *  这样视图切换、选择行开关等外部控件才能跟内置操作菜单的变化保持同步 */
  useEffect(() => {
    listenersRef.current.forEach((listener) => listener());
  }, [currentViewMode, currentShowCheckbox]);

  const tableApi: TableApi = {
    get meta() {
      return metaRef.current;
    },
    get paged() {
      return pagedRef.current;
    },
    get currentPage() {
      return currentPageRef.current;
    },
    get viewMode() {
      return viewModeRef.current;
    },
    get selectable() {
      return showCheckboxRef.current;
    },
    get columnResizable() {
      return columnResizableRef.current;
    },
    get stickyHeader() {
      return stickyHeaderRef.current;
    },
    get slotNames() {
      return slotNamesRef.current;
    },
    get selectedRows() {
      return selectedRowsRef.current;
    },
    get rows() {
      return rowsRef.current;
    },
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
    subscribe,
  };

  /**
   * 对外暴露稳定的 TableApi 外壳。
   * tableApi 每次渲染都是新对象；若直接把新对象交给 useImperativeHandle，
   * React 会在每次渲染后重新调用 callback ref（如 YsTablePage 里的 ref 回调），
   * 回调里的 setState 又会触发下一轮渲染，最终报 "Maximum update depth exceeded"。
   * 这里只创建一次 Proxy：引用稳定，属性/方法转发到「最近一次渲染」的 tableApi，
   * 因此既能避免 callback ref 抖动，又不会拿到旧闭包。
   */
  const latestApiRef = useRef<TableApi>(tableApi);
  latestApiRef.current = tableApi;
  const stableApiRef = useRef<TableApi | null>(null);
  if (stableApiRef.current === null) {
    stableApiRef.current = new Proxy({} as TableApi, {
      get: (_target, key) => Reflect.get(latestApiRef.current, key),
      has: (_target, key) => Reflect.has(latestApiRef.current, key),
    });
  }

  useImperativeHandle(ref, () => stableApiRef.current as TableApi, []);

  /* ---------------- antd 列定义 ---------------- */
  const antdColumns: ColumnType<RowRecord>[] = columns.map((col) => {
    const width =
      dragWidth?.propertyPath === col.propertyPath ? dragWidth.width : parseColumnWidth(col.width);
    // 捕获到 const 以便在 onCell 闭包里保留非空收窄
    const align = col.align;
    return {
      key: col.propertyPath,
      // antd v4 支持数组 dataIndex 做嵌套取值（record.a.b.c），
      // 但 key 始终保持完整 propertyPath 字符串——列设置/列宽持久化/导出寻址都以它为 key
      dataIndex: col.propertyPath.includes(".")
        ? col.propertyPath.split(".")
        : col.propertyPath,
      // 列头：description 有值时在标题后渲染问号图标，hover 显示说明
      title: col.description?.trim() ? (
        <span className="yk-table__col-title">
          {formatColumnHeader(col)}
          <Tooltip title={col.description}>
            <span className="yk-table__col-help" aria-label={col.description}>
              ?
            </span>
          </Tooltip>
        </span>
      ) : (
        formatColumnHeader(col)
      ),
      width,
      ellipsis: true,
      render: col.render || col.formatter
        ? (value: unknown, record: RowRecord) => {
            // value 由 antd 按 dataIndex（数组形式已支持嵌套路径）自动取好，
            // 这里只套 formatter，不再调 formatCellValue 重复取值
            const formatted = col.formatter ? col.formatter(record, value, col) : value;
            return renderCell(col.render ? col.render(record, value, formatted, col) : formatted);
          }
        : (value: unknown) => renderCell(value),
      // col.align 只作用于数据单元格：rc-table 的 column.align 会同时作用表头，
      // 且其内联样式优先级高于 onHeaderCell 的 style（无法覆盖），故不传 column.align
      onCell: align ? () => ({ style: { textAlign: align } }) : undefined,
      onHeaderCell: () => ({
        className: `yk-table__col-header${currentColumnResizable ? " yk-table__col-header--resizable" : ""}`,
        // 列头不跟随 col.align，始终居中
        style: { textAlign: "center" },
        ...(currentColumnResizable
          ? {
              onMouseDown: (event: ReactMouseEvent<HTMLTableCellElement>) => {
                const rect = event.currentTarget.getBoundingClientRect();
                // 仅在表头右缘 8px 内启用拖拽，避免抢占表头其它交互
                if (event.clientX < rect.right - 8) return;
                startResize(event, col.propertyPath, width ?? rect.width);
              },
            }
          : {}),
      }),
    };
  });

  const actionsColumn = rowActionsColumn({ actions, table: tableApi });
  if (actionsColumn) antdColumns.push(actionsColumn);

  /** 未配置列宽时的估算宽度 */
  const DEFAULT_COLUMN_WIDTH = 120;
  const actionsWidth =
    actions.length > 0 ? actions.length * 34 + (actions.length - 1) * 12 + 30 : 0;
  /**
   * 表格最小宽度 = 数据列（未配置宽度按 120）+ 勾选列 48 + 操作列（按按钮数估算）。
   * 列多到放不下时由 .yk-table__view-area 横向滚动：antd 在未设 scroll.x 时会把
   * 所有列压进容器宽度，不会产生横向滚动条；因此把表格整体撑到最小宽度，
   * 交给外层滚动容器统一出横向滚动条。
   */
  const tableMinWidth =
    columns.reduce((sum, col) => {
      const width =
        dragWidth?.propertyPath === col.propertyPath
          ? dragWidth.width
          : parseColumnWidth(col.width);
      return sum + (width || DEFAULT_COLUMN_WIDTH);
    }, 0) +
    actionsWidth +
    (currentShowCheckbox ? 48 : 0);

  /** 视图区引用：用于测量可用高度，换算成 antd 表体高度（scroll.y） */
  const viewAreaRef = useRef<HTMLDivElement | null>(null);
  /** 表体高度（view-area 高度 - 表头高度）；未测量到时为 undefined（由表格自然撑开） */
  const [tableBodyHeight, setTableBodyHeight] = useState<number | undefined>(undefined);

  /**
   * 表格视图改用 antd 原生滚动：scroll.x 撑开总宽、scroll.y 让表体在表头下方独立滚动。
   * 这样横向滚动条属于表体底部、竖向滚动条从表头下方开始，看起来就是表格自带的滚动能力，
   * 而不是外层容器（view-area）加出来的一根。仅在「锁定表头」开启时才设 scroll.y——
   * 关闭时表格自然撑开、表头随内容滚走（由 view-area 统一滚动）。
   */
  useEffect(() => {
    if (currentViewMode !== "table" || !currentStickyHeader) {
      setTableBodyHeight(undefined);
      return;
    }
    const el = viewAreaRef.current;
    if (!el) return;
    const measure = (): void => {
      const header = el.querySelector<HTMLElement>(".ant-table-header");
      const height = el.clientHeight - (header?.offsetHeight ?? 0);
      const next = height > 0 ? height : undefined;
      // 相等时跳过，避免 ResizeObserver 与 state 互相触发形成循环
      setTableBodyHeight((prev) => (prev === next || (prev !== undefined && next !== undefined && Math.abs(prev - next) <= 1) ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [currentViewMode, currentStickyHeader, tableBodyHeight, columns.length]);

  const rowSelection = currentShowCheckbox
    ? {
        selectedRowKeys: selectedRowKeys as Key[],
        preserveSelectedRowKeys: true,
        onChange: (_keys: Key[], selectedRowsOnPage: RowRecord[]) => onSelectionChange(selectedRowsOnPage),
      }
    : undefined;

  const selectionBarContext: YsSelectionBarContext = {
    selectedRows,
    total,
    clearSelection,
    selectAllOnPage,
    invertSelectionOnPage,
    pageSize: innerPageSize,
  };

  /** 分页交互：条数变化走切换每页条数路径，否则翻页 */
  function handlePaginationChange(page: number, size: number): void {
    if (size !== innerPageSize) {
      onSizeChange(size);
      return;
    }
    onPageChange(page);
  }

  return (
    <div className="yk-table">
      {props.selectionBar ? <div className="yk-table__selection-bar-slot">{props.selectionBar(selectionBarContext)}</div> : null}

      <div
        ref={viewAreaRef}
        className={`yk-table__view-area${currentViewMode === "table" && currentStickyHeader ? " yk-table__view-area--native-scroll" : ""}`}
      >
        {currentViewMode === "table" ? (
          <div className="yk-table__table-wrap">
            <Table<RowRecord>
              columns={antdColumns}
              dataSource={rows}
              rowKey={rowKey}
              /* 不传 bordered：使用 antd 默认样式（仅横向行分隔线，不显示列间竖线） */
              pagination={false}
              rowSelection={rowSelection}
              scroll={{ x: tableMinWidth, y: currentStickyHeader ? tableBodyHeight : undefined }}
              locale={{ emptyText: props.empty ?? <Empty description="暂无数据" /> }}
            />
          </div>
        ) : currentViewMode === "card" ? (
          <YsCardView
            rows={rows}
            rowKey={rowKey}
            showCheckbox={currentShowCheckbox}
            loading={viewLoading}
            hasActions={actions.length > 0}
            isSelected={isRowSelected}
            onCheck={onCardCheck}
            onContextMenu={onCardContextMenu}
            card={props.card}
            empty={props.empty}
          />
        ) : (
          <YsListView
            rows={rows}
            rowKey={rowKey}
            showCheckbox={currentShowCheckbox}
            loading={viewLoading}
            hasActions={actions.length > 0}
            isSelected={isRowSelected}
            onCheck={onCardCheck}
            onContextMenu={onCardContextMenu}
            list={props.list}
            empty={props.empty}
          />
        )}

        {viewLoading ? (
          <div className="yk-table__loading-mask">
            {props.loading ?? <span className="yk-table__loading-spinner" aria-label="加载中" />}
          </div>
        ) : null}
      </div>

      {showPagination || props.footer != null ? (
        <div className="yk-table__footer">
          <div className="yk-table__footer-extra">{props.footer}</div>
          {showPagination ? (
            <Pagination
              className="yk-table__pagination"
              size="small"
              current={currentPage}
              pageSize={innerPageSize}
              total={total}
              pageSizeOptions={pageSizes}
              showSizeChanger
              showTotal={totalKnown ? (value) => `共 ${value} 条` : undefined}
              onChange={handlePaginationChange}
            />
          ) : null}
        </div>
      ) : null}

      <YsContextMenu
        menu={cardMenu}
        actions={cardMenuActions}
        isEnabled={isEnabled}
        onClose={() => setCardMenu(null)}
        onSelect={onCardMenuAction}
      />

      <YsColumnConfigDialog
        open={configDialogVisible}
        drafts={draftColumns}
        onCancel={closeConfigDialog}
        onSave={saveConfigDialog}
        onReset={resetDraftColumns}
        onMove={moveDraftColumns}
        onDraftsChange={setDraftColumns}
      />

      <YsExportExcelDialog
        open={exportDialogVisible}
        options={exportOptions}
        exporting={exporting}
        fetched={exportFetched}
        total={exportTotal}
        totalKnown={exportTotalKnown}
        percent={exportPercent}
        etaSeconds={exportEtaSeconds}
        cancelledVisible={exportCancelledVisible}
        cancelledRows={exportCancelledRows}
        onExport={(scope) => void doExport(scope)}
        onCancelExport={cancelExport}
        onKeepPartial={() => void keepPartialExport()}
        onDiscardPartial={() => void discardPartialExport()}
        onClose={closeExportDialog}
      />

      <YsCollectDataDialog
        open={collectDialogVisible}
        title={collectTitle}
        options={collectOptions}
        collecting={collecting}
        fetched={collectFetched}
        total={collectTotal}
        totalKnown={collectTotalKnown}
        percent={collectPercent}
        etaSeconds={collectEtaSeconds}
        maxCount={collectMaxCount}
        onCollect={(scope) => void doCollect(scope)}
        onCancelCollect={cancelCollect}
        onClose={closeCollectDialog}
      />
    </div>
  );
});
