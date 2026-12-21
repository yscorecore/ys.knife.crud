import { buildRelativeDateFilter, isRelativeDateOperator, isRelativeDateValue } from "@ys-knife-crud/core";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { Button, Modal, Tag, Tooltip, message } from "antd";
import { useLatest } from "@ys-knife-crud/react";
import {
  // con / filter / FilterInfo 等必须与 core 取自同一份 ys.knife.query.js：
  // antd 产物曾把该库打成副本，混用两份实例会让 Constant 的 instanceof 判定失败，
  // 被包成 Expression 后 toString 抛 Cannot convert object to primitive value。
  con,
  FilterInfo,
  Operator,
  emptyFilter,
  filter as filterFn,
  inferColumnFieldType,
  isConditionGroup,
  isMultiValueOperator,
  isNullOperator,
  isRangeOperator,
  type AdvancedCondition,
  type AdvancedConditionGroup,
  type AdvancedConditionNode,
  type AdvancedFieldType,
  type Column,
} from "@ys-knife-crud/core";
import { YsAdvancedFilterPanel } from "../advancedFilter/advancedFilterPanel";
import type { AdvancedFilterPanelHandle } from "../advancedFilter/advancedFilterPanel";
import type { SavedQuery } from "../advancedFilter/advancedFilterContext";
import { YsRootFilterPanel } from "./rootFilterPanel";
import type { RootFilterPanelHandle } from "./rootFilterPanel";
import "./filterPanel.css";

/* --------------------- 按 group 现算 FilterInfo（点击快速查询标签时用） --------------------- */
/* SavedQuery 只保存条件对象 group，FilterInfo 不参与持久化（类实例经 JSON 往返会丢失
   toString / isEmpty）。antd 版没有可独立驱动的 useAdvancedFilter 实例（React hook 只暴露
   状态只读视图），这里复用与 @ys-knife-crud/react 相同的纯聚合规则完成换算。 */

function makeFieldTypeOf(
  columns: Column[],
): (propertyPath: string) => AdvancedFieldType {
  const map = new Map<string, AdvancedFieldType>();
  for (const col of columns) {
    map.set(col.propertyPath, inferColumnFieldType(col));
  }
  return (propertyPath: string) => map.get(propertyPath) ?? "string";
}

function isConditionValueEmpty(
  row: AdvancedCondition,
  fieldTypeOf: (propertyPath: string) => AdvancedFieldType,
): boolean {
  if (isNullOperator(row.op)) return false;
  const type = fieldTypeOf(row.propertyPath);
  const v = row.value;
  if (isRelativeDateOperator(row.op)) return type !== "date" || !isRelativeDateValue(v);
  if (isRangeOperator(row.op)) {
    if (!Array.isArray(v) || v.length !== 2) return true;
    return (
      v[0] === null ||
      v[0] === undefined ||
      v[0] === "" ||
      v[1] === null ||
      v[1] === undefined ||
      v[1] === ""
    );
  }
  if (isMultiValueOperator(row.op)) return !Array.isArray(v) || v.length === 0;
  if (type === "boolean" || type === "number" || type === "date") {
    return v === null || v === undefined || v === "";
  }
  return v === null || v === undefined || (typeof v === "string" && v.trim() === "");
}

function buildConditionFilter(
  row: AdvancedCondition,
  fieldTypeOf: (propertyPath: string) => AdvancedFieldType,
  now: Date,
): FilterInfo | null {
  if (isRelativeDateOperator(row.op)) {
    if (fieldTypeOf(row.propertyPath) !== "date") return null;
    return buildRelativeDateFilter(row.propertyPath, row.value, now, row.op === "not_in_relative_date") as unknown as FilterInfo | null;
  }
  if (isConditionValueEmpty(row, fieldTypeOf)) return null;
  if (row.op === "is_null") {
    const type = fieldTypeOf(row.propertyPath);
    if (type === "string") {
      return FilterInfo.createOr(
        filterFn(row.propertyPath, Operator.Equals, con(null)) as unknown as FilterInfo,
        filterFn(row.propertyPath, Operator.Equals, con("")) as unknown as FilterInfo,
      ) as unknown as FilterInfo;
    }
    if (type === "array") {
      return FilterInfo.createOr(
        filterFn(row.propertyPath, Operator.Equals, con(null)) as unknown as FilterInfo,
        filterFn(`${row.propertyPath}.count`, Operator.Equals, con(0)) as unknown as FilterInfo,
      ) as unknown as FilterInfo;
    }
    return filterFn(
      row.propertyPath,
      Operator.Equals,
      con(null),
    ) as unknown as FilterInfo;
  }
  if (row.op === "is_not_null") {
    const type = fieldTypeOf(row.propertyPath);
    if (type === "string") {
      return FilterInfo.createAnd(
        filterFn(row.propertyPath, Operator.NotEquals, con(null)) as unknown as FilterInfo,
        filterFn(row.propertyPath, Operator.NotEquals, con("")) as unknown as FilterInfo,
      ) as unknown as FilterInfo;
    }
    if (type === "array") {
      return FilterInfo.createAnd(
        filterFn(row.propertyPath, Operator.NotEquals, con(null)) as unknown as FilterInfo,
        filterFn(`${row.propertyPath}.count`, Operator.GreaterThan, con(0)) as unknown as FilterInfo,
      ) as unknown as FilterInfo;
    }
    return filterFn(
      row.propertyPath,
      Operator.NotEquals,
      con(null),
    ) as unknown as FilterInfo;
  }
  return filterFn(
    row.propertyPath,
    row.op as Operator,
    con(row.value as unknown as (string | null)[]),
  ) as unknown as FilterInfo;
}

function buildNodeFilter(
  node: AdvancedConditionNode,
  fieldTypeOf: (propertyPath: string) => AdvancedFieldType,
  now: Date,
): FilterInfo | null {
  if (isConditionGroup(node)) {
    const items = node.children
      .map((child) => buildNodeFilter(child, fieldTypeOf, now))
      .filter((f): f is FilterInfo => f !== null);
    if (items.length === 0) return null;
    if (items.length === 1) return items[0] as FilterInfo;
    if (node.combinator === "or") {
      return FilterInfo.createOr(...(items as unknown as FilterInfo[])) as unknown as FilterInfo;
    }
    return FilterInfo.createAnd(...(items as unknown as FilterInfo[])) as unknown as FilterInfo;
  }
  return buildConditionFilter(node, fieldTypeOf, now);
}

function recomputeFilterInfo(
  group: AdvancedConditionGroup,
  columns: Column[],
): FilterInfo {
  const fieldTypeOf = makeFieldTypeOf(columns);
  const result = buildNodeFilter(group, fieldTypeOf, new Date());
  return (result ?? emptyFilter()) as unknown as FilterInfo;
}

/* -------------------------------- 组件 props -------------------------------- */
export interface FilterPanelProps {
  /** 是否渲染内置「查询」按钮，默认 true */
  showSearch?: boolean;
  /** 是否渲染内置「重置」按钮，默认 true */
  showReset?: boolean;
  /**
   * 是否显示各查询条件的 label，默认 true。
   * 为 false 时面板内所有 YsFilterItemLayout 都不渲染 label；
   * 单个 item 显式传 showLabel 时以自身设置为准。
   */
  showLabel?: boolean;
  /** 查询按钮文案，默认 "查询" */
  searchButtonText?: string;
  /** 重置按钮文案，默认 "重置" */
  resetButtonText?: string;
  /** 是否启用高级查询切换 */
  enableAdvancedFilter?: boolean;
  /** 高级查询模式所需的字段列表。声明了 enumOptionsSource 的列按 enum 渲染。 */
  advancedColumns?: Column[];
  /** 是否在简单模式下显示快速查询标签，默认 false */
  showQuickQuery?: boolean;
  /** 快速查询列表（替代 v-model:quick-queries） */
  quickQueries?: SavedQuery[];
  /** 异步加载快速查询列表（读）：返回 null 视为「本次无结果」（请求被取消 / 无数据），
   *  保持现有列表不变；signal 在卸载时 abort，可用于取消未完成的请求 */
  loadQuickQueryFun?: (signal?: AbortSignal) => Promise<SavedQuery[] | null>;
  /** 异步保存快速查询（写）：每次新增或删除后全量覆盖保存 */
  saveQuickQueryFun?: (queries: SavedQuery[]) => Promise<void | SavedQuery[]>;
  /** 单行模式 */
  singleLine?: boolean;
  /**
   * 简单查询模式下，控件值变化是否立即触发查询（无需点「查询」按钮），默认 false。
   * - 文本 / 多文本输入做 500ms 去抖（值稳定后才查），其余控件（日期、下拉、区间、布尔等）立即查
   * - 「查询」按钮与回车仍然可用；重置只触发一次 onReset，不会重复查询
   * - 高级查询模式不受影响；挂载期（子项注册、默认值初始化）不会触发查询
   */
  searchOnChange?: boolean;
  /** 默认插槽（filter items） */
  children?: ReactNode;
  /** 查询回调（替代 search 事件） */
  onSearch?: (filter: FilterInfo) => void;
  /** 重置回调（替代 reset 事件）：携带重置后（子项已恢复默认值）的聚合条件，
   *  例如日期项配了默认区间时，重置后仍应带上该区间查询 */
  onReset?: (filter: FilterInfo) => void;
  /** 快速查询更新回调（替代 update:quick-queries 事件） */
  onUpdateQuickQueries?: (queries: SavedQuery[]) => void;
}

export type FilterPanelMode = "simple" | "advanced";

export interface FilterPanelHandle {
  readonly filter: FilterInfo;
  readonly mode: FilterPanelMode;
  reset(): void;
}

/**
 * YsFilterPanel：查询面板（antd 版）。
 *
 * - 子 YsFilterItem 经内置 YsRootFilterPanel 自动注册并 AND 聚合
 * - 内置「查询」「重置」按钮、回车查询、高级查询切换
 * - showQuickQuery 时显示快速查询标签（与高级面板的已存查询共享）
 * - singleLine 单行折叠：用 ref + ResizeObserver 测量并隐藏放不下的 item
 *   （隐藏项不清值，条件仍参与聚合）
 */
export const YsFilterPanel = forwardRef<FilterPanelHandle, FilterPanelProps>(
  function YsFilterPanel(props, ref) {
    const showSearch = props.showSearch ?? true;
    const showReset = props.showReset ?? true;
    const searchButtonText = props.searchButtonText ?? "查询";
    const resetButtonText = props.resetButtonText ?? "重置";
    const enableAdvancedFilter = props.enableAdvancedFilter ?? false;
    const advancedColumns = props.advancedColumns ?? [];
    const showQuickQuery = props.showQuickQuery ?? false;
    const singleLine = props.singleLine ?? false;
    const searchOnChange = props.searchOnChange ?? false;

    const rootRef = useRef<RootFilterPanelHandle | null>(null);
    const advancedRef = useRef<AdvancedFilterPanelHandle | null>(null);

    const [mode, setMode] = useState<FilterPanelMode>("simple");
    const [collapsed, setCollapsed] = useState(true);
    const [hiddenCount, setHiddenCount] = useState(0);
    const itemsEl = useRef<HTMLDivElement | null>(null);

    const [internalQuickQueries, setInternalQuickQueries] = useState<SavedQuery[]>([]);
    const quickQueriesState: SavedQuery[] =
      props.quickQueries ?? internalQuickQueries;

    const currentFilter = (): FilterInfo => {
      if (mode === "advanced") {
        return advancedRef.current?.filter ?? (emptyFilter() as unknown as FilterInfo);
      }
      return rootRef.current?.filter ?? (emptyFilter() as unknown as FilterInfo);
    };

    const doSearch = (): void => {
      const f = currentFilter();
      lastEmittedRef.current = String(f);
      props.onSearch?.(f);
    };

    /* ---- searchOnChange：控件变化立即查询 ---- */
    /** 上次已发出的条件快照（toString）：避免同一条件重复触发查询 */
    const lastEmittedRef = useRef("");
    /** 挂载完成前不自动查询：子项注册、默认值初始化不算「控件变化」 */
    const readyRef = useRef(false);
    /** 重置进行中：抑制自动查询（onReset 本身已通知外部查询） */
    const resettingRef = useRef(false);

    useEffect(() => {
      // setTimeout(0) 让挂载期的注册与默认值提交全部沉淀后再开放自动查询
      const timer = setTimeout(() => {
        readyRef.current = true;
        // 初始条件（子项默认值）记为已发出，避免首次控件变化被误判为重复
        lastEmittedRef.current = String(currentFilter());
      }, 0);
      return () => clearTimeout(timer);
      // currentFilter 现读最新注册表，无需列入依赖
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /** 子项值变化（root 的 notify 回调）→ 按需自动查询 */
    const handleItemsChange = (): void => {
      if (!searchOnChange || mode !== "simple" || !readyRef.current || resettingRef.current) {
        return;
      }
      const f = currentFilter();
      const key = String(f);
      if (key === lastEmittedRef.current) return;
      lastEmittedRef.current = key;
      props.onSearch?.(f);
    };

    /** 重置后是否待回调 onReset：子项 reset 是异步 state，需等提交后再取聚合结果 */
    const pendingResetRef = useRef(false);
    const [resetToken, setResetToken] = useState(0);

    const emitReset = (): void => {
      pendingResetRef.current = true;
      setResetToken((n) => n + 1);
    };

    const doReset = (): void => {
      resettingRef.current = true;
      if (mode === "advanced") advancedRef.current?.reset();
      else rootRef.current?.reset();
      emitReset();
    };

    useImperativeHandle(
      ref,
      () => ({
        get filter() {
          return currentFilter();
        },
        get mode() {
          return mode;
        },
        reset: doReset,
      }),
      [mode],
    );

    /* ---------------- 快速查询：加载 / 保存 / 删除 ---------------- */
    /** 最新 props 快照：异步与挂载期回调读取，避免闭包停留在首次渲染的函数 */
    const latestProps = useLatest(props);

    // 重置回调延后到子项状态提交之后：此时读到的聚合条件已是「恢复默认值后」的条件
    useEffect(() => {
      if (!pendingResetRef.current) return;
      pendingResetRef.current = false;
      const f = currentFilter();
      // 重置后的条件记为已发出，避免子项延迟 notify 造成重复查询
      lastEmittedRef.current = String(f);
      resettingRef.current = false;
      latestProps.current.onReset?.(f);
      // currentFilter 读取的是已提交的子项状态，无需列入依赖
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resetToken]);

    const commitQuickQueries = (queries: SavedQuery[]): void => {
      setInternalQuickQueries(queries);
      latestProps.current.onUpdateQuickQueries?.(queries);
    };

    /**
     * 高级面板 saved-queries 更新（新增或删除）→ 全量调用 saveQuickQueryFun 持久化 → 写入列表。
     * 读（loadQuickQueryFun）/ 写（saveQuickQueryFun）都以完整列表为单位，无需再做增删 diff。
     */
    const onSavedQueriesUpdate = async (queries: SavedQuery[]): Promise<void> => {
      let next = queries;
      const save = latestProps.current.saveQuickQueryFun;
      if (save) {
        try {
          const saved = await save(queries);
          // 返回值若是列表则替换（如后端回写真实 id）；失败仍保留本地列表
          if (Array.isArray(saved)) next = saved;
        } catch {
          message.error("保存快速查询失败");
        }
      }
      commitQuickQueries(next);
    };

    // 挂载时自动加载已存查询；回填只接收条件对象（group），FilterInfo 点击标签时现算。
    // 经 latestProps.current 取最新函数（避免拿到首次渲染的旧值）；
    // loadQuickQueryFun 换引用不触发重载——需要时请给组件换 key 强制重建。
    useEffect(() => {
      const load = latestProps.current.loadQuickQueryFun;
      if (!load) return;
      const controller = new AbortController();
      let cancelled = false;
      load(controller.signal)
        .then((loaded) => {
          // 返回 null（请求被取消 / 无数据）或已卸载：忽略，保持现有列表
          if (cancelled || loaded == null) return;
          commitQuickQueries(loaded);
        })
        .catch(() => {
          if (!cancelled) message.error("加载快速查询失败");
        });
      return () => {
        cancelled = true;
        // 中止未完成的加载请求，避免卸载后回填
        controller.abort();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const applyQuickQuery = (sq: SavedQuery): void => {
      if (mode === "advanced") {
        advancedRef.current?.applySavedQuery(sq);
      } else {
        // 每次点击都按 group 现算 FilterInfo，不信任回填数据里的序列化快照
        props.onSearch?.(recomputeFilterInfo(sq.group, advancedColumns));
      }
    };

    const removeQuickQuery = (id: string): void => {
      const target = quickQueriesState.find((sq) => sq.id === id);
      const name = target?.name ?? "该查询";
      Modal.confirm({
        title: "删除确认",
        content: `确定要删除快速查询「${name}」吗？`,
        okText: "删除",
        cancelText: "取消",
        okButtonProps: { danger: true },
        onOk: () => {
          void onSavedQueriesUpdate(quickQueriesState.filter((sq) => sq.id !== id));
        },
      });
    };

    /* ---------------- 单行模式折叠/展开与溢出测量 ---------------- */
    const measureAndHide = (): void => {
      const container = itemsEl.current;
      if (!container) return;

      for (const child of Array.from(container.children)) {
        (child as HTMLElement).style.display = "";
      }

      if (!singleLine || !collapsed) {
        setHiddenCount(0);
        container.style.maxWidth = "";
        return;
      }

      const actionsEl = container.nextElementSibling as HTMLElement | null;
      const actionsWidth = actionsEl ? actionsEl.offsetWidth : 0;
      const gap = 16;
      container.style.maxWidth = `calc(100% - ${actionsWidth + gap}px)`;
      const available = container.clientWidth;
      let accumulated = 0;
      let hidden = 0;

      for (const child of Array.from(container.children)) {
        const el = child as HTMLElement;
        const w = el.offsetWidth;
        if (accumulated > 0 && accumulated + w + gap > available) {
          el.style.display = "none";
          hidden++;
        } else {
          accumulated += w + gap;
        }
      }
      setHiddenCount(hidden);
    };

    useEffect(() => {
      measureAndHide();
      const container = itemsEl.current;
      if (!container) return;
      const observer = new ResizeObserver(() => measureAndHide());
      observer.observe(container);
      return () => observer.disconnect();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [singleLine, collapsed, mode]);

    const toggleCollapse = (): void => setCollapsed((v) => !v);

    const searchIcon = collapsed ? (
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="6 9 12 15 18 9" />
        <polyline points="6 14 12 20 18 14" />
      </svg>
    ) : (
      <svg
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polyline points="18 15 12 9 6 15" />
        <polyline points="18 10 12 4 6 10" />
      </svg>
    );

    return (
      <div
        className={[
          "yk-filter-panel",
          singleLine ? "is-single-line" : "",
          singleLine && collapsed ? "is-collapsed" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onKeyDown={(e) => {
          if (e.key === "Enter" && mode === "simple") doSearch();
        }}
      >
        {mode === "simple" ? (
          <>
            {singleLine && (
              <Button
                type="text"
                className="yk-filter-panel__toggle"
                aria-label={collapsed ? "展开更多条件" : "折叠"}
                title={
                  collapsed
                    ? hiddenCount
                      ? `展开（${hiddenCount} 个条件被隐藏）`
                      : "展开"
                    : "折叠"
                }
                onClick={toggleCollapse}
              >
                {searchIcon}
              </Button>
            )}

            <div className="yk-filter-panel__items" ref={itemsEl}>
              <YsRootFilterPanel
                ref={rootRef}
                searchOnChange={searchOnChange}
                showLabel={props.showLabel !== false}
                onItemsChange={handleItemsChange}
              >
                {props.children}
              </YsRootFilterPanel>
            </div>

            {(showSearch || showReset || enableAdvancedFilter) && (
              <div className="yk-filter-panel__actions">
                {showSearch && (
                  <Button type="primary" onClick={doSearch}>
                    {searchButtonText}
                  </Button>
                )}
                {showReset && <Button onClick={doReset}>{resetButtonText}</Button>}
                {enableAdvancedFilter && !(singleLine && collapsed) && (
                  <Button type="link" onClick={() => setMode("advanced")}>
                    高级查询
                  </Button>
                )}
              </div>
            )}

            {showQuickQuery && quickQueriesState.length > 0 && (
              <div className="yk-filter-panel__saved">
                <span className="yk-filter-panel__saved-label">快速查询：</span>
                {quickQueriesState.map((sq) => (
                  <Tooltip key={sq.id} title={sq.description || undefined}>
                    <Button size="small" onClick={() => applyQuickQuery(sq)}>
                      {sq.name}
                    </Button>
                  </Tooltip>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="yk-filter-panel__mode-bar">
              <Button type="link" onClick={() => setMode("simple")}>
                &larr; 简单查询
              </Button>
            </div>

            <YsAdvancedFilterPanel
              ref={advancedRef}
              columns={advancedColumns}
              savedQueries={quickQueriesState}
              onSearch={(f) => props.onSearch?.(f)}
              onReset={emitReset}
              onUpdateSavedQueries={onSavedQueriesUpdate}
            />

            {quickQueriesState.length > 0 && (
              <div className="yk-filter-panel__saved">
                <span className="yk-filter-panel__saved-label">已存查询：</span>
                {quickQueriesState.map((sq) => (
                  <Tooltip key={sq.id} title={sq.description || undefined}>
                    <Tag
                      className="yk-filter-panel__saved-tag"
                      closable
                      onClick={() => applyQuickQuery(sq)}
                      onClose={() => removeQuickQuery(sq.id)}
                    >
                      {sq.name}
                    </Tag>
                  </Tooltip>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    );
  },
);
