import { useRef } from "react";
import { Button } from "antd";
import {
  constConfig,
  constData,
  loadLocalStorageConfig,
  saveLocalStorageConfig,
  type TableApi,
} from "@ys-knife-crud/core";
import { YsTable } from "@ys-knife-crud/antd";
import DemoPageLayout from "../../shared/DemoPageLayout";
import { manyRows, metaFun } from "../../shared/demoData";

export interface DefaultConfigPageProps {
  onBack: () => void;
}

const CONFIG_KEY = "yk-crud-demo-antd-default-config";

const dataFun = constData(manyRows);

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
const loadCustomConfigFun = loadLocalStorageConfig(CONFIG_KEY);
const saveCustomConfigFun = saveLocalStorageConfig(CONFIG_KEY);

export default function DefaultConfigPage({ onBack }: DefaultConfigPageProps) {
  const tableRef = useRef<TableApi | null>(null);

  /** 清除用户保存的列设置后重新加载配置：自定义配置为空时回落到默认配置 */
  function clearSaved(): void {
    localStorage.removeItem(CONFIG_KEY);
    tableRef.current?.reload();
  }

  const toolbar = (
    <>
      <Button type="primary" onClick={() => tableRef.current?.openConfigDialog()}>
        ⚙ 列设置
      </Button>
      <Button onClick={clearSaved}>清除本地保存（模拟首次使用）</Button>
    </>
  );

  return (
    <DemoPageLayout
      title="默认列配置（loadDefaultConfigFun）"
      hint="loadDefaultConfigFun 提供业务预设：姓名排首位、ID 80px、邮箱 240px、年龄默认隐藏、默认每页 10 条。用户没有保存过列设置（或保存的列设置为空）时就使用这份默认配置；用户改过列设置并保存后以用户配置为准；列设置面板里的「重置」也会回到这份默认配置。点「清除本地保存」可模拟首次使用。"
      onBack={onBack}
      toolbar={toolbar}
    >
      <YsTable
        ref={tableRef}
        metaFun={metaFun}
        dataFun={dataFun}
        loadCustomConfigFun={loadCustomConfigFun}
        loadDefaultConfigFun={loadDefaultConfigFun}
        saveCustomConfigFun={saveCustomConfigFun}
      />
    </DemoPageLayout>
  );
}
