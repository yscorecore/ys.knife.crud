import type { Meta, MetaFunc } from "./meta"
import type { LoadDataFunc } from "./page"
import { type PagedList } from "ys.knife.query.js"
import type { RowActionsFunc } from "./action"
import type { loadCustomConfigFunc as loadCustomConfigFunc, loadDefaultConfigFunc, saveCustomConfigFunc } from "./customConfig"
import type { ExportApiFunc } from "./export"

/**
 * 行操作 props
 */
export interface RowActionsProps {
    readonly rowActionsFunc?: RowActionsFunc<unknown>;
}
export interface SelectionProps {
    showCheckbox?: boolean,
}

/**
 * 列宽拖动相关 props
 */
export interface ColumnResizeProps {
    /** 是否允许拖动表头列边界调整列宽（el-table-column resizable），默认 true。
     *  仅表格视图生效；受控（v-model:column-resizable）与非受控模式均可切换 */
    readonly columnResizable?: boolean;
}

/**
 * 表头锁定相关 props
 */
export interface StickyHeaderProps {
    /** 是否锁定表头（内容区滚动时表头粘在顶部始终可见），默认 false。
     *  仅表格视图生效；受控（v-model:sticky-header）与非受控模式均可切换 */
    readonly stickyHeader?: boolean;
}

/**
 * 表格的展示形态：
 * - table：传统表格视图（默认）
 * - card：卡片网格视图（卡片内容可经 #card 插槽自定义，默认 JSON 序列化展示整行）
 * - list：列表视图，一行一条数据、占满整行宽度（行内容可经 #list 插槽自定义，
 *   默认 JSON 序列化展示整行；checkbox 在行首，行操作右键菜单与卡片视图共用）
 */
export type ViewMode = "table" | "card" | "list"

/**
 * 展示形态相关 props
 */
export interface ViewProps {
    /** 展示形态，默认 "table"。配合 update:viewMode 事件可使用 v-model:view-mode 受控切换。
     *  Table 不内置任何视图切换控件——切换入口（按钮 / radio / 菜单）一律由外部实现，
     *  经 v-model:view-mode 或 TableApi.setViewMode 驱动 */
    readonly viewMode?: ViewMode;
}
/**
 * 自定义列的配置 props
 */
export interface CustomConfigProps {
    /** 可选。加载用户已保存的列设置/默认分页大小；
     *  返回 null 或 columns 为空（首次使用 / 重置过列设置）时回落到 loadDefaultConfigFun */
    readonly loadCustomConfigFun?: loadCustomConfigFunc;
    /** 可选。业务预设的默认列设置/默认分页大小：
     *  用户首次使用、重置列设置后作为生效配置；重置按钮也恢复到这份默认态 */
    readonly loadDefaultConfigFun?: loadDefaultConfigFunc;
    readonly saveCustomConfigFun?: saveCustomConfigFunc;
}
export interface ExportExcelProps {
    /** 可选。导出实现工厂；缺省使用 core 的控制台假实现（createConsoleExportApiFunc，只打日志不产出文件） */
    readonly exportorFunc?: ExportApiFunc;
    readonly exportPageSize?: number;

}

/**
 * 收集完成的附加信息（CollectorFunc 的第二个参数）：
 * 除收集到的行之外，告知实际范围与是否因上限被截断。
 */
export interface CollectInfo {
    /** 实际收集的数据范围 */
    readonly scope: ExportScope;
    /** 是否因达到 maxCollectCount 上限被截断（true 时 rows 仅为前 maxCollectCount 条） */
    readonly truncated: boolean;
    /** 本次生效的条数上限（= maxCollectCount） */
    readonly maxCount: number;
}

/**
 * 收集数据回调：第一个参数是原始行对象数组（完整字段，不按可见列投影），
 * 第二个参数带上范围与截断信息。返回 Promise 时组件会等待其完成。
 */
export type CollectorFunc = (
    rows: Record<string, unknown>[],
    info: CollectInfo,
) => void | Promise<void>;

export interface DefaultProps {
    readonly metaFun: MetaFunc
    /** 数据源：入参为 LoadDataReq，携带结构化的 filterObj / orderByObj / aggObj */
    readonly dataFun: LoadDataFunc,
    readonly pageSize: number,
    readonly pageSizes: number[],
}


/** TableProps 是组件的「输入契约」：父组件通过 props 传入 */
export interface TableProps extends RowActionsProps, SelectionProps, ColumnResizeProps, StickyHeaderProps, ViewProps, CustomConfigProps, ExportExcelProps, DefaultProps {

}

/**
 * TableApi 是组件的「输出契约」：组件通过 defineExpose 暴露、
 * 父组件通过模板 ref 调用的 API。
 *
 * 组件实现侧用 `satisfies` 校验 exposed 对象覆盖本接口的全部成员，
 * 缺少任何方法/状态都会编译报错，从而强制组件实现该契约。
 *
 * 注意：这里的状态成员是「解包后」的视图（如 selectedRows: unknown[]），
 * 因为父组件经模板 ref 访问 expose 代理时 ref 会被自动解包；
 * 组件内部实现时每个状态对应一个 Ref<成员类型>（见 Table.vue 的 ExposedShape）。
 */
export interface TableApi {
    /** 列元数据（metaFun 加载结果，未加载完成时为 null） */
    readonly meta: Meta | null
    /** 当前页数据（dataFun 加载结果，未加载完成时为 null） */
    readonly paged: PagedList<unknown> | null
    /** 当前页码（1 基） */
    readonly currentPage: number
    /** 当前生效的展示形态（受控 / 非受控模式下均反映实际值） */
    readonly viewMode: ViewMode
    /** 表格行当前是否可选择（选择列是否显示；受控 / 非受控模式下均反映实际值） */
    readonly selectable: boolean
    /** 当前是否允许拖动表头列边界调整列宽（受控 / 非受控模式下均反映实际值） */
    readonly columnResizable: boolean
    /** 当前是否锁定表头（内容区滚动时表头粘在顶部；受控 / 非受控模式下均反映实际值） */
    readonly stickyHeader: boolean
    /**
     * 父组件当前已提供的插槽名列表（如 "card" / "list"）。
     * 外部操作菜单据此决定是否显示「卡片视图 / 列表视图」入口——
     * 未提供对应插槽时切换过去只有 JSON 兜底，不应暴露入口。
     */
    readonly slotNames: readonly string[]
    /** checkbox 列当前选中的行（跨页累计，reserve-selection） */
    readonly selectedRows: unknown[]
    /** 当前页的行数据（dataFun 返回的 PagedList.items；挂载前为空数组） */
    readonly rows: unknown[]
    /** 重新加载元数据、数据与行操作（会回到第一页） */
    reload(): void
    /**
     * 仅刷新当前页数据：保留当前页码、每页条数与筛选状态，
     * 不重新加载元数据 / 行操作 / 列自定义配置，也不回到第一页。
     * 适用于「数据刚被外部改动、只想重拉当前列表」的场景。
     */
    refresh(): void
    /**
     * 跳转到指定页并仅重新加载数据（page 缺省为 1，小于 1 按 1 处理）：
     * 不重新加载元数据 / 行操作 / 列自定义配置。
     * 适用于「筛选条件变了、需要从第一页重查」或「直接跳到某一页」的场景，
     * 相比 reload() 不重复请求元数据与用户配置，列也不会重建，页面不会整体闪一下。
     */
    goto(page?: number): void
    /**
     * 切换展示形态。受控（v-model:view-mode）与非受控（仅初始值/不传）模式均可：
     * 内部更新实际视图并照常派发 update:viewMode。
     */
    setViewMode(mode: ViewMode): void
    /**
     * 切换表格行的可选择状态（选择列显隐）。受控（v-model:show-checkbox）与非受控
     * 模式均可：内部更新实际状态并照常派发 update:showCheckbox；关闭时自动清空累计选中。
     */
    setSelectable(selectable: boolean): void
    /**
     * 切换列宽拖动开关（表头列边界是否可拖）。受控（v-model:column-resizable）
     * 与非受控模式均可：内部更新实际状态并照常派发 update:columnResizable。
     */
    setColumnResizable(resizable: boolean): void
    /**
     * 切换表头锁定开关（内容区滚动时表头是否粘在顶部）。受控（v-model:sticky-header）
     * 与非受控模式均可：内部更新实际状态并照常派发 update:stickyHeader。
     */
    setStickyHeader(sticky: boolean): void
    /** 清空全部选中（含其他页的选中） */
    clearSelection(): void
    /** 选中当前页所有行（其他页已选中不受影响），供外部自定义选中提示条调用 */
    selectAllOnPage(): void
    /** 反选当前页行（其他页已选中不受影响），供外部自定义选中提示条调用 */
    invertSelectionOnPage(): void
    /**
     * 打开内置列设置对话框。Table 不渲染入口按钮——由外部自实现按钮经此入口打开面板。
     */
    openConfigDialog(): void
    /**
     * 打开内置导出 Excel 对话框。Table 不渲染入口按钮——由外部自实现按钮经此入口打开对话框。
     */
    openExportDialog(): void
    /**
     * 打开内置「收集数据」对话框（选择范围 → 分页收集 → 回调 collectorFunc）。
     * Table 不渲染入口按钮——由外部自实现按钮经此入口打开对话框。
     * collectorFunc 为收集完成回调（必填）；其余收集参数经 options 传入。
     */
    openCollectDialog(collectorFunc: CollectorFunc, options?: CollectOpenOptions): void
    /**
     * 订阅表格状态变化（视图模式 / 选择列显隐），返回取消订阅函数。
     * 供 React 等「非响应式」实现使用：外部控件（视图切换、选择行开关等）在
     * 表格状态被其它入口（如内置操作菜单）改变后据此重渲染、读取最新 getter。
     * 可选——Vue 等响应式实现无需提供；未提供时调用方只能在自身交互后刷新。
     */
    subscribe?(listener: () => void): () => void
}

/** openCollectDialog 的调用参数（不含收集回调，回调单独作为第一个参数传入） */
export interface CollectOpenOptions {
    /** 对话框标题，默认「收集数据」；可按业务语义自定义，如「打印出库」 */
    collectorTitle?: string;
    /** 收集「所有数据」时每次分页拉取的条数，默认 1000（独立于界面分页大小） */
    collectPageSize?: number;
    /** 单次收集的条数上限，达到即截断并回调，默认 10000 */
    maxCollectCount?: number;
    /** 是否按 Column.formatter 格式化收集结果，默认 true */
    format?: boolean;
    /**
     * 是否平铺导航数据，默认 false。
     * 为 true 时以列的 propertyPath 作为字面量键输出：
     * 原始 { a: { b: 1 } }、propertyPath 为 "a.b" → { "a.b": 1 }。
     */
    flat?: boolean;
    /** 是否只收集当前表格可见列的属性，默认 false（收集整行所有字段） */
    visibleColumnsOnly?: boolean;
}



/**
 * 列设置面板里单个可编辑列的草稿（运行时结构）：
 * 由 UI 层生成（基于 meta + CustomConfig），用户编辑后再回写 CustomConfig。
 * 与 CustomColumnConfig 的区别：width 缺省时为空字符串（而非可选），
 * visible 缺省视为 true，order 由数组下标决定。
 */
export interface DraftColumn {
    propertyPath: string,
    displayName: string,
    visible: boolean,
    width: string,
}

/**
 * 导出范围：选中 / 当前页 / 所有。
 * UI 层用此类型标识导出对话框里的三个范围按钮，
 * 导出逻辑（useExportExcel）据此分派：selected/page 直接写，all 走逐页流式。
 */
export type ExportScope = "selected" | "page" | "all"

/**
 * 导出选项（UI 层 useExportExcel 计算得出，驱动导出对话框按钮组）。
 * disabled 为 true 时按钮置灰（如未选中任何行时的「导出选中」）。
 */
export interface ExportOption {
    value: ExportScope,
    label: string,
    disabled: boolean,
}
