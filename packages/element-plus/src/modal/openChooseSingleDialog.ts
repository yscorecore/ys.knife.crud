import { defineComponent, h, ref, type PropType, type VNode } from "vue";
import { ElButton } from "element-plus";
import type { ModalHandle } from "@ys-knife-crud/vue";
import { openModal } from "./openModal";

/**
 * 单选弹窗：参考 openInputDialog 的思路，在 openModal 之上封装
 * 「标题 + 数组候选」的选择场景。
 *
 * - 没有确定 / 取消按钮：每个候选项渲染为一个按钮，点击即代表选中，
 *   回调执行完成后自动关闭弹窗
 * - 每个候选项由 itemRender 转成按钮内容：
 *   - 返回字符串：使用默认按钮样式（整行宽的按钮）
 *   - 返回 VNode：作为按钮的自定义内容渲染
 * - onSelect 返回 false 时保持弹窗打开（例如二次确认未通过）
 */

/** 选项列表样式：弹窗 teleport 到 body，运行时注入，避免使用方额外引入样式 */
const STYLE_ID = "ys-choose-single-dialog-styles";

function ensureChooseSingleStyles(): void {
    if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = [
        ".ys-choose-single{display:flex;flex-direction:column;gap:8px;max-height:min(60vh,420px);overflow:auto}",
        ".ys-choose-single__item{width:100%;margin-left:0;height:auto;min-height:32px;padding:8px 12px;justify-content:flex-start;white-space:normal;text-align:left}",
        ".ys-choose-single__item+.ys-choose-single__item{margin-left:0}",
        ".ys-choose-single__empty{padding:24px 0;text-align:center;color:var(--el-text-color-secondary)}",
    ].join("");
    document.head.appendChild(style);
}

/** 单选内容组件：点击某个按钮即回调并关闭（emit close 由 openModal 注入的 onClose 接管） */
const ChooseSingleDialogContent = defineComponent({
    name: "YsChooseSingleDialogContent",
    emits: ["close"],
    props: {
        items: { type: Array as PropType<readonly unknown[]>, required: true },
        itemRender: {
            type: Function as PropType<(item: unknown) => VNode | string>,
            required: true,
        },
        initialIndex: { type: Number, default: -1 },
        emptyText: { type: String, default: "暂无可选项" },
        onSelect: {
            type: Function as PropType<(item: unknown) => unknown | Promise<unknown>>,
            required: true,
        },
    },
    setup(props, { emit }) {
        // 回调执行期间锁住再次点击，避免异步场景下重复选中
        const selecting = ref(false);

        /** 点击某个按钮：执行回调；回调未返回 false 时关闭弹窗 */
        const select = async (index: number): Promise<void> => {
            if (selecting.value) return;
            selecting.value = true;
            try {
                const result = await props.onSelect(props.items[index]);
                if (result !== false) emit("close");
            } finally {
                selecting.value = false;
            }
        };

        return () =>
            props.items.length === 0
                ? h("div", { class: "ys-choose-single__empty" }, props.emptyText)
                : h(
                      "div",
                      { class: "ys-choose-single" },
                      props.items.map((item, index) =>
                          h(
                              ElButton,
                              {
                                  key: index,
                                  // 打开时的当前值用 primary + plain 高亮，其余为默认按钮
                                  type: index === props.initialIndex ? "primary" : "default",
                                  plain: index === props.initialIndex,
                                  class: "ys-choose-single__item",
                                  onClick: () => void select(index),
                              },
                              { default: () => props.itemRender(item) },
                          ),
                      ),
                  );
    },
});

export interface ChooseSingleDialogOptions<T = unknown> {
    /** 弹窗标题 */
    title: string;
    /** 候选数据数组 */
    items: readonly T[];
    /**
     * 把单个候选项转换为按钮内容：
     * - 返回字符串：使用默认按钮样式（整行宽的按钮）
     * - 返回 VNode：作为按钮的自定义内容渲染
     */
    itemRender: (item: T) => VNode | string;
    /** 打开时高亮当前值（primary + plain 按钮），按 === 在 items 中查找；不传则全部为默认按钮 */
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

    ensureChooseSingleStyles();

    return openModal({
        title,
        component: ChooseSingleDialogContent,
        props: {
            items,
            itemRender: itemRender as (item: unknown) => VNode | string,
            initialIndex: value === undefined ? -1 : items.indexOf(value),
            emptyText,
            onSelect: (item: unknown) => onSelect?.(item as T),
        },
    });
}
