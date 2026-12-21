import { defineComponent, h } from "vue";
import type { ActionType } from "@ys-knife-crud/core";
import type { ModalHandle } from "@ys-knife-crud/vue";
import { openDialog } from "./openDialog";

/**
 * openConfirmDialog：在 openDialog 之上再封一层，用于「标题 + 纯文本内容」的确认框。
 *
 * - 内容固定按纯文本渲染（支持换行，按 pre-wrap 显示），不需要自己写内容组件
 * - 确定按钮执行 onConfirm；onConfirm 返回 false 时保持弹窗打开，其他情况关闭
 * - 底部固定「取消 / 确定」两个按钮；需要自定义内容或按钮请直接用 openDialog / openModal
 */

/** 纯文本正文样式：保留换行、长串可断行（弹窗 teleport 到 body，用内联样式避免全局污染） */
const CONFIRM_CONTENT_STYLE = "line-height:1.6;white-space:pre-wrap;word-break:break-word";

/** 纯文本内容组件：onClose 由 openModal 注入，这里不使用（只用「取消 / 确定」关闭） */
const ConfirmDialogContent = defineComponent({
    name: "YsConfirmDialogContent",
    props: {
        content: { type: String, default: "" },
    },
    setup(props) {
        return () => h("div", { style: CONFIRM_CONTENT_STYLE }, props.content);
    },
});

export interface ConfirmDialogOptions {
    /** 弹窗标题 */
    title: string;
    /** 弹窗正文（纯文本，换行原样显示） */
    content: string;
    /** 确定按钮文案，默认 "确定" */
    confirmText?: string;
    /** 确定按钮类型，默认 "primary" */
    confirmType?: ActionType;
    /**
     * 点击「确定」后的回调，支持异步：执行期间确定按钮 loading、取消按钮与关闭按钮禁用。
     * 返回 false 表示校验未通过、弹窗不关闭；其他返回值（含 undefined）则关闭。
     */
    onConfirm?: (handle: ModalHandle) => unknown | Promise<unknown>;
}

export function openConfirmDialog(options: ConfirmDialogOptions): ModalHandle {
    const { title, content, confirmText, confirmType, onConfirm } = options;

    return openDialog({
        title,
        component: ConfirmDialogContent,
        props: { content },
        confirmText,
        confirmType,
        onConfirm: (handle) => onConfirm?.(handle),
    });
}

/**
 * openConfirmDeleteDialog：删除确认框，基于 openConfirmDialog 预设删除场景的默认值。
 *
 * - 标题默认「删除确认」、确定按钮默认「删除」且为 danger 红色
 * - 其余行为与 openConfirmDialog 完全一致（返回 false 保持打开、异步期间 loading）
 */
export interface ConfirmDeleteDialogOptions
    extends Omit<ConfirmDialogOptions, "title" | "confirmText" | "confirmType"> {
    /** 弹窗标题，默认 "删除确认" */
    title?: string;
    /** 确定按钮文案，默认 "删除" */
    confirmText?: string;
    /** 确定按钮类型，默认 "danger" */
    confirmType?: ActionType;
}

export function openConfirmDeleteDialog(options: ConfirmDeleteDialogOptions): ModalHandle {
    const {
        title = "删除确认",
        confirmText = "删除",
        confirmType = "danger",
        ...rest
    } = options;

    return openConfirmDialog({ ...rest, title, confirmText, confirmType });
}
