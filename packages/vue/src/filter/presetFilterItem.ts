import { computed, ref } from "vue";
import type { FilterInfo } from "@ys-knife-crud/core";

/**
 * 预设条件筛选逻辑（UI 库无关，与 React 版 usePresetFilterItem 对应）：
 * 选项不是「字段 + 字典值」，而是「文字 + 一段 FilterInfo」，
 * 选中某个选项就等价于套用对应的预设条件。
 *
 * 单选语义：选中状态用选项下标表示（选项文字允许重复，下标才是稳定标识）；
 * null 表示「全部」——不产生任何查询条件。
 */
export interface PresetFilterOption {
    /** 选项显示文字 */
    readonly label: string;
    /** 选中该项时最终生效的查询条件 */
    readonly filter: FilterInfo;
}

export interface PresetFilterItemProps {
    /** 选项：文字 + 该选项对应的 FilterInfo */
    readonly options: readonly PresetFilterOption[];
}

export function usePresetFilterItem(props: PresetFilterItemProps) {
    const value = ref<number | null>(null);

    const filterInfo = computed<FilterInfo | null>(() =>
        value.value == null ? null : props.options[value.value]?.filter ?? null,
    );

    function reset(): void {
        value.value = null;
    }

    return { value, filter: filterInfo, reset };
}
