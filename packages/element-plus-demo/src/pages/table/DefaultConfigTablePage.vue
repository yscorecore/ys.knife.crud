<script setup lang="ts">
import { ref } from "vue";
import { constConfig, constData, type TableApi } from "@ys-knife-crud/core";
import { YsTable } from "@ys-knife-crud/element-plus";
import DemoPageLayout from "../shared/DemoPageLayout.vue";
import { manyRows, metaFun } from "../shared/demoData";
import { useLocalCustomConfig } from "../shared/useLocalCustomConfig";

defineEmits<{
  (e: "back"): void;
}>();

const CONFIG_KEY = "yk-crud-demo-table-default-config";

const dataFun = constData(manyRows);

const tableRef = ref<TableApi | null>(null);

/** 业务预设的默认列设置：姓名前置、ID/邮箱指定宽度、年龄默认隐藏，默认每页 10 条 */
const loadDefaultConfigFun = constConfig({
  pageSize: 10,
  columns: {
    name: { propertyPath: "name", order: 0, width: "140" },
    id: { propertyPath: "id", order: 1, width: "80" },
    email: { propertyPath: "email", order: 2, width: "240" },
    age: { propertyPath: "age", visible: false, order: 3 },
  },
});

// 用户改动后的列设置单独持久化；清空该 key 即可模拟「首次使用」
const { loadCustomConfigFun, saveCustomConfigFun } = useLocalCustomConfig(CONFIG_KEY);

/** 清除用户保存的列设置后重新加载配置：自定义配置为空时回落到默认配置 */
function clearSaved(): void {
  localStorage.removeItem(CONFIG_KEY);
  tableRef.value?.reload();
}
</script>

<template>
  <DemoPageLayout
    title="默认列配置（loadDefaultConfigFun）"
    hint="loadDefaultConfigFun 提供业务预设：姓名排首位、ID 80px、邮箱 240px、年龄默认隐藏、默认每页 10 条。用户没有保存过列设置（或保存的列设置为空）时就使用这份默认配置；用户改过列设置并保存后以用户配置为准；列设置面板里的「重置」也会回到这份默认配置。点「清除本地保存」可模拟首次使用。"
    @back="$emit('back')"
  >
    <template #toolbar>
      <el-button type="primary" plain @click="tableRef?.openConfigDialog()">⚙ 列设置</el-button>
      <el-button @click="clearSaved">清除本地保存（模拟首次使用）</el-button>
    </template>

    <ys-table
      ref="tableRef"
      :meta-fun="metaFun"
      :data-fun="dataFun"
      :load-custom-config-fun="loadCustomConfigFun"
      :load-default-config-fun="loadDefaultConfigFun"
      :save-custom-config-fun="saveCustomConfigFun"
    />
  </DemoPageLayout>
</template>
