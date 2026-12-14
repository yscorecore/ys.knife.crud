<script setup lang="ts">
import { ref } from "vue";
import { Operator } from "@ys-knife-crud/core";
import { YsFilterPanel, YsTextFilterItem, YsDateFilterItem, YsDateRangeFilterItem, YsEnumFilterItem, YsBoolFilterItem, type EnumOption } from "@ys-knife-crud/element-plus";
import DemoPageLayout from "../shared/DemoPageLayout.vue";

defineEmits<{
  (e: "back"): void;
}>();

/** panel ref：经 expose 拿 filter（FilterInfo）与 reset；filter 是 ComputedRef 自动解包 */
const panelRef = ref<{ filter: { toString(): string; isEmpty(): boolean }; reset: () => void } | null>(null);

/** 最近一次查询时捕获的 FilterInfo（toString 展示用）；与 panel.filter 实时联动可分开演示 */
const lastFilterString = ref<string>("");

/** 控件变化是否立即查询：文本输入 500ms 去抖，其余控件立即查询 */
const searchOnChange = ref(false);

/**
 * 日期范围 disabledDate：禁用未来日期与 30 天前的日期，演示「只能选最近 30 天内」范围限制。
 * el-date-picker 的 disabled-date 接收 Date 返回 boolean（true=禁用）。
 */
function disabledDateFn(d: Date): boolean {
  const now = new Date();
  const thirtyAgo = new Date(now.getTime() - 30 * 86400 * 1000);
  // 30 天前的 0 点作下界，今天 23:59:59 作上界；超过该区间禁用
  thirtyAgo.setHours(0, 0, 0, 0);
  now.setHours(23, 59, 59, 999);
  return d < thirtyAgo || d > now;
}

function onSearch(): void {
  // search 事件携带聚合 FilterInfo；多个非空 item 经 panel 端 createAnd 聚合
  // 这里把当前 filter.toString() 落到展示位（实际场景交给后端执行）
  lastFilterString.value = panelRef.value?.filter?.toString() ?? "";
}

function onReset(filter?: { toString(): string; isEmpty(): boolean }): void {
  // 重置事件携带「恢复默认值后」的条件：带默认值的项（如默认日期区间）仍需参与查询
  lastFilterString.value = filter && !filter.isEmpty() ? filter.toString() : "";
}

/**
 * 枚举 FilterItem 数据源:同步返回 {label, value}[] 结构。
 * 实际场景中可替换为同步读取本地字典/常量;函数只在组件 onMounted 调用一次。
 * - value: 选中值(送入 v-model 与 filter,作为 con 包装的值)
 * - label: 显示文本(el-option :label,只能是字符串,声明方负责转字符串)
 * 字段提取由数据源函数自己完成,组件端不再需要 keyProperty/valueProperty。
 */
function loadStatusOptions(): EnumOption[] {
  return [
    { label: "Active", value: 1 },
    { label: "Inactive", value: 2 },
    { label: "Pending", value: 3 },
    { label: "Archived", value: 4 },
  ];
}

/**
 * 枚举 FilterItem 多选模式数据源:同步返回 {label, value}[] 结构。
 * 多选模式下:1 项自动用 Equals,2+ 项自动用 In(声明方 op 被忽略)。
 */
function loadTagOptions(): EnumOption[] {
  return [
    { label: "开发", value: "dev" },
    { label: "设计", value: "design" },
    { label: "产品", value: "pm" },
    { label: "测试", value: "qa" },
  ];
}
</script>

<template>
  <DemoPageLayout
    title="查询条件面板（FilterPanel + TextFilterItem）"
    hint="演示 YsFilterPanel 聚合多个 FilterItem 输出 FilterInfo：本期实现文本（YsTextFilterItem，op 可声明）、日期（YsDateFilterItem，op 可声明）、日期范围（YsDateRangeFilterItem，op 内部固定 Between，支持 disabledDate 范围限制）、枚举（YsEnumFilterItem，支持 single/multiple 模式，多选时 2+ 项自动用 In，1 项用 Equals，optionsSource 直接传返回 Promise<{key,value}[]> 的函数）、布尔（YsBoolFilterItem，trueLabel/falseLabel 自定义两个文案，内部转成 EnumOption）五种类型。多个非空 item 的 filter 经 panel 端 createAnd 聚合，全空时返回 emptyFilter()。"
    @back="$emit('back')"
  >
    <div class="filter-panel-page__switch">
      <el-checkbox v-model="searchOnChange">控件变化立即查询（searchOnChange）</el-checkbox>
    </div>
    <ys-filter-panel ref="panelRef" :search-on-change="searchOnChange" @search="onSearch" @reset="onReset">
      <ys-text-filter-item
        label="姓名（contains）"
        property-path="name"
        :op="Operator.Contains"
        placeholder="输入姓名片段（如 Alice）"
      />
      <ys-text-filter-item
        label="邮箱（endswith）"
        property-path="email"
        :op="Operator.EndsWith"
        placeholder="输入邮箱后缀（如 @example.com）"
      />
      <ys-text-filter-item
        label="城市（equals）"
        property-path="city"
        :op="Operator.Equals"
        placeholder="输入完整城市名（如 Beijing）"
      />
      <ys-date-filter-item
        label="生日（equals）"
        property-path="birthDate"
        :op="Operator.Equals"
        placeholder="选择生日"
      />
      <ys-date-range-filter-item
        label="创建时间（between）"
        property-path="createdAt"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        :disabled-date="disabledDateFn"
      />
      <ys-enum-filter-item
        label="状态（equals）"
        property-path="status"
        :op="Operator.Equals"
        :options-source="loadStatusOptions()"
        placeholder="选择状态"
      />
      <ys-enum-filter-item
        label="标签（in，多选）"
        property-path="tags"
        :op="Operator.In"
        :options-source="loadTagOptions()"
        placeholder="选择标签（可多选）"
        multiple
      />
      <ys-bool-filter-item
        label="是否启用"
        property-path="enabled"
        true-label="启用"
        false-label="禁用"
      />
    </ys-filter-panel>

    <div class="filter-panel-page__info">
      <p>
        当前 FilterInfo.toString()：
        <code>{{ panelRef?.filter?.toString() || "(empty)" }}</code>
      </p>
      <p v-if="lastFilterString">
        上次查询时提交的 FilterInfo：<code>{{ lastFilterString }}</code>
      </p>
    </div>
  </DemoPageLayout>
</template>

<style scoped>
.filter-panel-page__switch {
  margin-bottom: 8px;
}

.filter-panel-page__info {
  margin-top: 16px;
  padding: 12px 16px;
  background: var(--el-fill-color-light, #f5f7fa);
  border-radius: 4px;
  font-size: 0.92em;
}

.filter-panel-page__info p {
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
