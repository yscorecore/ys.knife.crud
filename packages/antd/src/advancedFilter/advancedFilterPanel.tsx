import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Button, Input, Modal, message } from "antd";
import {
  isConditionGroup,
  type AdvancedCondition,
  type AdvancedConditionGroup,
  type AdvancedConditionNode,
  type Column,
  type EnumOption,
  type FilterInfo,
} from "@ys-knife-crud/core";
import { useAdvancedFilter } from "@ys-knife-crud/react";
import { YsAdvancedConditionGroup } from "./advancedConditionGroup";
import { ADVANCED_FILTER_CONTEXT } from "./advancedFilterContext";
import type { AdvancedFilterContext, SavedQuery } from "./advancedFilterContext";
import "./advancedFilterPanel.css";

/** 单行条件的高度估算：控件 32px + 行间距 12px（antd 默认控件尺寸），仅用于换算 maxRows */
const ROW_HEIGHT = 44;
/** 条件区默认最多显示的行数，超出出现垂直滚动条 */
const DEFAULT_MAX_ROWS = 4;

export interface AdvancedFilterPanelProps {
  /** 可供查询的字段列表（通常直接传 Meta.columns）。
   *  showForDisplay === false 或 ignoreFilter === true 的列会从字段下拉中隐藏；
   *  声明了 enumOptionsSource 的列按 enum 渲染并按需加载选项。 */
  columns: Column[];
  /** 是否渲染内置「查询」按钮，默认 true */
  showSearch?: boolean;
  /** 是否渲染内置「重置」按钮，默认 true */
  showReset?: boolean;
  /** 查询按钮文案，默认 "查询" */
  searchButtonText?: string;
  /** 重置按钮文案，默认 "重置" */
  resetButtonText?: string;
  /** 是否渲染内置「保存」按钮，默认 true */
  showSaveQuery?: boolean;
  /** 条件区最大显示行数（约按「控件高度 + 行间距」换算），默认 4；
   *  超出后条件区内部出现垂直滚动条，底部查询/重置/保存按钮始终可见；
   *  传 null 或非正数表示不限制高度 */
  maxRows?: number | null;
  /** 已存查询列表；不传则用内部状态 */
  savedQueries?: SavedQuery[];
  /** 查询回调（替代 Vue 的 search 事件） */
  onSearch?: (filter: FilterInfo) => void;
  /** 重置回调（替代 Vue 的 reset 事件） */
  onReset?: () => void;
  /** 已存查询更新回调（替代 Vue 的 update:saved-queries 事件） */
  onUpdateSavedQueries?: (queries: SavedQuery[]) => void;
}

/** 暴露给父组件的方法（与 Vue 版 defineExpose 一致） */
export interface AdvancedFilterPanelHandle {
  readonly filter: FilterInfo;
  reset(): void;
  openSaveDialog(): void;
  /** Only restore the expression; no date resolution or search. */
  restoreSavedQuery(sq: SavedQuery): void;
  applySavedQuery(sq: SavedQuery): void;
  removeSavedQuery(id: string): void;
  readonly savedQueries: SavedQuery[];
}

/** 递归就地修改叶子节点的值；返回是否命中 */
function mutateLeafValue(
  group: AdvancedConditionGroup,
  id: string,
  value: unknown,
): boolean {
  for (const child of group.children) {
    if (isConditionGroup(child)) {
      if (mutateLeafValue(child, id, value)) return true;
    } else if (child.id === id) {
      child.value = value;
      return true;
    }
  }
  return false;
}

/**
 * YsAdvancedFilterPanel：高级查询面板（antd 版）。
 *
 * 使用 useAdvancedFilter 管理树形条件（任意深度 AND/OR 嵌套），
 * YsAdvancedConditionGroup 递归渲染；本组件负责顶层 context、enum 选项加载、
 * 查询/重置/保存以及已存查询的保存/应用/删除。
 */
export const YsAdvancedFilterPanel = forwardRef<
  AdvancedFilterPanelHandle,
  AdvancedFilterPanelProps
>(function YsAdvancedFilterPanel(props, ref) {
  const showSearch = props.showSearch ?? true;
  const showReset = props.showReset ?? true;
  const searchButtonText = props.searchButtonText ?? "查询";
  const resetButtonText = props.resetButtonText ?? "重置";
  const showSaveQuery = props.showSaveQuery ?? true;
  /** 条件区最大高度：默认 4 行，避免条件变多时不断挤占下方表格区域 */
  const maxRows = props.maxRows === undefined ? DEFAULT_MAX_ROWS : props.maxRows;
  const bodyMaxHeight = maxRows && maxRows > 0 ? maxRows * ROW_HEIGHT : undefined;

  const advApi = useAdvancedFilter({ columns: props.columns });
  const { rootGroup, fieldTypeOf, reset } = advApi;

  /* ---- enum 选项按需取用：字段被选中且类型为 enum 时同步取对应数据源并缓存 ---- */
  const [optionsMap, setOptionsMap] = useState<Record<string, EnumOption[]>>({});
  /** 数据源已改为纯同步，不再产生 loading 状态；保留空对象以维持 context 契约 */
  const [loadingMap] = useState<Record<string, boolean>>({});
  const optionsRef = useRef<Record<string, EnumOption[]>>({});

  /** 取选项并缓存（列上直接声明选项数组，已取过则跳过） */
  const ensureOptions = (propertyPath: string): void => {
    const src = props.columns.find((c) => c.propertyPath === propertyPath)?.enumOptionsSource;
    if (!src) return;
    if (optionsRef.current[propertyPath]) return;
    optionsRef.current = { ...optionsRef.current, [propertyPath]: src };
    setOptionsMap(optionsRef.current);
  };

  /** 递归遍历条件树，收集所有 enum 字段的 propertyPath */
  const collectEnumPaths = (group: AdvancedConditionGroup): string[] => {
    const paths = new Set<string>();
    const walk = (node: AdvancedConditionNode): void => {
      if (isConditionGroup(node)) {
        node.children.forEach(walk);
      } else if (fieldTypeOf(node.propertyPath) === "enum") {
        paths.add(node.propertyPath);
      }
    };
    group.children.forEach(walk);
    return [...paths];
  };

  useEffect(() => {
    for (const path of collectEnumPaths(rootGroup)) ensureOptions(path);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootGroup, fieldTypeOf]);

  /**
   * 更新叶子值。@ys-knife-crud/react 的 useAdvancedFilter 未暴露值 setter，
   * 这里就地写入叶子后借 setGroupCombinator 生成新的根对象，驱动重渲染与 filter 重算。
   */
  const updateValue = (id: string, value: unknown): void => {
    mutateLeafValue(rootGroup, id, value);
    advApi.setGroupCombinator(rootGroup.id, rootGroup.combinator);
  };

  /* ----------------------- 保存查询（预设） ----------------------- */
  const [internalSavedQueries, setInternalSavedQueries] = useState<SavedQuery[]>([]);
  const savedQueriesState = props.savedQueries ?? internalSavedQueries;

  const commitSavedQueries = (queries: SavedQuery[]): void => {
    setInternalSavedQueries(queries);
    props.onUpdateSavedQueries?.(queries);
  };

  const [saveDialogVisible, setSaveDialogVisible] = useState(false);
  const [saveQueryName, setSaveQueryName] = useState("");
  const [saveQueryDesc, setSaveQueryDesc] = useState("");
  const savedSeqRef = useRef(0);

  /** 递归检查条件树中是否存在未填值的叶子 */
  const hasInvalidConditions = (): boolean => {
    const walk = (group: AdvancedConditionGroup): boolean =>
      group.children.some((child) => {
        if (isConditionGroup(child)) return walk(child);
        return advApi.isConditionEmpty(child as AdvancedCondition);
      });
    return walk(rootGroup);
  };

  const openSaveDialog = (): void => {
    setSaveQueryName("");
    setSaveQueryDesc("");
    setSaveDialogVisible(true);
  };

  /** 确认保存：检查报红→提示；深拷贝当前 rootGroup 作为条件快照，加入列表 */
  const confirmSaveQuery = (): void => {
    const name = saveQueryName.trim();
    if (!name) return;
    if (hasInvalidConditions()) {
      message.warning("当前存在未填值的条件行（标红），保存的预设可能不完整");
    }
    const snapshot = JSON.parse(JSON.stringify(rootGroup)) as AdvancedConditionGroup;
    let id: string;
    do { id = `sq-${++savedSeqRef.current}`; } while (savedQueriesState.some((query) => query.id === id));
    const newQuery: SavedQuery = {
      id,
      name,
      description: saveQueryDesc.trim(),
      group: snapshot,
    };
    commitSavedQueries([...savedQueriesState, newQuery]);
    setSaveDialogVisible(false);
  };

  /** 应用后待触发的查询（React 需等重新渲染拿到新 filter 后再 emit） */
  const pendingSearchRef = useRef(false);
  const [searchToken, setSearchToken] = useState(0);

  /** 仅回显条件表达式；日期在显式查询时计算。 */
  const restoreSavedQuery = (sq: SavedQuery): void => {
    advApi.restoreGroup(sq.group);
  };

  /** 快速查询：回显并按点击时的日期执行查询。 */
  const applySavedQuery = (sq: SavedQuery): void => {
    restoreSavedQuery(sq);
    pendingSearchRef.current = true;
    setSearchToken((n) => n + 1);
  };

  useEffect(() => {
    if (!pendingSearchRef.current) return;
    pendingSearchRef.current = false;
    props.onSearch?.(advApi.buildFilter());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchToken]);

  /** 删除已存查询 */
  const removeSavedQuery = (id: string): void => {
    commitSavedQueries(savedQueriesState.filter((sq) => sq.id !== id));
  };

  const onSearch = (): void => props.onSearch?.(advApi.buildFilter());

  const onReset = (): void => {
    reset();
    props.onReset?.();
  };

  useImperativeHandle(
    ref,
    () => ({
      get filter() {
        return advApi.buildFilter();
      },
      reset: onReset,
      openSaveDialog,
      restoreSavedQuery,
      applySavedQuery,
      removeSavedQuery,
      get savedQueries() {
        return savedQueriesState;
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savedQueriesState, rootGroup, props.columns],
  );

  const contextValue: AdvancedFilterContext = {
    // showForDisplay === false / ignoreFilter === true 的列不进入字段下拉
    columns: advApi.queryableColumns,
    optionsMap,
    loadingMap,
    api: advApi,
    updateValue,
  };

  return (
    <ADVANCED_FILTER_CONTEXT.Provider value={contextValue}>
      <div
        className="yk-advanced-filter"
        onKeyDown={(e) => {
          if (e.key === "Enter") onSearch();
        }}
      >
        <div
          className="yk-advanced-filter__body"
          style={bodyMaxHeight ? { maxHeight: bodyMaxHeight } : undefined}
        >
          <YsAdvancedConditionGroup group={rootGroup} level={0} />
        </div>

        {(showSearch || showReset || showSaveQuery) && (
          <div className="yk-advanced-filter__actions">
            {showSearch && (
              <Button type="primary" onClick={onSearch}>
                {searchButtonText}
              </Button>
            )}
            {showReset && <Button onClick={onReset}>{resetButtonText}</Button>}
            {showSaveQuery && <Button onClick={openSaveDialog}>保存</Button>}
          </div>
        )}

        <Modal
          open={saveDialogVisible}
          title="保存查询"
          width={440}
          onCancel={() => setSaveDialogVisible(false)}
          onOk={confirmSaveQuery}
          okText="确定"
          cancelText="取消"
          okButtonProps={{ disabled: !saveQueryName.trim() }}
        >
          <div className="yk-advanced-filter__form-item">
            <label className="yk-advanced-filter__form-label">名称</label>
            <Input
              value={saveQueryName}
              onChange={(e) => setSaveQueryName(e.target.value)}
              placeholder="请输入查询名称"
              maxLength={50}
              showCount
              onPressEnter={confirmSaveQuery}
            />
          </div>
          <div className="yk-advanced-filter__form-item">
            <label className="yk-advanced-filter__form-label">描述</label>
            <Input.TextArea
              value={saveQueryDesc}
              onChange={(e) => setSaveQueryDesc(e.target.value)}
              rows={2}
              placeholder="可选，描述此查询的用途（hover 标签时显示）"
              maxLength={200}
              showCount
            />
          </div>
        </Modal>
      </div>
    </ADVANCED_FILTER_CONTEXT.Provider>
  );
});
