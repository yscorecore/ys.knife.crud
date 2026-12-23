import { buildRelativeDateFilter, isRelativeDateOperator, isRelativeDateValue } from "@ys-knife-crud/core";
import { useCallback, useMemo, useRef, useState } from "react";
import { FilterInfo, Operator, con, emptyFilter, filter as filterFn } from "@ys-knife-crud/core";
import type { FilterInfo as FilterInfoType } from "@ys-knife-crud/core";
import type {
  AdvancedCombinator,
  AdvancedCondition,
  AdvancedConditionGroup,
  AdvancedConditionNode,
  AdvancedFieldType,
  AdvancedOperator,
  Column,
} from "@ys-knife-crud/core";
import {
  FIELD_TYPE_OPERATORS,
  defaultOperatorForType,
  inferColumnFieldType,
  isConditionGroup as coreIsConditionGroup,
  isMultiValueOperator,
  isNullOperator,
  isRangeOperator,
} from "@ys-knife-crud/core";

/**
 * 高级查询面板逻辑：UI 库无关（与 Vue 版 useAdvancedFilter 对应）。
 * 条件树形结构管理 + 递归聚合 FilterInfo。所有修改以不可变方式生成新树，
 * 以驱动 React 重渲染。
 */
export interface AdvancedFilterProps {
  /** 可供选择的字段列表（通常直接传 Meta.columns）。
   *  showForDisplay === false 或 ignoreFilter === true 的列会从字段下拉中隐藏；
   *  声明了 enumOptionsSource 的列在高级查询中按 enum 渲染。 */
  readonly columns: readonly Column[];
}

/** 区间值（Between/NotBetween）；元素可为 null 表示该端未填 */
export type AdvancedRangeValue = [unknown, unknown] | null;

export interface UseAdvancedFilterResult {
  rootGroup: AdvancedConditionGroup;
  /** 字段下拉可见的列：忽略 showForDisplay === false 与 ignoreFilter === true（缺省视为可查询） */
  queryableColumns: Column[];
  fieldTypeOf: (propertyPath: string) => AdvancedFieldType;
  operatorsOf: (propertyPath: string) => AdvancedOperator[];
  addLeaf: (parentId: string, index?: number) => void;
  addNestedGroup: (parentId: string, index?: number) => void;
  removeNode: (id: string) => void;
  changeField: (id: string, propertyPath: string) => void;
  changeOperator: (id: string, op: AdvancedOperator) => void;
  setGroupCombinator: (groupId: string, comb: AdvancedCombinator) => void;
  isConditionEmpty: (row: AdvancedCondition) => boolean;
  isConditionGroup: (node: AdvancedConditionNode) => node is AdvancedConditionGroup;
  readonly filter: FilterInfoType;
  buildFilter: () => FilterInfoType;
  /** 整体替换条件树（内部深拷贝后 setState），供恢复已存查询等场景使用 */
  restoreGroup: (group: AdvancedConditionGroup) => void;
  reset: () => void;
}

/** 日期条件值是否可解析（条件值按 ISO 串存储）；坏值视为未填，避免非法日期进入查询 */
function isValidDateText(v: unknown): boolean {
  if (typeof v !== "string") return false;
  const text = v.trim();
  return text !== "" && !Number.isNaN(new Date(text).getTime());
}

/** 更新某个 group 节点（不可变，未命中返回原树） */
function updateGroup(
  root: AdvancedConditionGroup,
  groupId: string,
  updater: (group: AdvancedConditionGroup) => AdvancedConditionGroup,
): AdvancedConditionGroup {
  if (root.id === groupId) return updater(root);
  let changed = false;
  const children = root.children.map((child) => {
    if (coreIsConditionGroup(child)) {
      const next = updateGroup(child, groupId, updater);
      if (next !== child) changed = true;
      return next;
    }
    return child;
  });
  return changed ? { ...root, children } : root;
}

/** 更新某个 leaf 节点（不可变，未命中返回原树；命中第一个后不再匹配其它分支） */
function updateLeaf(
  root: AdvancedConditionGroup,
  leafId: string,
  updater: (leaf: AdvancedCondition) => AdvancedCondition,
): AdvancedConditionGroup {
  let done = false;
  function walk(node: AdvancedConditionGroup): AdvancedConditionGroup {
    let changed = false;
    const children = node.children.map((child) => {
      // ID 理论上全局唯一；若历史数据里仍有重复，只更新第一个命中项，
      // 避免「改一行连带改掉另一行」
      if (done) return child;
      if (coreIsConditionGroup(child)) {
        const next = walk(child);
        if (next !== child) changed = true;
        return next;
      }
      if (child.id === leafId) {
        done = true;
        changed = true;
        return updater(child);
      }
      return child;
    });
    return changed ? { ...node, children } : node;
  }
  return walk(root);
}

/**
 * 递归重排 group 及其后代 ID：恢复已存查询时使用。
 *
 * 快照里的 ID 由保存时那一次挂载的自增序号生成，与当前实例的 seq 无关；
 * 若原样沿用，之后 newLeaf/newGroup 生成的 ID 会与恢复出来的旧 ID 相撞，
 * 导致 updateLeaf 命中多行、React key 重复（表现为「改一行影响另一行」）。
 * 因此恢复时一律重新生成 ID，根节点保留 "root"。
 */
function remapGroup(
  group: AdvancedConditionGroup,
  nextId: (prefix: "leaf" | "grp") => string,
): AdvancedConditionGroup {
  return {
    ...group,
    id: nextId("grp"),
    children: group.children.map((child) =>
      coreIsConditionGroup(child)
        ? remapGroup(child, nextId)
        : { ...child, id: nextId("leaf") },
    ),
  };
}

/** 删除节点（不可变） */
function removeFromTree(
  root: AdvancedConditionGroup,
  nodeId: string,
): { group: AdvancedConditionGroup; removed: boolean } {
  let removed = false;
  const children: AdvancedConditionNode[] = [];
  for (const child of root.children) {
    if (child.id === nodeId) {
      removed = true;
      continue;
    }
    if (coreIsConditionGroup(child)) {
      const r = removeFromTree(child, nodeId);
      if (r.removed) removed = true;
      children.push(r.group);
    } else {
      children.push(child);
    }
  }
  return removed ? { group: { ...root, children }, removed } : { group: root, removed };
}

export function useAdvancedFilter(props: AdvancedFilterProps): UseAdvancedFilterResult {
  const seq = useRef(0);
  function nextId(prefix: "leaf" | "grp"): string {
    return `adv-${prefix}-${++seq.current}`;
  }

  /** propertyPath → 字段类型（enum 由列自身的 enumOptionsSource 决定）。
   *  基于全量列：已存预设引用后来被隐藏的字段时，仍能正确解析其类型。 */
  const fieldTypeMap = useMemo(() => {
    const map = new Map<string, AdvancedFieldType>();
    for (const col of props.columns) {
      map.set(col.propertyPath, inferColumnFieldType(col));
    }
    return map;
  }, [props.columns]);

  /** 字段下拉可见的列：忽略 showForDisplay === false 与 ignoreFilter === true（缺省视为可查询） */
  const queryableColumns = useMemo(
    () => props.columns.filter((c) => c.showForDisplay !== false && c.ignoreFilter !== true),
    [props.columns],
  );

  const fieldTypeOf = useCallback(
    (propertyPath: string): AdvancedFieldType => fieldTypeMap.get(propertyPath) ?? "string",
    [fieldTypeMap],
  );

  const operatorsOf = useCallback(
    (propertyPath: string): AdvancedOperator[] =>
      FIELD_TYPE_OPERATORS[fieldTypeOf(propertyPath)],
    [fieldTypeOf],
  );

  /** 按字段类型 + 操作符生成初始空值 */
  function emptyValue(type: AdvancedFieldType, op: AdvancedOperator): unknown {
    if (isNullOperator(op)) return null;
    if (isRelativeDateOperator(op)) return { preset: "recent_days", days: 7 };
    if (isRangeOperator(op)) return [null, null];
    if (isMultiValueOperator(op)) return [];
    void type;
    return null;
  }

  /** 工厂：新建一行空叶子（默认选第一个可见字段 + 该类型默认操作符） */
  function newLeaf(): AdvancedCondition {
    const first = queryableColumns[0];
    const propertyPath = first?.propertyPath ?? "";
    const type = first ? fieldTypeOf(propertyPath) : "string";
    const op = defaultOperatorForType(type);
    return { id: nextId("leaf"), propertyPath, op, value: emptyValue(type, op) };
  }

  /** 工厂：新建一个嵌套 group（默认 AND + 1 个空叶子） */
  function newGroup(combinator: AdvancedCombinator = "and"): AdvancedConditionGroup {
    return { id: nextId("grp"), combinator, children: [newLeaf()] };
  }

  const [rootGroup, setRootGroup] = useState<AdvancedConditionGroup>(() => ({
    id: "root",
    combinator: "and",
    children: [newLeaf()],
  }));

  const addLeaf = useCallback((parentId: string, index?: number): void => {
    setRootGroup((prev) =>
      updateGroup(prev, parentId, (group) => {
        const leaf = newLeaf();
        const children = [...group.children];
        if (typeof index === "number") children.splice(index, 0, leaf);
        else children.push(leaf);
        return { ...group, children };
      }),
    );
  }, [props.columns]);

  /**
   * 在指定 group 内追加嵌套 group；新子组 combinator 与父组相反。
   */
  const addNestedGroup = useCallback((parentId: string, index?: number): void => {
    setRootGroup((prev) =>
      updateGroup(prev, parentId, (group) => {
        const childCombinator: AdvancedCombinator = group.combinator === "and" ? "or" : "and";
        const sub = newGroup(childCombinator);
        const children = [...group.children];
        if (typeof index === "number") children.splice(index, 0, sub);
        else children.push(sub);
        return { ...group, children };
      }),
    );
  }, [props.columns]);

  const removeNode = useCallback((id: string): void => {
    setRootGroup((prev) => {
      if (id === prev.id) return prev;
      return removeFromTree(prev, id).group;
    });
  }, []);

  const changeField = useCallback(
    (id: string, propertyPath: string): void => {
      const type = fieldTypeOf(propertyPath);
      setRootGroup((prev) =>
        updateLeaf(prev, id, (leaf) => {
          const op = defaultOperatorForType(type);
          return { ...leaf, propertyPath, op, value: emptyValue(type, op) };
        }),
      );
    },
    [fieldTypeOf],
  );

  const changeOperator = useCallback(
    (id: string, op: AdvancedOperator): void => {
      setRootGroup((prev) =>
        updateLeaf(prev, id, (leaf) => ({
          ...leaf,
          op,
          value: emptyValue(fieldTypeOf(leaf.propertyPath), op),
        })),
      );
    },
    [fieldTypeOf],
  );

  const setGroupCombinator = useCallback(
    (groupId: string, comb: AdvancedCombinator): void => {
      setRootGroup((prev) =>
        updateGroup(prev, groupId, (group) => ({ ...group, combinator: comb })),
      );
    },
    [],
  );

  /** 判断单行 leaf 是否未填有效值 */
  const isConditionEmpty = useCallback(
    (row: AdvancedCondition): boolean => {
      const type = fieldTypeOf(row.propertyPath);
      const v = row.value;
      if (type === "select") {
        const options = props.columns.find(c => c.propertyPath === row.propertyPath)?.selectOptionsSource;
        return typeof v !== "number" || !Number.isInteger(v) || !options?.[v];
      }
      if (isNullOperator(row.op)) return false;
      if (isRelativeDateOperator(row.op)) return type !== "date" || !isRelativeDateValue(v);

      if (isRangeOperator(row.op)) {
        if (!Array.isArray(v) || v.length !== 2) return true;
        if (
          v[0] === null || v[0] === undefined || v[0] === "" ||
          v[1] === null || v[1] === undefined || v[1] === ""
        ) return true;
        // 日期区间按 ISO 串存储：任一端无法解析都视为未填
        if (type === "date") return !isValidDateText(v[0]) || !isValidDateText(v[1]);
        return false;
      }
      if (isMultiValueOperator(row.op)) {
        return !Array.isArray(v) || v.length === 0;
      }
      if (type === "date") {
        // 日期值按 ISO 串存储：无法解析的坏串（如历史数据显示格式串）视为未填
        return !isValidDateText(v);
      }
      if (type === "boolean" || type === "number") {
        return v === null || v === undefined || v === "";
      }
      return (
        v === null ||
        v === undefined ||
        (typeof v === "string" && v.trim() === "")
      );
    },
    [fieldTypeOf, props.columns],
  );

  /** 把单行 leaf 编辑态模型构造成 FilterInfo；未填值返回 null */
  function buildConditionFilter(row: AdvancedCondition, now: Date): FilterInfoType | null {
    if (fieldTypeOf(row.propertyPath) === "select") {
      if (typeof row.value !== "number" || !Number.isInteger(row.value)) return null;
      return props.columns.find(c => c.propertyPath === row.propertyPath)?.selectOptionsSource?.[row.value]?.filter ?? null;
    }
    if (isRelativeDateOperator(row.op)) {
      if (fieldTypeOf(row.propertyPath) !== "date") return null;
      return buildRelativeDateFilter(row.propertyPath, row.value, now, row.op === "not_in_relative_date") as unknown as FilterInfoType | null;
    }
    if (isConditionEmpty(row)) return null;
    if (row.op === "is_null") {
      const type = fieldTypeOf(row.propertyPath);
      if (type === "string") {
        return FilterInfo.createOr(
          filterFn(row.propertyPath, Operator.Equals, con(null)) as unknown as FilterInfo,
          filterFn(row.propertyPath, Operator.Equals, con("")) as unknown as FilterInfo,
        ) as unknown as FilterInfoType;
      }
      if (type === "array") {
        return FilterInfo.createOr(
          filterFn(row.propertyPath, Operator.Equals, con(null)) as unknown as FilterInfo,
          filterFn(`${row.propertyPath}.count`, Operator.Equals, con(0)) as unknown as FilterInfo,
        ) as unknown as FilterInfoType;
      }
      return filterFn(row.propertyPath, Operator.Equals, con(null)) as unknown as FilterInfoType;
    }
    if (row.op === "is_not_null") {
      const type = fieldTypeOf(row.propertyPath);
      if (type === "string") {
        return FilterInfo.createAnd(
          filterFn(row.propertyPath, Operator.NotEquals, con(null)) as unknown as FilterInfo,
          filterFn(row.propertyPath, Operator.NotEquals, con("")) as unknown as FilterInfo,
        ) as unknown as FilterInfoType;
      }
      if (type === "array") {
        return FilterInfo.createAnd(
          filterFn(row.propertyPath, Operator.NotEquals, con(null)) as unknown as FilterInfo,
          filterFn(`${row.propertyPath}.count`, Operator.GreaterThan, con(0)) as unknown as FilterInfo,
        ) as unknown as FilterInfoType;
      }
      return filterFn(row.propertyPath, Operator.NotEquals, con(null)) as unknown as FilterInfoType;
    }
    return filterFn(
      row.propertyPath,
      row.op as Operator,
      con(row.value as unknown as (string | null)[]),
    ) as unknown as FilterInfoType;
  }

  /** 递归聚合：空 group → null；单子项透传；多子项按 combinator 聚合 */
  function buildNodeFilter(node: AdvancedConditionNode, now: Date): FilterInfoType | null {
    if (coreIsConditionGroup(node)) {
      const items = node.children
        .map((child) => buildNodeFilter(child, now))
        .filter((f): f is FilterInfoType => f !== null);
      if (items.length === 0) return null;
      if (items.length === 1) return items[0]!;
      if (node.combinator === "or") {
        return FilterInfo.createOr(...(items as unknown as FilterInfo[])) as unknown as FilterInfoType;
      }
      return FilterInfo.createAnd(...(items as unknown as FilterInfo[])) as unknown as FilterInfoType;
    }
    return buildConditionFilter(node, now);
  }

  /** Resolve the entire tree against one current local time, including saved presets. */
  function buildFilter(): FilterInfoType {
    const f = buildNodeFilter(rootGroup, new Date());
    return f ?? (emptyFilter() as unknown as FilterInfoType);
  }

  const reset = useCallback((): void => {
    const group = newGroup("and");
    group.id = "root";
    setRootGroup(group);
  }, [props.columns]);

  /**
   * 整体替换条件树（深拷贝后 setState），供恢复已存查询等场景使用。
   * 深拷贝后重排全部节点 ID（根保留 "root" 并推进 seq），避免恢复出来的旧 ID
   * 与之后新增节点的 ID 相撞；快照内部本身重复的 ID 也一并被修复。
   */
  const restoreGroup = useCallback((group: AdvancedConditionGroup): void => {
    const clone = JSON.parse(JSON.stringify(group)) as AdvancedConditionGroup;
    setRootGroup({
      ...clone,
      id: "root",
      children: clone.children.map((child) =>
        coreIsConditionGroup(child)
          ? remapGroup(child, nextId)
          : { ...child, id: nextId("leaf") },
      ),
    });
  }, []);

  return {
    rootGroup,
    queryableColumns,
    fieldTypeOf,
    operatorsOf,
    addLeaf,
    addNestedGroup,
    removeNode,
    changeField,
    changeOperator,
    setGroupCombinator,
    isConditionEmpty,
    isConditionGroup: coreIsConditionGroup,
    get filter() { return buildFilter(); },
    buildFilter,
    restoreGroup,
    reset,
  };
}
