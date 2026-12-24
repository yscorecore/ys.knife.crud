import type { App, Plugin } from "vue";
import YsTable from "./table/table.vue";
import YsTableActionMenuButton from "./commandBar/tableActionMenuButton.vue";
import YsCommandBar from "./commandBar/commandBar.vue";
import YsViewModeSwitch from "./commandBar/viewModeSwitch.vue";
import YsRowSelectionSwitch from "./commandBar/rowSelectionSwitch.vue";
import YsMainPanel from "./mainPanel/mainPanel.vue";
import YsFilterPanel from "./filter/filterPanel.vue";
import YsRootFilterPanel from "./filter/rootFilterPanel.vue";
import YsTextFilterItem from "./filter/textFilterItem.vue";
import YsMultiTextFilterItem from "./filter/multiTextFilterItem.vue";
import YsDateFilterItem from "./filter/dateFilterItem.vue";
import YsDateRangeFilterItem from "./filter/dateRangeFilterItem.vue";
import YsSelectFilterItem from "./filter/selectFilterItem.vue";
import YsEnumFilterItem from "./filter/enumFilterItem.vue";
import YsBoolFilterItem from "./filter/boolFilterItem.vue";
import YsPresetFilterItem from "./filter/presetFilterItem.vue";
import YsFilterItemLayout from "./filter/filterItemLayout.vue";
import YsAdvancedFilterPanel from "./advancedFilter/advancedFilterPanel.vue";
import YsAdvancedValueEditor from "./advancedFilter/advancedValueEditor.vue";
import YsAdvancedConditionGroup from "./advancedFilter/advancedConditionGroup.vue";
import YsTablePage from "./tablepage/tablePage.vue";
import YsSortConfigDialog from "./tablepage/sortConfigDialog.vue";
import YsImportExcel from "./importExcel/importExcel.vue";
import YsInfiniteList from "./table/infiniteList.vue";
import { openModal, setDefaultModalAppContext } from "./modal/openModal";
import { openDialog } from "./modal/openDialog";
import { openConfirmDialog, openConfirmDeleteDialog } from "./modal/openConfirmDialog";
import { openInputTextDialog, openInputNumberDialog } from "./modal/openInputDialog";
import { openChooseSingleDialog } from "./modal/openChooseSingleDialog";

export {
  YsTable,
  YsTableActionMenuButton,
  YsCommandBar,
  YsViewModeSwitch,
  YsRowSelectionSwitch,
  YsMainPanel,
  YsFilterPanel,
  YsRootFilterPanel,
  YsTablePage,
  YsSortConfigDialog,
  YsImportExcel,
  YsInfiniteList,
  YsTextFilterItem,
  YsMultiTextFilterItem,
  YsDateFilterItem,
  YsDateRangeFilterItem,
  YsSelectFilterItem,
  YsEnumFilterItem,
  YsBoolFilterItem,
  YsPresetFilterItem,
  YsFilterItemLayout,
  YsAdvancedFilterPanel,
  YsAdvancedValueEditor,
  YsAdvancedConditionGroup,
  // 代码式弹窗服务：openModal({ component, props }) 直接挂载任意 SFC 到弹窗
  openModal,
  openDialog,
  openConfirmDialog,
  openConfirmDeleteDialog,
  openInputTextDialog,
  openInputNumberDialog,
  openChooseSingleDialog,
};

export type { ModalOptions, ModalHandle, ModalAction, DialogOptions } from "@ys-knife-crud/vue";
export type { ConfirmDialogOptions, ConfirmDeleteDialogOptions } from "./modal/openConfirmDialog";
export type { InputTextDialogOptions, InputNumberDialogOptions } from "./modal/openInputDialog";
export type { ChooseSingleDialogOptions } from "./modal/openChooseSingleDialog";

// 枚举 FilterItem 的选项数组:EnumOption[],同步传入。
// 类型与工厂函数(EnumOption/EnumOptionsSource/fromOptions/.../createEnumLabelMap/enumLabel)
// 实际定义在 @ys-knife-crud/core(element-plus 这里只是 re-export 一份,便于使用方一处 import)。
export type {
  EnumOption,
  EnumOptionsSource,
} from "@ys-knife-crud/core";
export {
  fromOptions,
  fromObjectItems,
  fromArray,
  fromBool,
  createEnumLabelMap,
  enumLabel,
} from "@ys-knife-crud/core";

// <script setup> 里的 interface 不是模块导出成员，用实例类型提取 props
export type YsTableProps = InstanceType<typeof YsTable>["$props"];
export type YsTableActionMenuButtonProps = InstanceType<typeof YsTableActionMenuButton>["$props"];
export type YsCommandBarProps = InstanceType<typeof YsCommandBar>["$props"];
export type YsViewModeSwitchProps = InstanceType<typeof YsViewModeSwitch>["$props"];
export type YsRowSelectionSwitchProps = InstanceType<typeof YsRowSelectionSwitch>["$props"];
export type YsMainPanelProps = InstanceType<typeof YsMainPanel>["$props"];
export type YsFilterPanelProps = InstanceType<typeof YsFilterPanel>["$props"];
export type YsRootFilterPanelProps = InstanceType<typeof YsRootFilterPanel>["$props"];
export type YsTextFilterItemProps = InstanceType<typeof YsTextFilterItem>["$props"];
export type YsMultiTextFilterItemProps = InstanceType<typeof YsMultiTextFilterItem>["$props"];
export type YsDateFilterItemProps = InstanceType<typeof YsDateFilterItem>["$props"];
export type YsDateRangeFilterItemProps = InstanceType<typeof YsDateRangeFilterItem>["$props"];
export type YsSelectFilterItemProps = InstanceType<typeof YsSelectFilterItem>["$props"];
export type { SelectFilterOption } from "@ys-knife-crud/core";
export type YsEnumFilterItemProps = InstanceType<typeof YsEnumFilterItem>["$props"];
export type YsBoolFilterItemProps = InstanceType<typeof YsBoolFilterItem>["$props"];
export type YsPresetFilterItemProps = InstanceType<typeof YsPresetFilterItem>["$props"];
export type YsFilterItemLayoutProps = InstanceType<typeof YsFilterItemLayout>["$props"];
export type YsAdvancedFilterPanelProps = InstanceType<typeof YsAdvancedFilterPanel>["$props"];
export type YsAdvancedValueEditorProps = InstanceType<typeof YsAdvancedValueEditor>["$props"];
export type YsAdvancedConditionGroupProps = InstanceType<typeof YsAdvancedConditionGroup>["$props"];
export type YsTablePageProps = InstanceType<typeof YsTablePage>["$props"];
export type YsSortConfigDialogProps = InstanceType<typeof YsSortConfigDialog>["$props"];
export type YsImportExcelProps = InstanceType<typeof YsImportExcel>["$props"];
export type YsInfiniteListProps = InstanceType<typeof YsInfiniteList>["$props"];

// 高级查询面板的已存查询预设类型（v-model:quick-queries / v-model:saved-queries 用）
export type { SavedQuery } from "./advancedFilter/advancedFilterContext";

/**
 * Vue 插件：app.use(YsCrudElementPlus) 全局注册后，模板里可直接写
 * <ys-table> / <ys-main-panel> / <ys-filter-panel> / <ys-text-filter-item> /
 * <ys-multi-text-filter-item> / <ys-date-filter-item> / <ys-date-range-filter-item>。
 * 不想全局注册时，也可以按需 import 局部使用，
 * 模板中写作 <ys-table>（kebab）或 <YsTable>（Pascal）均可。
 */
const YsCrudElementPlus: Plugin = {
  install(app: App) {
    // 让 openModal 动态挂载的弹窗继承应用上下文（provide/inject、全局组件/指令、i18n 等）
    setDefaultModalAppContext(app._context);
    app.component("YsTable", YsTable);
    app.component("YsTableActionMenuButton", YsTableActionMenuButton);
    app.component("YsCommandBar", YsCommandBar);
    app.component("YsViewModeSwitch", YsViewModeSwitch);
    app.component("YsRowSelectionSwitch", YsRowSelectionSwitch);
    app.component("YsMainPanel", YsMainPanel);
    app.component("YsFilterPanel", YsFilterPanel);
    app.component("YsRootFilterPanel", YsRootFilterPanel);
    app.component("YsTextFilterItem", YsTextFilterItem);
    app.component("YsMultiTextFilterItem", YsMultiTextFilterItem);
    app.component("YsDateFilterItem", YsDateFilterItem);
    app.component("YsDateRangeFilterItem", YsDateRangeFilterItem);
    app.component("YsSelectFilterItem", YsSelectFilterItem);
    app.component("YsEnumFilterItem", YsEnumFilterItem);
    app.component("YsBoolFilterItem", YsBoolFilterItem);
    app.component("YsPresetFilterItem", YsPresetFilterItem);
    app.component("YsFilterItemLayout", YsFilterItemLayout);
    app.component("YsAdvancedFilterPanel", YsAdvancedFilterPanel);
    app.component("YsAdvancedValueEditor", YsAdvancedValueEditor);
    app.component("YsAdvancedConditionGroup", YsAdvancedConditionGroup);
    app.component("YsTablePage", YsTablePage);
    app.component("YsSortConfigDialog", YsSortConfigDialog);
    app.component("YsImportExcel", YsImportExcel);
    app.component("YsInfiniteList", YsInfiniteList);
  },
};

export default YsCrudElementPlus;
