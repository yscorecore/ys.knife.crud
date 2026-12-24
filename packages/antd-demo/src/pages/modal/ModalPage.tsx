import { forwardRef, useImperativeHandle, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import { Button, Input, Tag, message } from "antd";
import { openDialog, openModal } from "@ys-knife-crud/antd";
import {
  openConfirmDialog,
  openConfirmDeleteDialog,
  openInputNumberDialog,
  openInputTextDialog,
  openChooseSingleDialog,
} from "@ys-knife-crud/antd";
import type { ModalAction } from "@ys-knife-crud/antd";

interface PageProps {
  onBack: () => void;
}

interface UserFormProps {
  initialName?: string;
  initialEmail?: string;
  /** 由 openModal 自动注入；调用即可关闭弹窗 */
  onClose?: () => void;
}

interface UserFormHandle {
  validate: () => Promise<boolean>;
  getData: () => { name: string; email: string };
}

/** 弹窗内容组件：通过 forwardRef 暴露 validate/getData，供底部动作取用 */
const UserForm = forwardRef<UserFormHandle, UserFormProps>(function UserForm(props, ref) {
  const [name, setName] = useState(props.initialName ?? "");
  const [email, setEmail] = useState(props.initialEmail ?? "");
  const [error, setError] = useState("");

  useImperativeHandle(
    ref,
    () => ({
      validate: async () => {
        await new Promise((resolve) => setTimeout(resolve, 300));
        if (!name.trim()) {
          setError("姓名不能为空");
          return false;
        }
        if (!email.includes("@")) {
          setError("邮箱格式不正确");
          return false;
        }
        setError("");
        return true;
      },
      getData: () => ({ name: name.trim(), email: email.trim() }),
    }),
    [name, email],
  );

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
        姓名
        <Input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
        邮箱
        <Input value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      {error ? (
        <span style={{ color: "#cf1322", fontSize: 12 }}>{error}</span>
      ) : null}
      <Button
        type="link"
        size="small"
        style={{ paddingLeft: 0 }}
        onClick={() => props.onClose?.()}
      >
        关闭（内容组件调用 props.onClose）
      </Button>
    </div>
  );
});

/** openModal 的 component 参数类型是 ComponentType<Record<string, unknown>> */
const userFormComponent = UserForm as unknown as ComponentType<Record<string, unknown>>;

/** actions 演示：取消直接关闭；保存先校验，失败时不 close，弹窗保持打开 */
function buildActions(): ModalAction[] {
  return [
    { name: "cancel", desc: "取消", execute: (handle) => handle.close() },
    {
      name: "save",
      desc: "保存",
      type: "primary",
      execute: async (handle) => {
        const form = handle.getContentInstance() as UserFormHandle | null;
        if (!form) return;
        const ok = await form.validate();
        if (!ok) return;
        await new Promise((resolve) => setTimeout(resolve, 600));
        message.success(`已保存：${form.getData().name}`);
        handle.close();
      },
    },
  ];
}

function openWithActions(): void {
  openModal({
    title: "编辑用户（actions：取消 / 保存）",
    width: 520,
    component: userFormComponent,
    props: { initialName: "Alice", initialEmail: "alice@example.com" },
    actions: buildActions(),
    onCancel: () => message.info("已取消"),
  });
}

/** titleBar 演示：title 保持纯字符串，自定义内容渲染在标题文字之后、右侧按钮之前 */
function openWithTitleBar(): void {
  openModal({
    title: "订单详情（titleBar 自定义标题栏）",
    width: 520,
    titleBar: (
      <>
        <Tag color="success">已支付</Tag>
        <Button
          type="link"
          size="small"
          style={{ paddingLeft: 0 }}
          onClick={() => message.info("titleBar 内按钮可点击")}
        >
          查看日志
        </Button>
      </>
    ),
    component: userFormComponent,
    props: { initialName: "Grace", initialEmail: "grace@example.com" },
    maximizable: true,
    actions: buildActions(),
  });
}

function openWithDialog(): void {
  openDialog({
    title: "编辑用户（openDialog：取消 / 确定）",
    width: 520,
    component: userFormComponent,
    props: { initialName: "Bob", initialEmail: "bob@example.com" },
    onConfirm: async (handle) => {
      const form = handle.getContentInstance() as UserFormHandle | null;
      if (!form) return false;
      const ok = await form.validate();
      // 返回 false → 弹窗不关闭；返回 undefined → 关闭
      if (!ok) return false;
      await new Promise((resolve) => setTimeout(resolve, 600));
      message.success(`已保存：${form.getData().name}`);
      return undefined;
    },
  });
}

/** 纯文本确认框：无需自己写内容组件 */
function openConfirm(): void {
  openConfirmDialog({
    title: "发布确认",
    content: "发布后将立即对所有用户生效。\n确定继续吗？",
    async onConfirm() {
      await new Promise((resolve) => setTimeout(resolve, 600));
      message.success("已发布");
    },
  });
}

/** 删除确认框：标题「删除确认」、按钮「删除」+ danger 均为内置默认值 */
function openDeleteConfirm(): void {
  openConfirmDeleteDialog({
    content: "确定删除用户「Alice」吗？删除后不可恢复。",
    async onConfirm() {
      await new Promise((resolve) => setTimeout(resolve, 600));
      message.success("已删除：Alice");
    },
  });
}

/** 文本输入框：validate 内部 throw，确定流程捕获后 message.error 提示并保持打开 */
function openInputText(): void {
  openInputTextDialog({
    title: "重命名",
    content: "请输入新的名称（2-12 个字符）",
    value: "Alice",
    placeholder: "名称",
    validate: (name) => {
      const text = name.trim();
      if (!text) throw new Error("名称不能为空");
      if (text.length < 2 || text.length > 12) throw new Error("名称长度需在 2-12 个字符之间");
    },
    async onConfirm(name) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      message.success(`已重命名为：${name.trim()}`);
    },
  });
}

/** 数字输入框：清空时回调收到 null，validate 可对空值给出提示 */
function openInputNumber(): void {
  openInputNumberDialog({
    title: "调整库存",
    content: "请输入新的库存数量（0-9999 的整数）",
    value: 20,
    min: 0,
    max: 9999,
    precision: 0,
    validate: (quantity) => {
      if (quantity === null) throw new Error("请输入库存数量");
    },
    async onConfirm(quantity) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      message.success(`库存已更新为：${quantity}`);
    },
  });
}

/** 单选对话框：点击按钮即选中并关闭；itemRender 返回字符串时使用默认按钮样式 */
function openChooseSingle(): void {
  openChooseSingleDialog({
    title: "选择导出范围",
    items: ["导出选中数据", "导出当前页数据", "导出所有数据"],
    value: "导出当前页数据",
    itemRender: (item) => item,
    onSelect: (scope) => {
      message.success(`已选择：${scope}`);
    },
  });
}

function PageShell(props: {
  title: string;
  hint: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <main style={{ maxWidth: 900, margin: "24px auto", padding: 24 }}>
      <Button type="link" style={{ paddingLeft: 0 }} onClick={props.onBack}>
        ← 返回导航
      </Button>
      <h1 style={{ margin: "12px 0 8px", fontSize: 22 }}>{props.title}</h1>
      <p style={{ color: "#666", fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
        {props.hint}
      </p>
      {props.children}
    </main>
  );
}

/**
 * 代码式弹窗演示：openModal 的 actions 由数据驱动，execute 中经
 * handle.getContentInstance() 拿到内容组件实例；openDialog 固定「取消/确定」，
 * onConfirm 返回 false 时阻止关闭；确认框 / 输入框系列在其之上预设了常用形态。
 */
export function ModalPage({ onBack }: PageProps) {
  return (
    <PageShell
      title="代码式弹窗（openModal / openDialog / 确认框 / 输入框）"
      hint="无需在 JSX 中声明 Modal：在事件处理器里直接打开内容组件。内容组件通过 forwardRef 暴露 validate/getData；底部动作经 handle.getContentInstance() 调用，校验失败时不关闭；openDialog 的 onConfirm 返回 false 同样保持打开。openConfirmDialog / openConfirmDeleteDialog 用纯文本内容快速做确认；openInputTextDialog / openInputNumberDialog 内置输入控件，validate 里 throw Error 即弹出错误提示并保持弹窗打开。"
      onBack={onBack}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        <Button type="primary" onClick={openWithActions}>
          ① openModal + actions（异步校验）
        </Button>
        <Button type="primary" ghost onClick={openWithDialog}>
          ② openDialog + onConfirm（返回 false 阻止关闭）
        </Button>
        <Button onClick={openConfirm}>③ openConfirmDialog（纯文本确认）</Button>
        <Button danger onClick={openDeleteConfirm}>
          ④ openConfirmDeleteDialog（删除确认）
        </Button>
        <Button type="dashed" onClick={openInputText}>
          ⑤ openInputTextDialog（文本输入 + 校验）
        </Button>
        <Button type="dashed" onClick={openInputNumber}>
          ⑥ openInputNumberDialog（数字输入 + 校验）
        </Button>
        <Button type="dashed" onClick={openWithTitleBar}>
          ⑦ titleBar（标题栏自定义内容）
        </Button>
        <Button type="dashed" onClick={openChooseSingle}>
          ⑧ openChooseSingleDialog（数组单选）
        </Button>
      </div>
    </PageShell>
  );
}

export default ModalPage;
