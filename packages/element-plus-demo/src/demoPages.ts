import type { Component } from "vue";
import EmptyTablePage from "./pages/table/EmptyTablePage.vue";
import ConstTablePage from "./pages/table/ConstTablePage.vue";
import ActionsTablePage from "./pages/table/ActionsTablePage.vue";
import ListTablePage from "./pages/table/ListTablePage.vue";
import SearchTablePage from "./pages/table/SearchTablePage.vue";
import PagedTablePage from "./pages/table/PagedTablePage.vue";
import FooterTablePage from "./pages/table/FooterTablePage.vue";
import UnknownTotalTablePage from "./pages/table/UnknownTotalTablePage.vue";
import CheckboxTablePage from "./pages/table/CheckboxTablePage.vue";
import CustomTablePage from "./pages/table/CustomTablePage.vue";
import DefaultConfigTablePage from "./pages/table/DefaultConfigTablePage.vue";
import ComboTablePage from "./pages/table/ComboTablePage.vue";
import ExportTablePage from "./pages/table/ExportTablePage.vue";
import CustomExportTablePage from "./pages/table/CustomExportTablePage.vue";
import CollectDataTablePage from "./pages/table/CollectDataTablePage.vue";
import DataLoadedTablePage from "./pages/table/DataLoadedTablePage.vue";
import ColumnWidthTablePage from "./pages/table/ColumnWidthTablePage.vue";
import ColumnRenderTablePage from "./pages/table/ColumnRenderTablePage.vue";
import CsvExportTablePage from "./pages/table/CsvExportTablePage.vue";
import ExternalControlTablePage from "./pages/table/ExternalControlTablePage.vue";
import BigDataTablePage from "./pages/table/BigDataTablePage.vue";
import BigDataNoTotalTablePage from "./pages/table/BigDataNoTotalTablePage.vue";
import LongExportTablePage from "./pages/table/LongExportTablePage.vue";
import CustomSelectionBarTablePage from "./pages/table/CustomSelectionBarTablePage.vue";
import CustomEntryButtonsTablePage from "./pages/table/CustomEntryButtonsTablePage.vue";
import CardViewTablePage from "./pages/table/CardViewTablePage.vue";
import LoadingTablePage from "./pages/table/LoadingTablePage.vue";
import FillHeightTablePage from "./pages/table/FillHeightTablePage.vue";
import AdminLayoutPage from "./pages/table/AdminLayoutPage.vue";
import AdminExternalSearchPage from "./pages/table/AdminExternalSearchPage.vue";
import FilterPanelPage from "./pages/filter/FilterPanelPage.vue";
import AdvancedFilterPanelPage from "./pages/filter/AdvancedFilterPanelPage.vue";
import SwitchableFilterPage from "./pages/filter/SwitchableFilterPage.vue";
import SingleLineFilterPage from "./pages/filter/SingleLineFilterPage.vue";
import MultiTextFilterPage from "./pages/filter/MultiTextFilterPage.vue";
import PresetFilterPage from "./pages/filter/PresetFilterPage.vue";
import TablePageDemo from "./pages/tablePage/TablePageDemo.vue";
import TablePageFillHeightDemo from "./pages/tablePage/TablePageFillHeightDemo.vue";
import TablePageFilterExtraDemo from "./pages/tablePage/TablePageFilterExtraDemo.vue";
import ImportExcelPage from "./pages/importExcel/ImportExcelPage.vue";
import ImportExcelBatchPage from "./pages/importExcel/ImportExcelBatchPage.vue";
import ModalDemoPage from "./pages/modal/ModalDemoPage.vue";
import InfiniteListPage from "./pages/table/InfiniteListPage.vue";

/**
 * Demo 页面注册表：导航按钮与 App 动态渲染共用的唯一数据源。
 * 新增一个 demo 只需：在 pages/ 下建页面组件，并在此数组追加一行。
 */
export interface DemoPageDef {
  /** 页面标识，同时用于导航状态与按钮 key */
  id: string;
  /** 导航按钮文案 */
  label: string;
  /** 页面组件（统一约定 emit "back" 返回导航页） */
  component: Component;
}

export const demoPages = [
  { id: "table-empty", label: "空数据表格（emptyData + #empty 插槽）", component: EmptyTablePage },
  { id: "table-const", label: "固定数据表格（constData）", component: ConstTablePage },
  {
    id: "table-actions",
    label: "带行操作的表格（constData + constActions）",
    component: ActionsTablePage,
  },
  { id: "table-list", label: "异步列表表格（listData）", component: ListTablePage },
  {
    id: "table-search-panel",
    label: "搜索面板 + 表格（样式预览，数据不联动）",
    component: SearchTablePage,
  },
  { id: "table-paged", label: "分页表格（25 行数据自动分页）", component: PagedTablePage },
  { id: "table-footer", label: "底部插槽表格（#footer 插槽 + 分页）", component: FooterTablePage },
  {
    id: "table-unknown-total",
    label: "未知总条数（totalCount=null + 导出进度 99% 封顶）",
    component: UnknownTotalTablePage,
  },
  {
    id: "table-checkbox",
    label: "可勾选表格（showCheckbox + 分页）",
    component: CheckboxTablePage,
  },
  { id: "table-custom", label: "自定义列表格（外部列设置入口）", component: CustomTablePage },
  {
    id: "table-default-config",
    label: "默认列配置（loadDefaultConfigFun 业务预设）",
    component: DefaultConfigTablePage,
  },
  {
    id: "table-combo",
    label: "可勾选 + 自定义列表格（showCheckbox + 外部列设置）",
    component: ComboTablePage,
  },
  { id: "table-export", label: "导出 Excel（外部导出入口）", component: ExportTablePage },
  {
    id: "table-custom-export",
    label: "自定义列 + 导出 Excel（外部列设置 + 外部导出）",
    component: CustomExportTablePage,
  },
  {
    id: "table-collect-data",
    label: "取数能力：打印出库（collectorTitle 自定义 + 分页收集）",
    component: CollectDataTablePage,
  },
  {
    id: "table-data-loaded",
    label: "数据加载事件（@data-loaded）",
    component: DataLoadedTablePage,
  },
  {
    id: "table-column-width",
    label: "列宽拖动（header-dragend + 防抖保存）",
    component: ColumnWidthTablePage,
  },
  {
    id: "table-column-render",
    label: "自定义列渲染（column render 优先）",
    component: ColumnRenderTablePage,
  },
  {
    id: "table-csv-export",
    label: "自定义导出实现（exportorFunc → CSV）",
    component: CsvExportTablePage,
  },
  {
    id: "table-external-control",
    label: "外部 prop 驱动（pageSize 变化 + 切换数据源）",
    component: ExternalControlTablePage,
  },
  {
    id: "table-big-data",
    label: "大数据全功能表格（10000 行，显示总条数）",
    component: BigDataTablePage,
  },
  {
    id: "table-big-data-no-total",
    label: "大数据全功能表格（10000 行，不返回总条数）",
    component: BigDataNoTotalTablePage,
  },
  {
    id: "table-long-export-eta",
    label: "长耗时导出（预计剩余时间倒数）",
    component: LongExportTablePage,
  },
  {
    id: "table-custom-selection-bar",
    label: "自定义选中提示条（外部实现选中条）",
    component: CustomSelectionBarTablePage,
  },
  {
    id: "table-custom-entry-buttons",
    label: "自定义列设置/导出按钮（openConfigDialog / openExportDialog）",
    component: CustomEntryButtonsTablePage,
  },
  {
    id: "table-card-view",
    label: "表格 / 卡片 / 列表视图切换（viewMode + #card / #list 插槽）",
    component: CardViewTablePage,
  },
  {
    id: "table-loading",
    label: "加载中效果（2 秒慢接口 + #loading 插槽）",
    component: LoadingTablePage,
  },
  {
    id: "table-fill-height",
    label: "占满容器高度（内容滚动 + 分页固定）",
    component: FillHeightTablePage,
  },
  {
    id: "table-admin-layout",
    label: "管理系统布局（功能树 + 主面板选项卡）",
    component: AdminLayoutPage,
  },
  {
    id: "table-admin-external-search",
    label: "主面板外置功能搜索（showMenuSearch=false + v-model）",
    component: AdminExternalSearchPage,
  },
  {
    id: "filter-panel",
    label: "查询条件面板（FilterPanel + TextFilterItem）",
    component: FilterPanelPage,
  },
  {
    id: "filter-advanced-panel",
    label: "高级查询面板（任意嵌套 AND/OR 组合）",
    component: AdvancedFilterPanelPage,
  },
  {
    id: "filter-switchable",
    label: "搜索面板 + 全功能表格（简单/高级 + 快速查询）",
    component: SwitchableFilterPage,
  },
  {
    id: "filter-single-line",
    label: "搜索面板单行模式（展开/折叠 + 全功能表格）",
    component: SingleLineFilterPage,
  },
  {
    id: "filter-multi-text",
    label: "多字段模糊查询（名称或代码）",
    component: MultiTextFilterPage,
  },
  {
    id: "filter-preset",
    label: "标签式预设条件筛选（文字 + FilterInfo，资料中心列表）",
    component: PresetFilterPage,
  },
  {
    id: "table-page",
    label: "查询+命令+表格三合一（YsTablePage 自动联动）",
    component: TablePageDemo,
  },
  {
    id: "table-page-fill-height",
    label: "YsTablePage 占满高度（内容滚动 + 分页固定）",
    component: TablePageFillHeightDemo,
  },
  {
    id: "table-page-filter-extra",
    label: "filter-extra 插槽（filter 右侧自定义区域）",
    component: TablePageFilterExtraDemo,
  },
  {
    id: "import-excel",
    label: "Excel 数据导入（选文件 + 校验状态 + 逐行处理）",
    component: ImportExcelPage,
  },
  {
    id: "import-excel-batch",
    label: "Excel 批量导入（batchSize 分批，可切换批次大小）",
    component: ImportExcelBatchPage,
  },
  {
    id: "modal-open",
    label: "代码式弹窗（openModal，无需 template 声明）",
    component: ModalDemoPage,
  },
  {
    id: "infinite-list",
    label: "无限滚动列表（YsInfiniteList，触底自动加载）",
    component: InfiniteListPage,
  },
] as const satisfies readonly DemoPageDef[];

/** 从注册表推导页面 id 联合类型，新增条目后类型自动扩展 */
export type DemoPageId = (typeof demoPages)[number]["id"];

/** id → 页面定义，供 App 按当前导航状态解析组件 */
export const demoPageMap = new Map(
  demoPages.map((page) => [page.id, page] as const),
);
