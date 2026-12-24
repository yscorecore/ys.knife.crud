import { forwardRef, useState, type ReactNode } from "react";
import { Button } from "antd";
import type { ModalHandle } from "@ys-knife-crud/react";
import { openModal } from "./openModal";
import "./openChooseSingleDialog.css";

/**
 * 单选弹窗：参考 openInputDialog 的思路，在 openModal 之上封装
 * 「标题 + 数组候选」的选择场景。
 *
 * - 没有确定 / 取消按钮：每个候选项渲染为一个按钮，点击即代表选中，
 *   回调执行完成后自动关闭弹窗
 * - 每个候选项由 itemRender 转成按钮内容：
 *   - 返回字符串：使用默认按钮样式（整行宽的按钮）
 *   - 返回其他 ReactNode：作为按钮的自定义内容渲染
 * - onSelect 返回 false 时保持弹窗打开（例如二次确认未通过）
 */

/** 单选内容组件：点击某个按钮即回调并关闭（onClose 由 openModal 注入） */
const ChooseSingleDialogContent = forwardRef<unknown, Record<string, unknown>>(
  function ChooseSingleDialogContent(props, _ref) {
    const items = props.items as readonly unknown[];
    const itemRender = props.itemRender as (item: unknown) => ReactNode;
    const initialIndex = typeof props.initialIndex === "number" ? props.initialIndex : -1;
    const emptyText = typeof props.emptyText === "string" ? props.emptyText : "暂无可选项";
    const onSelect = props.onSelect as (item: unknown) => unknown | Promise<unknown>;
    const onClose = props.onClose as (() => void) | undefined;

    // 回调执行期间锁住再次点击，避免异步场景下重复选中
    const [selecting, setSelecting] = useState(false);

    /** 点击某个按钮：执行回调；回调未返回 false 时关闭弹窗 */
    const select = async (index: number): Promise<void> => {
      if (selecting) return;
      setSelecting(true);
      try {
        const result = await onSelect(items[index]);
        if (result !== false) onClose?.();
      } finally {
        setSelecting(false);
      }
    };

    if (items.length === 0) {
      return <div className="yk-choose-single__empty">{emptyText}</div>;
    }

    return (
      <div className="yk-choose-single">
        {items.map((item, index) => (
          <Button
            key={index}
            className="yk-choose-single__item"
            // 打开时的当前值用 primary + ghost 高亮，其余为默认按钮
            type={index === initialIndex ? "primary" : "default"}
            ghost={index === initialIndex}
            onClick={() => void select(index)}
          >
            {itemRender(item)}
          </Button>
        ))}
      </div>
    );
  },
);

/** openChooseSingleDialog 选项 */
export interface ChooseSingleDialogOptions<T = unknown> {
  /** 弹窗标题 */
  title: string;
  /** 候选数据数组 */
  items: readonly T[];
  /**
   * 把单个候选项转换为按钮内容：
   * - 返回字符串：使用默认按钮样式（整行宽的按钮）
   * - 返回其他 ReactNode：作为按钮的自定义内容渲染
   */
  itemRender: (item: T) => ReactNode | string;
  /** 打开时高亮当前值（primary + ghost 按钮），按 === 在 items 中查找；不传则全部为默认按钮 */
  value?: T;
  /** 候选为空时的提示文案，默认 "暂无可选项" */
  emptyText?: string;
  /**
   * 点击某一项后的回调（点击即选中，不再需要确定按钮）：
   * 支持异步，执行完成后自动关闭弹窗；返回 false 则保持弹窗打开。
   */
  onSelect?: (value: T) => unknown | Promise<unknown>;
}

export function openChooseSingleDialog<T = unknown>(
  options: ChooseSingleDialogOptions<T>,
): ModalHandle {
  const { title, items, itemRender, value, emptyText = "暂无可选项", onSelect } = options;

  return openModal({
    title,
    component: ChooseSingleDialogContent,
    props: {
      items,
      itemRender: itemRender as (item: unknown) => ReactNode,
      initialIndex: value === undefined ? -1 : items.indexOf(value),
      emptyText,
      onSelect: (item: unknown) => onSelect?.(item as T),
    },
  });
}
