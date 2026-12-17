import { Button, Modal, Select } from "antd";
import type { SortItemConfig } from "@ys-knife-crud/core";
import "./sortConfigDialog.css";

/** 候选排序字段（由 YsTablePage 按 meta 计算） */
export interface SortCandidate {
  propertyPath: string;
  displayName: string;
}

/**
 * YsSortConfigDialog（React + antd）：排序设置对话框的受控展示组件。
 *
 * 状态（草稿规则、显隐）由父级 YsTablePage 拥有，本组件只渲染并回调：
 * - 选择字段 / 切换升降序 / 上移下移 / 删除 / 添加：onItemsChange(新的规则数组)
 * - 清空 / 取消 / 保存：onReset / onCancel / onSave
 *
 * 规则数组顺序即 ORDER BY 优先级；未配置任何规则时查询回落到页面固定 orderBy。
 */
export interface YsSortConfigDialogProps {
  open: boolean;
  items: SortItemConfig[];
  candidates: SortCandidate[];
  onItemsChange(items: SortItemConfig[]): void;
  onCancel(): void;
  onSave(): void;
  onReset(): void;
}

/** 用不可变方式替换第 index 条规则的部分字段 */
function replaceItem(
  items: SortItemConfig[],
  index: number,
  patch: Partial<SortItemConfig>,
): SortItemConfig[] {
  return items.map((item, i) => (i === index ? { ...item, ...patch } : item));
}

export function YsSortConfigDialog({
  open,
  items,
  candidates,
  onItemsChange,
  onCancel,
  onSave,
  onReset,
}: YsSortConfigDialogProps) {
  /** 某列是否已被其他行占用（同一列不允许重复排序） */
  const isUsed = (propertyPath: string, index: number): boolean =>
    items.some((item, i) => i !== index && item.propertyPath === propertyPath);

  /** 还有未使用的候选列时可继续添加 */
  const canAdd = candidates.some(
    (candidate) => !items.some((item) => item.propertyPath === candidate.propertyPath),
  );

  /** 添加一条规则：默认取第一个未被占用的候选列 */
  const addItem = (): void => {
    const next = candidates.find(
      (candidate) => !items.some((item) => item.propertyPath === candidate.propertyPath),
    );
    onItemsChange([...items, { propertyPath: next?.propertyPath ?? "", descending: false }]);
  };

  const removeItem = (index: number): void => {
    onItemsChange(items.filter((_, i) => i !== index));
  };

  /** 调整优先级：上移/下移 */
  const moveItem = (index: number, delta: number): void => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item!);
    onItemsChange(next);
  };

  return (
    <Modal
      open={open}
      title="排序设置"
      width={560}
      onCancel={onCancel}
      footer={
        <>
          <Button onClick={onReset} disabled={items.length === 0}>
            清空
          </Button>
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" className="yk-sort-config-save" onClick={onSave}>
            保存
          </Button>
        </>
      }
    >
      <p className="yk-sort-config__hint">
        按以下顺序依次排序（排在前面的优先）；未添加规则时使用页面默认排序。
      </p>

      {items.map((item, index) => (
        <div className="yk-sort-config__row" key={index}>
          <span className="yk-sort-config__priority">{index + 1}</span>
          <Select
            className="yk-sort-config__field"
            placeholder="选择字段"
            value={item.propertyPath || undefined}
            onChange={(value) =>
              onItemsChange(replaceItem(items, index, { propertyPath: value }))
            }
            options={candidates.map((candidate) => ({
              label: candidate.displayName,
              value: candidate.propertyPath,
              disabled: isUsed(candidate.propertyPath, index),
            }))}
          />
          <Select
            className="yk-sort-config__direction"
            value={item.descending ? "desc" : "asc"}
            onChange={(value) =>
              onItemsChange(replaceItem(items, index, { descending: value === "desc" }))
            }
            options={[
              { label: "升序", value: "asc" },
              { label: "降序", value: "desc" },
            ]}
          />
          <Button type="link" disabled={index === 0} onClick={() => moveItem(index, -1)}>
            上移
          </Button>
          <Button
            type="link"
            disabled={index === items.length - 1}
            onClick={() => moveItem(index, 1)}
          >
            下移
          </Button>
          <Button type="link" danger onClick={() => removeItem(index)}>
            删除
          </Button>
        </div>
      ))}

      {items.length === 0 && <div className="yk-sort-config__empty">暂无排序规则</div>}

      <Button size="small" className="yk-sort-config__add" disabled={!canAdd} onClick={addItem}>
        + 添加排序规则
      </Button>
    </Modal>
  );
}

export default YsSortConfigDialog;
