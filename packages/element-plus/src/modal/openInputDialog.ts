import { defineComponent, h, ref } from "vue";
import { ElInput, ElInputNumber, ElMessage } from "element-plus";
import type { ActionType } from "@ys-knife-crud/core";
import type { ModalHandle } from "@ys-knife-crud/vue";
import { openDialog } from "./openDialog";

/**
 * 输入类确认框：参考 openConfirmDialog 的思路，在 openDialog 之上封装
 * 「标题 + 提示文本 + 单个输入控件 + 取消/确定」的常见录入场景。
 *
 * - 输入值由内容组件内部维护，确定时经内容组件实例的 getValue() 取回，
 *   再作为第一个参数传给 onConfirm
 * - validate 在 onConfirm 之前执行：校验不通过时直接 throw new Error("提示文案")，
 *   确定流程捕获后 ElMessage.error 弹出提示并保持弹窗打开（已输入内容保留）
 * - onConfirm 返回 false 时同样保持弹窗打开；需要多字段表单时请直接用 openDialog
 */

/** 提示文本样式：保留换行、长串可断行（弹窗 teleport 到 body，用内联样式避免全局污染） */
const CONTENT_STYLE = "line-height:1.6;white-space:pre-wrap;word-break:break-word";
/** 提示文本 + 输入控件纵向排列 */
const INPUT_DIALOG_STYLE = "display:flex;flex-direction:column;gap:12px";

interface InputTextContentInstance {
    getValue: () => string;
}

interface InputNumberContentInstance {
    getValue: () => number | null;
}

/** 文本录入内容组件 */
const InputTextDialogContent = defineComponent({
    name: "YsInputTextDialogContent",
    props: {
        content: { type: String, default: "" },
        value: { type: String, default: "" },
        placeholder: { type: String, default: "" },
    },
    setup(props, { expose }) {
        const value = ref(props.value);
        expose({ getValue: () => value.value });

        return () =>
            h("div", { style: INPUT_DIALOG_STYLE }, [
                props.content ? h("div", { style: CONTENT_STYLE }, props.content) : null,
                h(ElInput, {
                    modelValue: value.value,
                    "onUpdate:modelValue": (next: string) => {
                        value.value = next;
                    },
                    placeholder: props.placeholder || undefined,
                    clearable: true,
                }),
            ]);
    },
});

/** 数字录入内容组件：清空时为 null（由调用方决定如何处理空值） */
const InputNumberDialogContent = defineComponent({
    name: "YsInputNumberDialogContent",
    props: {
        content: { type: String, default: "" },
        value: { type: Number, default: null },
        placeholder: { type: String, default: "" },
        min: { type: Number, default: undefined },
        max: { type: Number, default: undefined },
        precision: { type: Number, default: undefined },
    },
    setup(props, { expose }) {
        const value = ref<number | null>(props.value);
        expose({ getValue: () => value.value });

        return () =>
            h("div", { style: INPUT_DIALOG_STYLE }, [
                props.content ? h("div", { style: CONTENT_STYLE }, props.content) : null,
                h(ElInputNumber, {
                    modelValue: value.value ?? undefined,
                    "onUpdate:modelValue": (next: number | undefined) => {
                        value.value = next ?? null;
                    },
                    min: props.min,
                    max: props.max,
                    precision: props.precision,
                    placeholder: props.placeholder || undefined,
                    style: "width:100%",
                }),
            ]);
    },
});

/**
 * 执行合法性校验：validate 内部 throw 即视为校验不通过，
 * 这里捕获错误并用 ElMessage.error 弹出提示（未提供 validate 直接通过）。
 */
async function runValidate<T>(
    validate: ((value: T) => void | Promise<void>) | undefined,
    value: T,
): Promise<boolean> {
    if (!validate) return true;
    try {
        await validate(value);
        return true;
    } catch (error) {
        ElMessage.error(error instanceof Error && error.message ? error.message : "输入不合法");
        return false;
    }
}

export interface InputTextDialogOptions {
    /** 弹窗标题 */
    title: string;
    /** 提示文本（纯文本，显示在输入框上方），可省略 */
    content?: string;
    /** 输入框初始值，默认空字符串 */
    value?: string;
    /** 输入框占位文案 */
    placeholder?: string;
    /** 确定按钮文案，默认 "确定" */
    confirmText?: string;
    /** 确定按钮类型，默认 "primary" */
    confirmType?: ActionType;
    /**
     * 点击「确定」后的回调：第一个参数是当前输入值，第二个参数是弹窗句柄。
     * 支持异步（执行期间确定按钮 loading、取消按钮与关闭按钮禁用）；
     * 返回 false 表示校验未通过、弹窗不关闭，其他返回值（含 undefined）则关闭。
     */
    onConfirm?: (value: string, handle: ModalHandle) => unknown | Promise<unknown>;
    /**
     * 合法性校验（可选）：在 onConfirm 之前执行，支持异步。
     * 校验不通过时直接 `throw new Error("提示文案")`——确定流程会捕获该错误，
     * 用 ElMessage.error 弹出提示并保持弹窗打开（已输入内容保留）。
     */
    validate?: (value: string) => void | Promise<void>;
}

export interface InputNumberDialogOptions {
    /** 弹窗标题 */
    title: string;
    /** 提示文本（纯文本，显示在输入框上方），可省略 */
    content?: string;
    /** 输入框初始值，默认 null（空） */
    value?: number | null;
    /** 输入框占位文案 */
    placeholder?: string;
    /** 允许的最小值 */
    min?: number;
    /** 允许的最大值 */
    max?: number;
    /** 小数精度（0 表示只允许整数） */
    precision?: number;
    /** 确定按钮文案，默认 "确定" */
    confirmText?: string;
    /** 确定按钮类型，默认 "primary" */
    confirmType?: ActionType;
    /**
     * 点击「确定」后的回调：第一个参数是当前输入值（清空时为 null）。
     * 其余语义与 openInputTextDialog 一致。
     */
    onConfirm?: (value: number | null, handle: ModalHandle) => unknown | Promise<unknown>;
    /**
     * 合法性校验（可选）：在 onConfirm 之前执行，支持异步。
     * 校验不通过时直接 `throw new Error("提示文案")`——确定流程会捕获该错误，
     * 用 ElMessage.error 弹出提示并保持弹窗打开（已输入内容保留）。
     */
    validate?: (value: number | null) => void | Promise<void>;
}

export function openInputTextDialog(options: InputTextDialogOptions): ModalHandle {
    const {
        title,
        content,
        value,
        placeholder,
        confirmText = "确定",
        confirmType = "primary",
        onConfirm,
        validate,
    } = options;

    return openDialog({
        title,
        component: InputTextDialogContent,
        props: { content, value, placeholder },
        confirmText,
        confirmType,
        onConfirm: async (handle, instance) => {
            const current =
                (instance as unknown as InputTextContentInstance)?.getValue?.()
                ?? String(value ?? "");
            if (!(await runValidate(validate, current))) return false;
            return await onConfirm?.(current, handle);
        },
    });
}

export function openInputNumberDialog(options: InputNumberDialogOptions): ModalHandle {
    const {
        title,
        content,
        value,
        placeholder,
        min,
        max,
        precision,
        confirmText = "确定",
        confirmType = "primary",
        onConfirm,
        validate,
    } = options;

    return openDialog({
        title,
        component: InputNumberDialogContent,
        props: { content, value, placeholder, min, max, precision },
        confirmText,
        confirmType,
        onConfirm: async (handle, instance) => {
            const current =
                (instance as unknown as InputNumberContentInstance)?.getValue?.() ?? null;
            if (!(await runValidate(validate, current))) return false;
            return await onConfirm?.(current, handle);
        },
    });
}
