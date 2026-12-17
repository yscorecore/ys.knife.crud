<script setup lang="ts">
import { computed, ref } from "vue";
import type { SortItemConfig } from "@ys-knife-crud/core";

/**
 * 排序设置对话框（element-plus 版）：让用户配置多字段排序规则。
 *
 * 自管模式：草稿状态收敛在组件内部，父组件（YsTablePage）只经 open()
 * 传入当前规则与候选列，保存时通过 save 事件回传完整规则列表。
 *
 * 规则数组顺序即优先级；候选列由父组件按 meta 计算（所有可显示列）。
 * 未配置任何规则时，查询回落到页面固定的 orderBy。
 */
defineOptions({ name: "YsSortConfigDialog" });

/** 候选列（父组件按 meta 计算） */
interface SortCandidate {
  propertyPath: string;
  displayName: string;
}

const emit = defineEmits<{
  /** 保存：携带过滤掉空字段后的完整规则列表 */
  (e: "save", items: SortItemConfig[]): void;
}>();

/** 对话框显隐（外部经 open() 打开） */
const visible = ref(false);
/** 草稿规则（保存前与生效配置解耦） */
const draft = ref<SortItemConfig[]>([]);
/** 候选列 */
const candidates = ref<SortCandidate[]>([]);

/** 打开对话框：深拷贝当前规则，避免直接改到生效配置 */
function open(items: SortItemConfig[], list: SortCandidate[]): void {
  draft.value = items.map((item) => ({ ...item }));
  candidates.value = [...list];
  visible.value = true;
}

/** 某列是否已被其他行占用（同一列不允许重复排序） */
function isUsed(propertyPath: string, index: number): boolean {
  return draft.value.some((item, i) => i !== index && item.propertyPath === propertyPath);
}

/** 还有未使用的候选列时可继续添加 */
const canAdd = computed(() =>
  candidates.value.some(
    (c) => !draft.value.some((item) => item.propertyPath === c.propertyPath),
  ),
);

/** 添加一条规则：默认取第一个未被占用的候选列 */
function addItem(): void {
  const next = candidates.value.find(
    (c) => !draft.value.some((item) => item.propertyPath === c.propertyPath),
  );
  draft.value = [...draft.value, { propertyPath: next?.propertyPath ?? "", descending: false }];
}

function removeItem(index: number): void {
  draft.value = draft.value.filter((_, i) => i !== index);
}

/** 调整优先级：上移/下移（数组顺序即 ORDER BY 优先级） */
function moveItem(index: number, delta: number): void {
  const target = index + delta;
  if (target < 0 || target >= draft.value.length) return;
  const arr = [...draft.value];
  const [item] = arr.splice(index, 1);
  arr.splice(target, 0, item!);
  draft.value = arr;
}

/** 清空草稿（保存后即回落页面固定 orderBy） */
function clearDraft(): void {
  draft.value = [];
}

function onSave(): void {
  emit(
    "save",
    draft.value
      .filter((item) => !!item.propertyPath)
      .map((item) => ({ propertyPath: item.propertyPath, descending: !!item.descending })),
  );
  visible.value = false;
}

defineExpose({ open });
</script>

<template>
  <el-dialog v-model="visible" title="排序设置" width="560px">
    <p class="sort-config__hint">
      按以下顺序依次排序（排在前面的优先）；未添加规则时使用页面默认排序。
    </p>

    <div v-for="(item, index) in draft" :key="index" class="sort-config__row">
      <span class="sort-config__priority">{{ index + 1 }}</span>
      <el-select v-model="item.propertyPath" placeholder="选择字段" class="sort-config__field">
        <el-option
          v-for="c in candidates"
          :key="c.propertyPath"
          :label="c.displayName"
          :value="c.propertyPath"
          :disabled="isUsed(c.propertyPath, index)"
        />
      </el-select>
      <el-select v-model="item.descending" class="sort-config__direction">
        <el-option label="升序" :value="false" />
        <el-option label="降序" :value="true" />
      </el-select>
      <el-button link type="primary" :disabled="index === 0" @click="moveItem(index, -1)">
        上移
      </el-button>
      <el-button
        link
        type="primary"
        :disabled="index === draft.length - 1"
        @click="moveItem(index, 1)"
      >
        下移
      </el-button>
      <el-button link type="danger" @click="removeItem(index)">删除</el-button>
    </div>

    <div v-if="draft.length === 0" class="sort-config__empty">暂无排序规则</div>

    <el-button size="small" :disabled="!canAdd" class="sort-config__add" @click="addItem">
      + 添加排序规则
    </el-button>

    <template #footer>
      <el-button :disabled="draft.length === 0" @click="clearDraft">清空</el-button>
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" @click="onSave">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.sort-config__hint {
  margin: 0 0 12px;
  color: var(--el-text-color-secondary, #909399);
  font-size: 12px;
}
.sort-config__row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--el-border-color-lighter, #f0f0f0);
}
.sort-config__priority {
  flex: 0 0 auto;
  width: 18px;
  color: var(--el-text-color-secondary, #909399);
  font-size: 12px;
  text-align: center;
}
.sort-config__field {
  flex: 1;
  min-width: 0;
}
.sort-config__direction {
  width: 96px;
}
.sort-config__empty {
  padding: 16px 0;
  color: var(--el-text-color-secondary, #909399);
  font-size: 12px;
  text-align: center;
}
.sort-config__add {
  margin-top: 12px;
}
</style>
