import { forwardRef, useImperativeHandle, useState, type Ref } from "react";
import { Input, InputNumber, message } from "antd";
import type { ActionType } from "@ys-knife-crud/core";
import type { ModalHandle } from "@ys-knife-crud/react";
import { openDialog } from "./openDialog";

/**
 * 输入类确认框：参考 openConfirmDialog 的思路，在 openDialog 之上封装
 * 「标题 + 提示文本 + 单个输入控件 + 取消/确定」的常见录入场景。
 *
 * - 输入值由内容组件内部维护，确定时经 handle.getContentInstance() 取回，
 *   再作为第一个参数传给 onConfirm
 * - onConfirm 返回 false 时保持弹窗打开（内容与已输入值都保留），其他情况关闭
 * - 需要多字段表单或自定义校验时请直接用 openDialog / openModal
 */

interface InputTextContentHandle {
  getValue: () => string;
}

interface InputNumberContentHandle {
  getValue: () => number | null;
}

/** 文本录入内容组件 */
const InputTextDialogContent = forwardRef<InputTextContentHandle, Record<string, unknown>>(
  function InputTextDialogContent(props, ref: Ref<InputTextContentHandle>) {
    const [value, setValue] = useState<string>(() => String(props.value ?? ""));
    useImperativeHandle(ref, () => ({ getValue: () => value }), [value]);

    return (
      <div className="yk-modal__input-dialog">
        {props.content ? (
          <div className="yk-modal__confirm-content">{String(props.content)}</div>
        ) : null}
        <Input
          value={value}
          placeholder={props.placeholder ? String(props.placeholder) : undefined}
          allowClear
          onChange={(event) => setValue(event.target.value)}
        />
      </div>
    );
  },
);

/** 数字录入内容组件：清空时为 null（由调用方决定如何处理空值） */
const InputNumberDialogContent = forwardRef<InputNumberContentHandle, Record<string, unknown>>(
  function InputNumberDialogContent(props, ref: Ref<InputNumberContentHandle>) {
    const [value, setValue] = useState<number | null>(() =>
      typeof props.value === "number" ? props.value : null,
    );
    useImperativeHandle(ref, () => ({ getValue: () => value }), [value]);

    return (
      <div className="yk-modal__input-dialog">
        {props.content ? (
          <div className="yk-modal__confirm-content">{String(props.content)}</div>
        ) : null}
        <InputNumber
          value={value}
          min={typeof props.min === "number" ? props.min : undefined}
          max={typeof props.max === "number" ? props.max : undefined}
          precision={typeof props.precision === "number" ? props.precision : undefined}
          placeholder={props.placeholder ? String(props.placeholder) : undefined}
          style={{ width: "100%" }}
          onChange={(next) => setValue(next)}
        />
      </div>
    );
  },
);

/**
 * 执行合法性校验：validate 内部 throw 即视为校验不通过，
 * 这里捕获错误并用 message.error 弹出提示（未提供 validate 直接通过）。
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
    message.error(error instanceof Error && error.message ? error.message : "输入不合法");
    return false;
  }
}

/** openInputTextDialog 选项 */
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
   * 用 message.error 弹出提示并保持弹窗打开（已输入内容保留）。
   */
  validate?: (value: string) => void | Promise<void>;
}

/** openInputNumberDialog 选项 */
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
   * 用 message.error 弹出提示并保持弹窗打开（已输入内容保留）。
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
    onConfirm: async (handle) => {
      const instance = handle.getContentInstance() as InputTextContentHandle | null;
      const current = instance?.getValue() ?? String(value ?? "");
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
    onConfirm: async (handle) => {
      const instance = handle.getContentInstance() as InputNumberContentHandle | null;
      const current = instance?.getValue() ?? null;
      if (!(await runValidate(validate, current))) return false;
      return await onConfirm?.(current, handle);
    },
  });
}

