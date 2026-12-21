<script setup lang="ts">
import { computed, ref } from "vue";
import { Operator, con, filter } from "@ys-knife-crud/core";
import type { PresetFilterOption } from "@ys-knife-crud/vue";
import { YsPresetFilterItem } from "@ys-knife-crud/element-plus";
import { ElMessage } from "element-plus";
import DemoPageLayout from "../shared/DemoPageLayout.vue";

defineEmits<{
  (e: "back"): void;
}>();

type FileCategory = "doc" | "image" | "archive" | "other";

interface FileRow {
  id: number;
  name: string;
  category: FileCategory;
  size: string;
  updatedAt: string;
}

const CATEGORY_LABELS: Record<FileCategory, string> = {
  doc: "文档",
  image: "图片",
  archive: "压缩包",
  other: "其他",
};

/** 标签选项：每个标签自带一段 FilterInfo（这里都是 category 的等值条件） */
const TYPE_ITEMS: { label: string; category: FileCategory }[] = [
  { label: "文档", category: "doc" },
  { label: "图片", category: "image" },
  { label: "压缩包", category: "archive" },
  { label: "其他", category: "other" },
];

const TYPE_OPTIONS: PresetFilterOption[] = TYPE_ITEMS.map((item) => ({
  label: item.label,
  filter: filter("category", Operator.Equals, con(item.category)),
}));

const FILES: FileRow[] = [
  { id: 1, name: "年度总结.docx", category: "doc", size: "128 KB", updatedAt: "2026-12-18 10:12" },
  { id: 2, name: "产品需求说明书.pdf", category: "doc", size: "2.4 MB", updatedAt: "2026-12-17 16:40" },
  { id: 3, name: "会议纪要.xlsx", category: "doc", size: "46 KB", updatedAt: "2026-12-16 09:05" },
  { id: 4, name: "首页设计稿.png", category: "image", size: "1.8 MB", updatedAt: "2026-12-18 08:33" },
  { id: 5, name: "团队合影.jpg", category: "image", size: "3.2 MB", updatedAt: "2026-12-15 14:22" },
  { id: 6, name: "图标素材.svg", category: "image", size: "12 KB", updatedAt: "2026-12-14 11:47" },
  { id: 7, name: "发布包-0.0.45.zip", category: "archive", size: "18.6 MB", updatedAt: "2026-12-18 12:00" },
  { id: 8, name: "日志归档.tar.gz", category: "archive", size: "54.1 MB", updatedAt: "2026-12-13 22:10" },
  { id: 9, name: "数据库备份.7z", category: "archive", size: "132 MB", updatedAt: "2026-12-12 03:00" },
  { id: 10, name: "部署脚本.sh", category: "other", size: "4 KB", updatedAt: "2026-12-11 19:26" },
  { id: 11, name: "接口文档.json", category: "other", size: "28 KB", updatedAt: "2026-12-10 10:02" },
  { id: 12, name: "图标字体.woff2", category: "other", size: "96 KB", updatedAt: "2026-12-09 15:38" },
];

/** 选中标签下标：null = 全部 */
const typeIndex = ref<number | null>(null);
const keyword = ref("");

const rows = computed(() => {
  const category = typeIndex.value == null ? null : TYPE_ITEMS[typeIndex.value]?.category;
  const kw = keyword.value.trim().toLowerCase();
  return FILES.filter(
    (file) =>
      (category == null || file.category === category) &&
      (kw === "" || file.name.toLowerCase().includes(kw)),
  );
});

const filterText = computed(() =>
  typeIndex.value == null
    ? "全部（不产生 FilterInfo）"
    : TYPE_OPTIONS[typeIndex.value]?.filter.toString() ?? "",
);

function onTypeChange(index: number | null): void {
  typeIndex.value = index;
}

function demoAction(text: string): void {
  ElMessage.info(`演示入口：${text}`);
}
</script>

<template>
  <DemoPageLayout
    title="资料中心（标签式预设条件筛选）"
    hint="YsPresetFilterItem 用 el-segmented 渲染成标签组：首项为 defaultText（默认「全部」），选中它时不产生任何查询条件；其余每个标签自带一段完整 FilterInfo（这里等价于 category == &quot;xxx&quot;，也可以是任意多字段组合）。本页通过 @change 做即时本地筛选，因此不需要「查询」按钮。"
    @back="$emit('back')"
  >
    <section class="preset-card">
      <div class="preset-card__head">
        <strong class="preset-card__title">根目录</strong>
        <el-input
          v-model="keyword"
          class="preset-card__search"
          size="small"
          clearable
          placeholder="请输入文件名关键字"
        />
      </div>

      <div class="preset-card__filter">
        <ys-preset-filter-item label="文件类型" :options="TYPE_OPTIONS" @change="onTypeChange" />
      </div>

      <div class="preset-card__toolbar">
        <el-button type="primary" size="small" @click="demoAction('上传文件')">上传文件</el-button>
        <el-button size="small" @click="demoAction('新建文件夹')">新建文件夹</el-button>
        <el-button size="small" @click="demoAction('表格视图')">表格</el-button>
        <el-button size="small" @click="demoAction('卡片视图')">卡片</el-button>
      </div>
    </section>

    <div class="preset-summary">
      当前条件：<code>{{ filterText }}</code>，共 {{ rows.length }} 个文件
    </div>

    <el-table :data="rows" size="small" border empty-text="没有符合条件的文件">
      <el-table-column prop="name" label="文件名" min-width="200" />
      <el-table-column label="类型" width="100">
        <template #default="{ row }">{{ CATEGORY_LABELS[(row as FileRow).category] }}</template>
      </el-table-column>
      <el-table-column prop="size" label="大小" width="110" />
      <el-table-column prop="updatedAt" label="更新时间" width="170" />
    </el-table>
  </DemoPageLayout>
</template>

<style scoped>
.preset-card {
  padding: 16px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 6px;
}
.preset-card__head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.preset-card__title {
  font-size: 14px;
}
.preset-card__search {
  margin-left: auto;
  width: 240px;
}
.preset-card__filter {
  margin-top: 12px;
}
.preset-card__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
}
.preset-summary {
  margin: 12px 0 8px;
  color: #999;
  font-size: 13px;
}
</style>
