import { useMemo, useState } from "react";
import { Button, Input, Table, message } from "antd";
import { Operator, con, filter } from "@ys-knife-crud/core";
import {
  YsPresetFilterItem,
  type PresetFilterOption,
} from "@ys-knife-crud/antd";
import DemoPageLayout from "../../shared/DemoPageLayout";

export interface PresetFilterPageProps {
  onBack: () => void;
}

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

const COLUMNS = [
  { title: "文件名", dataIndex: "name", key: "name" },
  {
    title: "类型",
    dataIndex: "category",
    key: "category",
    width: 100,
    render: (category: FileCategory) => CATEGORY_LABELS[category],
  },
  { title: "大小", dataIndex: "size", key: "size", width: 110 },
  { title: "更新时间", dataIndex: "updatedAt", key: "updatedAt", width: 170 },
];

/**
 * 资料中心示例：预设条件标签筛选（YsPresetFilterItem）。
 *
 * 标签用 Segmented 渲染，首项「全部」来自 defaultText；选中某个标签后，
 * 组件产出的 FilterInfo 等价于 `category == "xxx"`，选中「全部」时不产生条件。
 * 本页用 onChange 做本地即时筛选，因此不需要「查询」按钮。
 */
export default function PresetFilterPage({ onBack }: PresetFilterPageProps) {
  /** 选中标签下标：null = 全部 */
  const [typeIndex, setTypeIndex] = useState<number | null>(null);
  const [keyword, setKeyword] = useState("");

  const rows = useMemo(() => {
    const category = typeIndex == null ? null : TYPE_ITEMS[typeIndex]?.category;
    const kw = keyword.trim().toLowerCase();
    return FILES.filter(
      (file) =>
        (category == null || file.category === category) &&
        (kw === "" || file.name.toLowerCase().includes(kw)),
    );
  }, [typeIndex, keyword]);

  const filterText =
    typeIndex == null ? "全部（不产生 FilterInfo）" : TYPE_OPTIONS[typeIndex]?.filter.toString() ?? "";

  return (
    <DemoPageLayout
      title="资料中心（标签式预设条件筛选）"
      hint={
        <>
          <code>YsPresetFilterItem</code> 用 antd <code>Segmented</code> 渲染成标签组：
          首项为 <code>defaultText</code>（默认「全部」），选中它时不产生任何查询条件；
          其余每个标签自带一段完整 <code>FilterInfo</code>（这里等价于{" "}
          <code>category == "xxx"</code>，也可以是任意多字段组合）。
          本页通过 <code>onChange</code> 做即时本地筛选，因此不需要「查询」按钮。
        </>
      }
      onBack={onBack}
    >
      <section
        style={{
          padding: 16,
          background: "#fff",
          border: "1px solid #f0f0f0",
          borderRadius: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <strong style={{ fontSize: 14 }}>根目录</strong>
          <span style={{ marginLeft: "auto", width: 240 }}>
            <Input
              size="small"
              allowClear
              placeholder="请输入文件名关键字"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </span>
        </div>

        <div style={{ marginTop: 12 }}>
          <YsPresetFilterItem
            label="文件类型"
            options={TYPE_OPTIONS}
            onChange={setTypeIndex}
          />
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
          <Button type="primary" size="small" onClick={() => message.info("演示入口：上传文件")}>
            上传文件
          </Button>
          <Button size="small" onClick={() => message.info("演示入口：新建文件夹")}>
            新建文件夹
          </Button>
          <Button size="small" onClick={() => message.info("演示入口：表格视图")}>
            表格
          </Button>
          <Button size="small" onClick={() => message.info("演示入口：卡片视图")}>
            卡片
          </Button>
        </div>
      </section>

      <div style={{ margin: "12px 0 8px", color: "#999", fontSize: 13 }}>
        当前条件：<code>{filterText}</code>，共 {rows.length} 个文件
      </div>

      <Table
        size="small"
        rowKey="id"
        columns={COLUMNS}
        dataSource={rows}
        pagination={false}
        locale={{ emptyText: "没有符合条件的文件" }}
      />
    </DemoPageLayout>
  );
}
