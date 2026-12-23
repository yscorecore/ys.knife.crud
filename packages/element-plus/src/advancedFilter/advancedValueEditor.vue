<script setup lang="ts">
import { computed, ref, type PropType } from "vue";
import type { AdvancedFieldType, AdvancedOperator, EnumOption, SelectFilterOption } from "@ys-knife-crud/core";
import dayjs from "dayjs";
import {
  RELATIVE_DATE_PRESETS,
  isRelativeDateOperator,
  normalizeDatePattern,
  dateValueFormatOf,
} from "@ys-knife-crud/core";

/**
 * YsAdvancedValueEditor：高级查询条件行里的「值」控件。
 *
 * 纯受控组件（v-model），按字段类型 + 操作符渲染不同的输入控件：
 *
 * - string 单值：el-input；In/NotIn：el-select multiple + allow-create（手输多值）
 * - number 单值：el-input-number；Between/NotBetween：两个 el-input-number（起 ~ 止）
 * - date 单值：el-date-picker；Between/NotBetween：el-date-picker type="daterange"
 * - boolean：el-select（是=true / 否=false；false 是合法值，用 undefined 表示未选）
 * - enum 单值：el-select（选项来自 options prop，由父组件异步加载）；
 *   In/NotIn：el-select multiple
 *
 * modelValue 在编辑态是 unknown（区间是数组、多值是数组、boolean 是 boolean），
 * 各控件对 v-model 的静态类型要求不同，这里为每类控件提供一个收窄类型的
 * writable computed 代理，set 端统一 emit 原始值给父级。
 */
defineOptions({ name: "YsAdvancedValueEditor" });

const props = defineProps({
  /** 字段类型（决定控件种类） */
  fieldType: { type: String as PropType<AdvancedFieldType>, required: true },
  /** 当前操作符（决定单值/区间/多值/无值形态） */
  op: { type: String as PropType<AdvancedOperator>, required: true },
  /**
   * 受控值；形态由 fieldType + op 决定（单值/区间数组/多值数组/boolean）。
   * type:null 是 Vue 官方的「任意类型 prop」通路：runtime 跳过构造器校验，
   * 类型映射为 any，父级 row.value 可直接 v-model 透传。
   */
  modelValue: { type: null, required: false, default: null },
  /** enum 类型的可选项（父组件按字段数据源异步加载后传入） */
  options: { type: Array as PropType<EnumOption[]>, default: () => [] },
  selectOptions: { type: Array as PropType<SelectFilterOption[]>, default: () => [] },
  /** enum 选项加载中（el-select loading） */
  optionsLoading: { type: Boolean, default: false },
  /** 日期展示格式（日期库 pattern）。可直接传 .NET 复合格式串，内部会归一化 */
  valueFormat: { type: String, default: "YYYY-MM-DD" },
});

const emit = defineEmits<{
  (e: "update:modelValue", value: unknown): void;
}>();

const relativeValue = computed<{ preset?: string; days?: number }>(() =>
  props.modelValue && typeof props.modelValue === "object" ? props.modelValue : {});
function changeRelativePreset(preset: string): void {
  emit("update:modelValue", preset === "recent_days" ? { preset, days: 7 } : { preset });
}
function changeRelativeDays(days: number | undefined): void {
  emit("update:modelValue", { preset: "recent_days", days });
}

/** 是否区间操作符（Between/NotBetween） */
const isRange = computed(() => props.op === "between" || props.op === "not_between");
/** 是否多值操作符（In/NotIn） */
const isMulti = computed(() => props.op === "in" || props.op === "not_in");

/** string 单值（el-input 吃 string；非字符串回落空串） */
const stringValue = computed<string>({
  get: () => (typeof props.modelValue === "string" ? props.modelValue : ""),
  set: (v) => emit("update:modelValue", v),
});

/** number 单值（el-input-number 吃 number | undefined） */
const numberValue = computed<number | undefined>({
  get: () => (typeof props.modelValue === "number" ? props.modelValue : undefined),
  set: (v) => emit("update:modelValue", v ?? null),
});

/** 展示格式（仅用于渲染）：displayFormat 是 .NET 复合格式串，先归一化 */
const displayFormat = computed(() => normalizeDatePattern(props.valueFormat));

/** 值格式（交给后端）：始终 ISO，与展示格式解耦 */
const storeFormat = computed(() => dateValueFormatOf(displayFormat.value));

/** 回填日期：解析失败（如历史坏值）一律降级为空，避免把非法日期交给 el-date-picker */
function isValidDateText(text: string): boolean {
  return !!text && dayjs(text).isValid();
}

/** date 单值（el-date-picker 吃 string | null） */
const dateValue = computed<string | null>({
  get: () => {
    const v = props.modelValue;
    return typeof v === "string" && isValidDateText(v) ? v : null;
  },
  set: (v) => emit("update:modelValue", v),
});

/** boolean 值（el-select；undefined=未选，false 是合法值） */
const boolValue = computed<boolean | undefined>({
  get: () => (typeof props.modelValue === "boolean" ? props.modelValue : undefined),
  set: (v) => emit("update:modelValue", v ?? null),
});

/** enum 单值（选中值为 string | number | boolean） */
const enumValue = computed<string | number | boolean | undefined>({
  get: () => {
    const v = props.modelValue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
    return undefined;
  },
  set: (v) => emit("update:modelValue", v ?? null),
});

/** 多值（string in / enum in；多选数组） */
const multiValue = computed<(string | number | boolean)[]>({
  get: () => (Array.isArray(props.modelValue)
    ? (props.modelValue as (string | number | boolean)[])
    : []),
  set: (v) => emit("update:modelValue", v),
});

/** 日期区间（[string, string] | null）：daterange 直接吃二元数组 */
const dateRangeValue = computed<[string, string] | null>({
  get: () => {
    if (!Array.isArray(props.modelValue) || props.modelValue.length !== 2) return null;
    const first = props.modelValue[0];
    const second = props.modelValue[1];
    if (
      typeof first === "string" &&
      typeof second === "string" &&
      isValidDateText(first) &&
      isValidDateText(second)
    ) {
      return [first, second] as [string, string];
    }
    return null;
  },
  set: (v) => emit("update:modelValue", v),
});

/** 数字区间起始值（[number|null, number|null]） */
const rangeStart = computed<number | undefined>({
  get: () => {
    if (Array.isArray(props.modelValue)) {
      const v = props.modelValue[0];
      return typeof v === "number" ? v : undefined;
    }
    return undefined;
  },
  set: (v) => {
    const end = Array.isArray(props.modelValue)
      ? (typeof props.modelValue[1] === "number" ? props.modelValue[1] : null)
      : null;
    emit("update:modelValue", [v ?? null, end]);
  },
});

/** 数字区间结束值 */
const rangeEnd = computed<number | undefined>({
  get: () => {
    if (Array.isArray(props.modelValue)) {
      const v = props.modelValue[1];
      return typeof v === "number" ? v : undefined;
    }
    return undefined;
  },
  set: (v) => {
    const start = Array.isArray(props.modelValue)
      ? (typeof props.modelValue[0] === "number" ? props.modelValue[0] : null)
      : null;
    emit("update:modelValue", [start, v ?? null]);
  },
});

/** boolean 固定选项：false 必须能正常选中，不能当空值处理 */
const boolOptions: EnumOption[] = [
  { label: "是", value: true },
  { label: "否", value: false },
];

/* ---- 日期区间快捷选项：固定「最近 7/30/90 天」+ 自定义 N 天 ---- */
function recentRange(days: number): [Date, Date] {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - days);
  return [start, end];
}

const dateRangeShortcuts = [
  { text: "最近 7 天", value: () => recentRange(7) },
  { text: "最近 30 天", value: () => recentRange(30) },
  { text: "最近 90 天", value: () => recentRange(90) },
];

const recentDays = ref(7);
function applyRecentDays(): void {
  const n = recentDays.value;
  if (!n || n < 1) return;
  const [start, end] = recentRange(n);
  dateRangeValue.value = [
    dayjs(start).format(storeFormat.value),
    dayjs(end).format(storeFormat.value),
  ];
}
</script>

<template>
  <el-select
    v-if="fieldType === 'select'"
    :model-value="typeof modelValue === 'number' ? modelValue : undefined"
    placeholder="请选择"
    clearable
    @update:model-value="emit('update:modelValue', $event ?? null)"
  >
    <el-option v-for="(opt, index) in selectOptions" :key="index" :label="opt.label" :value="index" />
  </el-select>
  <div v-else-if="fieldType === 'date' && isRelativeDateOperator(op)" class="yk-advanced-value-editor yk-advanced-value-editor--relative">
    <el-select :model-value="relativeValue.preset" aria-label="相对日期" placeholder="选择相对日期"
      style="width: 130px" @update:model-value="changeRelativePreset">
      <el-option v-for="option in RELATIVE_DATE_PRESETS" :key="option.value" :label="option.label" :value="option.value" />
    </el-select>
    <template v-if="relativeValue.preset === 'recent_days'">
      <el-input-number :model-value="relativeValue.days" aria-label="最近天数" :min="1" :step="1"
        :controls="false" style="width: 90px" @update:model-value="changeRelativeDays" />
      <span>天</span>
    </template>
  </div>
  <!-- string：多值用可手输的多选下拉，单值用输入框 -->
  <el-select
    v-else-if="fieldType === 'string' && isMulti"
    v-model="multiValue"
    class="yk-advanced-value-editor"
    multiple
    filterable
    allow-create
    default-first-option
    :reserve-keyword="false"
    placeholder="输入后回车添加"
  />
  <el-input
    v-else-if="fieldType === 'string'"
    v-model="stringValue"
    placeholder="请输入"
    clearable
  />

  <!-- number：区间为两个数字框，单值为一个 -->
  <div v-else-if="fieldType === 'number' && isRange" class="yk-advanced-value-editor yk-advanced-value-editor--range">
    <el-input-number v-model="rangeStart" placeholder="最小值" :controls="false" class="yk-advanced-value-editor__num" />
    <span class="yk-advanced-value-editor__sep">~</span>
    <el-input-number v-model="rangeEnd" placeholder="最大值" :controls="false" class="yk-advanced-value-editor__num" />
  </div>
  <el-input-number
    v-else-if="fieldType === 'number'"
    v-model="numberValue"
    placeholder="请输入数字"
    :controls="false"
    class="yk-advanced-value-editor"
  />

  <!-- date：区间用 daterange（带「最近 N 天」快捷选项），单值用 date -->
  <div
    v-else-if="fieldType === 'date' && isRange"
    class="yk-advanced-value-editor yk-advanced-value-editor--daterange"
  >
    <el-date-picker
      v-model="dateRangeValue"
      type="daterange"
      :format="displayFormat"
      :value-format="storeFormat"
      start-placeholder="开始日期"
      end-placeholder="结束日期"
      :shortcuts="dateRangeShortcuts"
      class="yk-advanced-value-editor__daterange-picker"
    />
    <el-popover trigger="click" placement="bottom" :width="240">
      <template #reference>
        <el-button class="yk-advanced-value-editor__recent-trigger">最近 N 天</el-button>
      </template>
      <div class="yk-advanced-value-editor__recent-pop">
        <span>最近</span>
        <el-input-number
          v-model="recentDays"
          :min="1"
          :controls="false"
          class="yk-advanced-value-editor__recent-input"
        />
        <span>天</span>
        <el-button type="primary" size="small" @click="applyRecentDays">应用</el-button>
      </div>
    </el-popover>
  </div>
  <el-date-picker
    v-else-if="fieldType === 'date'"
    v-model="dateValue"
    type="date"
    :format="displayFormat"
    :value-format="storeFormat"
    placeholder="选择日期"
    clearable
  />

  <!-- boolean：是 / 否 -->
  <el-select
    v-else-if="fieldType === 'boolean'"
    v-model="boolValue"
    placeholder="请选择"
    clearable
  >
    <el-option
      v-for="opt in boolOptions"
      :key="String(opt.value)"
      :label="opt.label"
      :value="opt.value"
    />
  </el-select>

  <!-- enum：多值多选，单值单选；选项由父组件按字段数据源异步加载 -->
  <el-select
    v-else-if="fieldType === 'enum' && isMulti"
    v-model="multiValue"
    multiple
    :loading="optionsLoading"
    placeholder="请选择"
    clearable
  >
    <el-option
      v-for="opt in options"
      :key="String(opt.value)"
      :label="opt.label"
      :value="opt.value"
    />
  </el-select>
  <el-select
    v-else-if="fieldType === 'enum'"
    v-model="enumValue"
    :loading="optionsLoading"
    placeholder="请选择"
    clearable
  >
    <el-option
      v-for="opt in options"
      :key="String(opt.value)"
      :label="opt.label"
      :value="opt.value"
    />
  </el-select>
</template>

<style scoped>
.yk-advanced-value-editor--relative {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.yk-advanced-value-editor {
  width: 100%;
}

.yk-advanced-value-editor--range {
  display: flex;
  align-items: center;
  gap: 6px;
}

/* 日期区间 + 最近 N 天按钮 */
.yk-advanced-value-editor--daterange {
  display: flex;
  align-items: center;
  gap: 6px;
}
.yk-advanced-value-editor__daterange-picker {
  flex: 1 1 auto;
  min-width: 0;
}
.yk-advanced-value-editor__recent-trigger {
  flex: 0 0 auto;
}
.yk-advanced-value-editor__recent-pop {
  display: flex;
  align-items: center;
  gap: 8px;
}
.yk-advanced-value-editor__recent-input {
  width: 80px;
}

.yk-advanced-value-editor__num {
  flex: 1 1 0;
  width: 0;
}

.yk-advanced-value-editor__sep {
  color: var(--el-text-color-secondary, #909399);
  flex: 0 0 auto;
}
</style>
