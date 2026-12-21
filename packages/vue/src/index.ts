// @ys-knife-crud/vue public entry
//
// 框架无关的 Vue 3 组合式函数（composables）集合，供任意 Vue 3 项目复用。
// 与具体 UI 组件库（element-plus / ant-design-vue 等）解耦：
// 组件库适配层（如 @ys-knife-crud/element-plus）只负责视图，
// 业务逻辑（列配置、Excel 导出、行操作、行选择、主面板）全部下沉到本包。

// ---------------- 表格（table） ----------------
export * from "./table/default";
export * from "./table/rowActions";
export * from "./table/selection";
export * from "./table/customConfig";
export * from "./table/exportExcel";
export * from "./table/collectData";

// ---------------- Excel 导入（importExcel） ----------------
export * from "./importExcel/importExcel";

// ---------------- 主面板（mainPanel） ----------------
export * from "./mainPanel/nodes";
export * from "./mainPanel/tabs";

// ---------------- 查询条件（filter） ----------------
export * from "./filter/filterPanel";
export * from "./filter/textFilterItem";
export * from "./filter/multiTextFilterItem";
export * from "./filter/dateFilterItem";
export * from "./filter/dateRangeFilterItem";
export * from "./filter/enumFilterItem";
export * from "./filter/boolFilterItem";
export * from "./filter/presetFilterItem";
export * from "./advancedFilter/advancedFilter";

// ---------------- 代码式弹窗（modal） ----------------
// 框架无关契约：类型定义 + AppContext 管理，不依赖具体 UI 组件库
export type {
    ModalHandle,
    ModalAction,
    ModalOptions,
    DialogOptions,
    ExtractComponentInstance,
} from "./modal";
export { setDefaultModalAppContext, getDefaultModalAppContext } from "./modal";
