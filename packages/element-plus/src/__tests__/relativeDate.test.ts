import { mount, shallowMount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ElButton, ElDialog, ElForm, ElFormItem, ElInput, ElInputNumber, ElSelect, ElOption } from "element-plus";
import Panel from "../advancedFilter/advancedFilterPanel.vue";
import Editor from "../advancedFilter/advancedValueEditor.vue";
import FilterPanel from "../filter/filterPanel.vue";
import * as core from "@ys-knife-crud/core";
import type { SavedQuery } from "../advancedFilter/advancedFilterContext";

const columns = [{ propertyPath: "createdAt", dataTypeName: "date" }];
const preset: SavedQuery = { id: "saved", name: "最近七天", description: "", group: {
  id: "root", combinator: "and", children: [
    { id: "date", propertyPath: "createdAt", op: "in_relative_date", value: { preset: "recent_days", days: 7 } },
  ],
} };
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
const global = { stubs: { ElTooltip: true, ElTag: true, ElDatePicker: true, ElPopover: true }, components: { ElButton, ElDialog, ElForm, ElFormItem, ElInput, ElInputNumber, ElSelect, ElOption } };

describe("element-plus relative date queries", () => {
  it("recomputes panel reads, button searches and saved queries without edits", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 3, 23, 59));
    const wrapper = shallowMount(Panel, { props: { columns }, global: { ...global, renderStubDefaultSlot: true, stubs: { ...global.stubs, ElDialog: { template: '<div><slot /><slot name="footer" /></div>' } } } });
    try {
      wrapper.vm.applySavedQuery(JSON.parse(JSON.stringify(preset)));
      expect(wrapper.vm.filter.toString()).toContain("2026-11-27");
      vi.setSystemTime(new Date(2026, 11, 4, 0, 1));
      expect(wrapper.vm.filter.toString()).toContain("2026-11-28");
      wrapper.findAllComponents(ElButton)[0]!.vm.$emit("click");
      expect((wrapper.emitted("search")!.at(-1)![0] as any).toString()).toContain("2026-12-05");
      wrapper.vm.applySavedQuery(preset);
      expect((wrapper.emitted("search")!.at(-1)![0] as any).toString()).toContain("2026-11-28");
      wrapper.vm.openSaveDialog();
      await wrapper.vm.$nextTick();
      wrapper.findAllComponents(ElInput)[0]!.vm.$emit("update:modelValue", "动态日期");
      wrapper.findAllComponents(ElButton).at(-1)!.vm.$emit("click");
      await wrapper.vm.$nextTick();
      expect(wrapper.vm.savedQueries[0]!.group.children[0]).toMatchObject({ value: { preset: "recent_days", days: 7 } });
      await wrapper.trigger("keydown", { key: "Enter" });
      expect((wrapper.emitted("search")!.at(-1)![0] as any).toString()).toContain("2026-11-28");
      wrapper.vm.reset();
      expect(wrapper.vm.filter.isEmpty()).toBe(true);
    } finally { wrapper.unmount(); }
  });
  it.each(["in_relative_date", "not_in_relative_date"] as const)("restores %s without resolving dates until query", async (op) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 3));
    const build = vi.spyOn(core, "buildRelativeDateFilter");
    const restored: SavedQuery = JSON.parse(JSON.stringify(preset));
    (restored.group.children[0] as core.AdvancedCondition).op = op;
    (restored.group.children[0] as core.AdvancedCondition).value = { preset: "recent_days", days: 17 };
    const wrapper = shallowMount(Panel, { props: { columns, savedQueries: [restored] }, global });
    try {
      wrapper.vm.restoreSavedQuery(restored);
      await wrapper.vm.$nextTick();
      expect(build).not.toHaveBeenCalled();
      expect(wrapper.emitted("search")).toBeUndefined();
      const group = wrapper.findComponent({ name: "YsAdvancedConditionGroup" }).props("group");
      expect(group.children[0]).toMatchObject({ op, value: { preset: "recent_days", days: 17 } });
      vi.setSystemTime(new Date(2026, 11, 4));
      wrapper.findAllComponents(ElButton)[0]!.vm.$emit("click");
      expect((wrapper.emitted("search")!.at(-1)![0] as core.FilterInfo).toString()).toBe(op === "in_relative_date"
        ? '(createdAt >= "2026-11-18") and (createdAt < "2026-12-05")'
        : '(createdAt < "2026-11-18") or (createdAt >= "2026-12-05")');
      expect(build).toHaveBeenCalledTimes(1);
    } finally { wrapper.unmount(); }
  });
  it("does not cache relative dates in the enclosing switchable panel", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 3));
    const wrapper = mount(FilterPanel, { props: { enableAdvancedFilter: true, advancedColumns: columns },
      global: { ...global, stubs: { ...global.stubs, YsRootFilterPanel: true, YsAdvancedConditionGroup: true, ElDialog: true } },
    });
    try {
      const toggle = wrapper.findAll("button").find(button => button.text() === "高级查询")!;
      await toggle.trigger("click");
      wrapper.findComponent(Panel).vm.applySavedQuery(preset);
      expect(wrapper.vm.filter.toString()).toContain("2026-11-27");
      vi.setSystemTime(new Date(2026, 11, 4));
      expect(wrapper.vm.filter.toString()).toContain("2026-11-28");
    } finally { wrapper.unmount(); }
  });
  it("emits custom days, clears obsolete days and restores recent-days defaults", async () => {
    const wrapper = shallowMount(Editor, { props: { fieldType: "date", op: "in_relative_date", modelValue: { preset: "recent_days", days: 7 } }, global });
    try {
      expect(wrapper.findAllComponents(ElSelect)).toHaveLength(1);
      wrapper.findComponent(ElInputNumber).vm.$emit("update:modelValue", 90);
      expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([{ preset: "recent_days", days: 90 }]);
      wrapper.findComponent(ElSelect).vm.$emit("update:modelValue", "this_month");
      expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([{ preset: "this_month" }]);
      await wrapper.setProps({ modelValue: { preset: "this_month" } });
      expect(wrapper.findComponent(ElInputNumber).exists()).toBe(false);
      wrapper.findComponent(ElSelect).vm.$emit("update:modelValue", "recent_days");
      expect(wrapper.emitted("update:modelValue")!.at(-1)).toEqual([{ preset: "recent_days", days: 7 }]);
    } finally { wrapper.unmount(); }
  });
});
