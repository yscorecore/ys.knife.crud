import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { YsAdvancedFilterPanel, type AdvancedFilterPanelHandle } from "../advancedFilter/advancedFilterPanel";
import { YsAdvancedValueEditor } from "../advancedFilter/advancedValueEditor";
import { YsFilterPanel } from "../filter/filterPanel";
import * as core from "@ys-knife-crud/core";
import type { SavedQuery } from "../advancedFilter/advancedFilterContext";

// Native controls retain the UI event contracts while avoiding portal/layout dependencies.
vi.mock("antd", () => {
  const Input = Object.assign((p: any) => <input value={p.value ?? ""} onChange={p.onChange} />, {
    TextArea: (p: any) => <textarea value={p.value ?? ""} onChange={p.onChange} />,
  });
  return {
    Input,
    Radio: { Group: (p: any) => <div>{p.children}</div>, Button: (p: any) => <span>{p.children}</span> },
    Button: (p: any) => <button onClick={p.onClick}>{p.children}</button>,
    Select: (p: any) => <select aria-label={p["aria-label"]} value={p.value ?? ""}
      onChange={e => p.onChange(p.options.find((o: any) => String(o.value) === e.target.value)?.value)}>
      <option value="" />{p.options?.map((o: any) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
    </select>,
    InputNumber: (p: any) => <input aria-label={p["aria-label"]} type="number" value={p.value ?? ""}
      onChange={e => p.onChange(e.target.value === "" ? null : Number(e.target.value))} />,
    Modal: (p: any) => p.open ? <div>{p.children}<button onClick={p.onOk}>确定</button></div> : null,
    Tag: (p: any) => <button onClick={p.onClick}>{p.children}</button>,
    Tooltip: (p: any) => p.children,
    Popover: (p: any) => p.children,
    DatePicker: () => null,
    message: { warning: vi.fn() },
  };
});

const columns = [{ propertyPath: "createdAt", displayName: "创建时间", dataTypeName: "date" }];
const preset: SavedQuery = { id: "saved", name: "最近七天", description: "", group: {
  id: "root", combinator: "and", children: [
    { id: "date", propertyPath: "createdAt", op: "in_relative_date", value: { preset: "recent_days", days: 7 } },
  ],
} };
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 3, 23, 59));
  host = document.createElement("div"); document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.restoreAllMocks(); });
const click = (label: string) => act(() => {
  const button = [...host.querySelectorAll("button")].find(b => b.textContent === label);
  if (!button) throw new Error(`Missing button: ${label}`);
  button.click();
});

describe("antd relative date queries", () => {
  it("reads and submits fresh dates, restores expressions, and resets", () => {
    const ref = createRef<AdvancedFilterPanelHandle>();
    const onSearch = vi.fn();
    act(() => root.render(<YsAdvancedFilterPanel ref={ref} columns={columns} onSearch={onSearch} />));
    act(() => ref.current!.applySavedQuery(JSON.parse(JSON.stringify(preset))));
    expect(onSearch.mock.lastCall![0].toString()).toContain("2026-11-27");
    vi.setSystemTime(new Date(2026, 11, 4, 0, 1));
    expect(ref.current!.filter.toString()).toContain("2026-11-28");
    click("查询");
    expect(onSearch.mock.lastCall![0].toString()).toContain("2026-12-05");
    act(() => ref.current!.applySavedQuery(preset));
    expect(onSearch.mock.lastCall![0].toString()).toContain("2026-11-28");
    expect(preset.group.children[0]).toMatchObject({ value: { preset: "recent_days", days: 7 } });
    act(() => ref.current!.openSaveDialog());
    const name = host.querySelector<HTMLInputElement>('input:not([type="number"])')!;
    act(() => { name.value = "动态日期"; Simulate.change(name); });
    click("确定");
    expect(ref.current!.savedQueries[0]!.group.children[0]).toMatchObject({ value: { preset: "recent_days", days: 7 } });
    vi.setSystemTime(new Date(2026, 11, 5));
    act(() => { Simulate.keyDown(host.querySelector('.yk-advanced-filter')!, { key: "Enter" }); });
    expect(onSearch.mock.lastCall![0].toString()).toContain("2026-11-29");
    click("重置");
    expect(ref.current!.filter.isEmpty()).toBe(true);
  });
  it.each(["in_relative_date", "not_in_relative_date"] as const)("persists and restores %s before resolving at search time", (op) => {
    const ref = createRef<AdvancedFilterPanelHandle>();
    const onSearch = vi.fn();
    const build = vi.spyOn(core, "buildRelativeDateFilter");
    const onUpdateSavedQueries = vi.fn();
    const restored: SavedQuery = JSON.parse(JSON.stringify(preset));
    restored.id = "sq-1";
    (restored.group.children[0] as core.AdvancedCondition).op = op;
    (restored.group.children[0] as core.AdvancedCondition).value = { preset: "recent_days", days: 17 };
    act(() => root.render(<YsAdvancedFilterPanel ref={ref} columns={columns} savedQueries={[restored]} onUpdateSavedQueries={onUpdateSavedQueries} onSearch={onSearch} />));
    act(() => ref.current!.restoreSavedQuery(restored));
    expect(build).not.toHaveBeenCalled();
    expect(onSearch).not.toHaveBeenCalled();
    expect(host.querySelector<HTMLInputElement>('[aria-label="最近天数"]')!.value).toBe("17");
    expect(host.querySelector<HTMLSelectElement>('[aria-label="相对日期"]')!.value).toBe("recent_days");
    expect([...host.querySelectorAll("select")].some(select => select.value === op)).toBe(true);
    act(() => ref.current!.openSaveDialog());
    const name = host.querySelector<HTMLInputElement>('input:not([type="number"])')!;
    act(() => { name.value = "持久化范围"; Simulate.change(name); });
    click("确定");
    const persisted: SavedQuery = JSON.parse(JSON.stringify(onUpdateSavedQueries.mock.lastCall![0].at(-1)));
    expect(persisted.id).not.toBe(restored.id);
    expect(persisted.group.children[0]).toMatchObject({ op, value: { preset: "recent_days", days: 17 } });
    act(() => root.render(<YsAdvancedFilterPanel key="reloaded" ref={ref} columns={columns} savedQueries={[persisted]} onSearch={onSearch} />));
    act(() => ref.current!.restoreSavedQuery(persisted));
    expect(host.querySelector<HTMLInputElement>('[aria-label="最近天数"]')!.value).toBe("17");
    expect(build).not.toHaveBeenCalled();
    vi.setSystemTime(new Date(2026, 11, 4));
    click("查询");
    expect(onSearch.mock.lastCall![0].toString()).toBe(op === "in_relative_date"
      ? '(createdAt >= "2026-11-18") and (createdAt < "2026-12-05")'
      : '(createdAt < "2026-11-18") or (createdAt >= "2026-12-05")');
    expect(build).toHaveBeenCalledTimes(1);
  });
  it.each(["in_relative_date", "not_in_relative_date"] as const)("recomputes saved quick queries from simple mode: %s", (op) => {
    const quickQuery: SavedQuery = JSON.parse(JSON.stringify(preset));
    (quickQuery.group.children[0] as core.AdvancedCondition).op = op;
    const onSearch = vi.fn();
    act(() => root.render(<YsFilterPanel showQuickQuery advancedColumns={columns} quickQueries={[quickQuery]} onSearch={onSearch} />));
    click("最近七天");
    expect(onSearch.mock.lastCall![0].toString()).toContain("2026-11-27");
    vi.setSystemTime(new Date(2026, 11, 4));
    click("最近七天");
    expect(onSearch.mock.lastCall![0].toString()).toContain("2026-11-28");
  });
  it("emits serializable presets and custom days without a shortcut dropdown", () => {
    const onChange = vi.fn();
    const render = (value: unknown) => act(() => root.render(<YsAdvancedValueEditor
      fieldType="date" op="in_relative_date" value={value} onChange={onChange} />));
    render({ preset: "recent_days", days: 7 });
    expect(host.querySelector('[aria-label="快捷天数"]')).toBeNull();
    const days = host.querySelector<HTMLInputElement>('[aria-label="最近天数"]')!;
    act(() => { days.value = "17"; Simulate.change(days); });
    expect(onChange).toHaveBeenLastCalledWith({ preset: "recent_days", days: 17 });
    const select = host.querySelector<HTMLSelectElement>('[aria-label="相对日期"]')!;
    act(() => { select.value = "this_month"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(onChange).toHaveBeenLastCalledWith({ preset: "this_month" });
    render({ preset: "this_month" });
    expect(host.querySelector('[aria-label="最近天数"]')).toBeNull();
  });
});
