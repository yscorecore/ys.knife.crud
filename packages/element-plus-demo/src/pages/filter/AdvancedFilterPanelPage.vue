<script setup lang="ts">
import { ref, watch } from "vue";
import {
  con, filter, FilterInfo as Filter, Operator,
  type Column,
  type EnumOption,
  type FilterInfo,
} from "@ys-knife-crud/core";
import { YsAdvancedFilterPanel, type SavedQuery } from "@ys-knife-crud/element-plus";
import DemoPageLayout from "../shared/DemoPageLayout.vue";

defineEmits<{
  (e: "back"): void;
}>();

/** panel ref：经 expose 拿聚合后的 filter（FilterInfo）与 reset */
const panelRef = ref<{ filter: FilterInfo; reset: () => void; restoreSavedQuery: (query: SavedQuery) => void } | null>(null);

const savedQueriesKey = "ys-knife-crud:element-plus:relative-date-demo";
function loadSavedQueries(): SavedQuery[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(savedQueriesKey) ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
const savedQueries = ref<SavedQuery[]>(loadSavedQueries());
watch(savedQueries, (queries) => {
  window.localStorage.setItem(savedQueriesKey, JSON.stringify(queries));
});

const lastFilterString = ref<string>("");

/**
 * 可查询字段：覆盖 5 种字段类型，验证操作符下拉与值控件按类型切换：
 * - string：包含/等于/开头/结尾/多值（in）
 * - number：比较 + 区间（between，两个数字框）
 * - date：比较 + 日期区间（daterange）
 * - boolean：等于 true/false
 * - enum（status）：等于/属于，选项来自列上声明的 enumOptionsSource 异步数据源
 * secret 设为 showForDisplay:false → 不会出现在字段下拉中（高级查询按 showForDisplay 过滤字段）
 * email 设为 ignoreFilter:true → 列仍正常展示在表格中，但不允许作为查询条件
 * （showForDisplay 管「是否展示」、ignoreFilter 管「是否可查」，两者相互独立）
 */
const columns: Column[] = [
  {
    propertyPath: "quickFilter",
    displayName: "自定义快捷条件",
    enumOptionsSource: [{ label: "普通枚举（应被忽略）", value: 1 }],
    selectOptionsSource: [
      { label: "在职员工", filter: filter("status", Operator.Equals, con(1)) },
      { label: "在职且已启用", filter: Filter.createAnd(
        filter("status", Operator.Equals, con(1)),
        filter("enabled", Operator.Equals, con(true as unknown as string)),
      ) },
      { label: "离职或归档", filter: Filter.createOr(
        filter("status", Operator.Equals, con(2)),
        filter("status", Operator.Equals, con(4)),
      ) },
    ],
  },
  { propertyPath: "name", displayName: "姓名", dataTypeName: "string", showForDisplay: true },
  {
    propertyPath: "email",
    displayName: "邮箱",
    dataTypeName: "string",
    showForDisplay: true,
    ignoreFilter: true,
  },
  { propertyPath: "age", displayName: "年龄", dataTypeName: "number", showForDisplay: true },
  {
    propertyPath: "createdAt",
    displayName: "创建时间",
    dataTypeName: "date",
    showForDisplay: true,
    displayFormat: "{0:yyyy-MM-dd}",
  },
  {
    propertyPath: "enabled",
    displayName: "是否启用",
    dataTypeName: "boolean",
    showForDisplay: true,
  },
  {
    propertyPath: "status",
    displayName: "状态",
    // enumOptionsSource 命中后按 enum 渲染（优先级高于 dataTypeName）
    dataTypeName: "string",
    showForDisplay: true,
    enumOptionsSource: loadStatusOptions(),
  },
  {
    propertyPath: "secret",
    displayName: "隐藏列",
    dataTypeName: "string",
    showForDisplay: false,
  },
];

function loadStatusOptions(): EnumOption[] {
  return [
    { label: "在职", value: 1 },
    { label: "离职", value: 2 },
    { label: "待入职", value: 3 },
    { label: "归档", value: 4 },
  ];
}

function onSearch(filter: FilterInfo): void {
  lastFilterString.value = filter.isEmpty() ? "(empty)" : filter.toString();
}

function onReset(): void {
  lastFilterString.value = "";
}
</script>

<template>
  <DemoPageLayout
    title="高级查询面板（YsAdvancedFilterPanel）"
    hint="只传 Column[]，终端用户自行增删条件行并任意嵌套 AND/OR 组合（如 `(a) and ((b) or (c))`，外层 AND 内层 OR）：字段（按列元数据）+ 操作符（按字段类型过滤）+ 值（string 输入框/多值标签，number 数字框/区间，date 日期/日期区间，boolean 是/否，enum 异步下拉）；每个分组顶部有「+ 条件」「+ 嵌套组」入口，level > 0 的组可删；未填值的叶子与空组聚合时自动跳过；单子项透传避免多余括号。字段下拉已按列元数据过滤：secret（showForDisplay:false）与 email（ignoreFilter:true）都不会出现，后者只是禁止查询，不影响列在表格中展示。"
    @back="$emit('back')"
  >
    <p>演示自定义下拉：选择「自定义快捷条件」，再选择一项并点击查询。该列同时配置两种数据源，优先使用 selectOptionsSource。</p>
    <p>选择「创建时间 → 在指定范围内／不在指定范围内」。保存后刷新页面仍可回显范围类型和天数，具体日期在点击查询时计算。</p>
    <ys-advanced-filter-panel
      ref="panelRef"
      v-model:saved-queries="savedQueries"
      :columns="columns"
      @search="onSearch"
      @reset="onReset"
    />

    <div v-if="savedQueries.length" style="margin-top: 12px">
      已保存（点击回显，再点击查询）：
      <el-button v-for="query in savedQueries" :key="query.id" @click="panelRef?.restoreSavedQuery(query); lastFilterString = ''">{{ query.name }}</el-button>
    </div>

    <div style="margin-top: 16px; line-height: 1.8">
      <p v-if="!lastFilterString">尚未查询，选择范围后点击「查询」。</p>
      <p v-if="lastFilterString">
        上次查询时提交的 FilterInfo：<code>{{ lastFilterString }}</code>
      </p>
    </div>
  </DemoPageLayout>
</template>
