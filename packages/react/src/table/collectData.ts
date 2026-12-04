import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatCellValue, getValueByPath, setValueByPath } from "@ys-knife-crud/core";
import type {
  CollectOpenOptions,
  CollectorFunc,
  Column,
  ExportOption,
  ExportScope,
  PageFunc,
} from "@ys-knife-crud/core";

/** useCollectData 需要从组件 props 中访问的成员 */
interface CollectProps {
  readonly dataFun: PageFunc<unknown>;
}

/** 收集参数的默认值 */
const DEFAULT_COLLECT_TITLE = "收集数据";
const DEFAULT_COLLECT_PAGE_SIZE = 1000;
const DEFAULT_MAX_COLLECT_COUNT = 10000;

/** 一次 openCollectDialog 调用的参数快照：对话框打开后才执行 doCollect，需固化本次参数 */
interface CollectSnapshot {
  readonly collectorFunc: CollectorFunc;
  readonly title: string;
  readonly pageSize: number;
  readonly maxCount: number;
  readonly format: boolean;
  readonly flat: boolean;
  readonly visibleColumnsOnly: boolean;
}

/** useCollectData 的入参：组件内已有的状态与工具函数 */
export interface UseCollectDataOptions {
  props: CollectProps;
  /** 界面是否显示勾选列——决定「选中」范围是否出现 */
  selectable: boolean;
  /** 当前页行数据 */
  currentRows: Record<string, unknown>[];
  /** checkbox 列当前选中的行（跨页累计） */
  selectedRows: unknown[];
  /** 数据总条数（进度条初始分母；响应带回 totalCount 时修正） */
  total: number;
  /** 总条数是否已知（dataFun 返回了 totalCount）；已知时「所有数据」选项带「共 N 条」 */
  totalKnown: boolean;
  /** 是否还有下一页（决定「所有数据」选项是否出现） */
  hasMorePage: boolean;
  /** 界面可见列（已应用显隐/排序）：visibleColumnsOnly=true 时据此投影 */
  columns: Column[];
  /** 全部列（meta 原始列）：flat=true 且 visibleColumnsOnly=false 时据此平铺 */
  allColumns: Column[];
  /** 「page」范围的文案前缀；缺省「当前页的数据」 */
  pageScopeLabel?: string;
}

export interface UseCollectDataResult {
  collectOptions: ExportOption[];
  collectDialogVisible: boolean;
  collecting: boolean;
  collectFetched: number;
  collectTotal: number;
  collectTotalKnown: boolean;
  collectEtaSeconds: number | null;
  collectPercent: number;
  /** 本次收集的对话框标题（来自 openCollectDialog 的参数快照） */
  collectTitle: string;
  /** 本次收集的条数上限（来自快照，供对话框说明文案） */
  collectMaxCount: number;
  onCollectClick: (collectorFunc: CollectorFunc, options?: CollectOpenOptions) => void;
  closeCollectDialog: () => void;
  doCollect: (scope: ExportScope) => Promise<void>;
  cancelCollect: () => void;
}

/**
 * 收集数据逻辑（React）：范围选择对话框、逐页拉取并累积、进度与取消。
 *
 * 与 useExportExcel 同构，区别在于不写文件——全部分页拉取完成后，
 * 把原始行对象数组一次性交给 collectorFunc（附范围与截断信息）。
 * 单次收集受 maxCollectCount 上限保护：达到上限即停止并标记 truncated。
 */
export function useCollectData(options: UseCollectDataOptions): UseCollectDataResult {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  /** 本次 openCollectDialog 的参数快照（未打开过时为 null） */
  const snapshotRef = useRef<CollectSnapshot | null>(null);

  /** 生效的收集上限（快照优先，缺省回落到默认值） */
  const maxCount = useCallback(
    (): number => snapshotRef.current?.maxCount ?? DEFAULT_MAX_COLLECT_COUNT,
    [],
  );

  /** 本次收集的对话框标题 / 上限：供 UI 展示本次调用的参数 */
  const collectTitle = snapshotRef.current?.title ?? DEFAULT_COLLECT_TITLE;
  const collectMaxCount = snapshotRef.current?.maxCount ?? DEFAULT_MAX_COLLECT_COUNT;

  const collectOptions = useMemo<ExportOption[]>(() => {
    const opts: ExportOption[] = [];
    if (options.selectable) {
      opts.push({
        value: "selected",
        label: `选中的数据（已选 ${options.selectedRows.length} 项）`,
        disabled: options.selectedRows.length === 0,
      });
    }
    opts.push({
      value: "page",
      label: `${options.pageScopeLabel ?? "当前页的数据"}（${options.currentRows.length} 条）`,
      disabled: false,
    });
    if (options.hasMorePage) {
      opts.push({
        value: "all",
        label: options.totalKnown ? `所有数据（共 ${options.total} 条）` : "所有数据",
        disabled: false,
      });
    }
    return opts;
  }, [options.selectable, options.selectedRows.length, options.currentRows.length, options.hasMorePage, options.pageScopeLabel, options.totalKnown, options.total]);

  const [collectDialogVisible, setCollectDialogVisible] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [collectFetched, setCollectFetched] = useState(0);
  const [collectTotal, setCollectTotal] = useState(0);
  const [collectTotalKnown, setCollectTotalKnown] = useState(false);
  const [etaNow, setEtaNow] = useState(0);

  const collectCancelled = useRef(false);
  const collectAbort = useRef<AbortController | null>(null);
  const collectStartedAt = useRef(0);
  const etaTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  /** 按本次快照把原始行转换为回调结果：
   *  - flat=true：以 propertyPath 为字面量键输出（visibleColumnsOnly=false 时用全部列）
   *  - visibleColumnsOnly=true 且非平铺：仅保留可见列并还原嵌套结构
   *  - 否则：整行原样返回，format=true 时仅覆盖声明了 formatter 的可见列 */
  const transformRows = useCallback((rows: Record<string, unknown>[]): Record<string, unknown>[] => {
    const snap = snapshotRef.current;
    if (!snap) return rows;
    const pick = (c: Column, row: Record<string, unknown>) =>
      snap.format ? formatCellValue(c, row) : getValueByPath(row, c.propertyPath);

    if (snap.flat) {
      const cols = snap.visibleColumnsOnly ? optionsRef.current.columns : optionsRef.current.allColumns;
      return rows.map((row) => {
        const out: Record<string, unknown> = {};
        for (const c of cols) out[c.propertyPath] = pick(c, row);
        return out;
      });
    }

    if (snap.visibleColumnsOnly) {
      return rows.map((row) => {
        const out: Record<string, unknown> = {};
        for (const c of optionsRef.current.columns) setValueByPath(out, c.propertyPath, pick(c, row));
        return out;
      });
    }

    if (!snap.format) return rows;
    const fmtCols = optionsRef.current.columns.filter((c) => c.formatter);
    if (fmtCols.length === 0) return rows;
    return rows.map((row) => {
      const out = { ...row };
      for (const c of fmtCols) out[c.propertyPath] = formatCellValue(c, row);
      return out;
    });
  }, []);

  const stopEtaTimer = useCallback((): void => {
    if (etaTimer.current != null) {
      clearInterval(etaTimer.current);
      etaTimer.current = null;
    }
  }, []);

  useEffect(() => () => stopEtaTimer(), [stopEtaTimer]);

  /** 预计剩余秒数：总数已知且已收集至少一页后按已耗时速率外推 */
  const collectEtaSeconds = useMemo<number | null>(() => {
    if (!collectTotalKnown || collectFetched === 0) return null;
    const elapsed = (etaNow - collectStartedAt.current) / 1000;
    if (elapsed < 0.5) return null;
    const remaining = collectTotal - collectFetched;
    if (remaining <= 0) return null;
    return Math.max(1, Math.ceil(remaining / (collectFetched / elapsed)));
  }, [collectTotalKnown, collectFetched, collectTotal, etaNow]);

  /** 收集进度百分比：totalCount 未知时按已收集条数滚动到 99% 封顶 */
  const collectPercent = useMemo(() => {
    if (collectTotalKnown && collectTotal > 0) {
      return Math.min(100, Math.round((collectFetched / collectTotal) * 100));
    }
    return collectFetched > 0 ? 99 : 0;
  }, [collectTotalKnown, collectTotal, collectFetched]);

  /** 收集所有：循环调 dataFun 累积，带进度与取消、受上限保护；取消后不回调 */
  const collectAllStreaming = useCallback(
    async (collector: CollectorFunc): Promise<void> => {
      setCollecting(true);
      collectCancelled.current = false;
      setCollectFetched(0);
      setCollectTotal(optionsRef.current.total);
      setCollectTotalKnown(false);
      collectStartedAt.current = Date.now();
      setEtaNow(Date.now());
      stopEtaTimer();
      etaTimer.current = setInterval(() => setEtaNow(Date.now()), 500);
      collectAbort.current = new AbortController();
      const collected: Record<string, unknown>[] = [];
      const max = maxCount();
      let truncated = false;
      try {
        const limit = snapshotRef.current?.pageSize ?? DEFAULT_COLLECT_PAGE_SIZE;
        let offset = 0;
        for (;;) {
          const res = await optionsRef.current.props.dataFun(
            { limit, offset },
            collectAbort.current.signal,
          );
          if (res.totalCount != null) {
            setCollectTotal(res.totalCount);
            setCollectTotalKnown(true);
          }
          const items = res.items as Record<string, unknown>[];
          const remaining = max - collected.length;
          if (items.length >= remaining) {
            collected.push(...items.slice(0, remaining));
            setCollectFetched(collected.length);
            // 恰好收满且确实还有下一页/还有多余行 → 截断
            truncated = res.hasNext || items.length > remaining;
            break;
          }
          collected.push(...items);
          setCollectFetched(collected.length);
          if (collectCancelled.current || !res.hasNext || items.length === 0) break;
          offset += limit;
        }
      } catch (e) {
        if (!collectCancelled.current) throw e;
      } finally {
        setCollecting(false);
        stopEtaTimer();
        collectAbort.current = null;
      }
      // 用户取消：不回调
      if (collectCancelled.current) return;
      await collector(transformRows(collected), { scope: "all", truncated, maxCount: max });
    },
    [maxCount, stopEtaTimer, transformRows],
  );

  /** 按范围收集：选中 / 当前页直接回调；所有数据走逐页拉取 */
  const doCollect = useCallback(
    async (scope: ExportScope): Promise<void> => {
      setCollectDialogVisible(false);
      const snap = snapshotRef.current;
      if (!snap) return;
      if (scope === "all") {
        await collectAllStreaming(snap.collectorFunc);
        return;
      }
      const source = (scope === "selected"
        ? optionsRef.current.selectedRows
        : optionsRef.current.currentRows) as Record<string, unknown>[];
      const max = snap.maxCount;
      const truncated = source.length > max;
      const rows = (truncated ? source.slice(0, max) : source).slice();
      await snap.collectorFunc(transformRows(rows), { scope, truncated, maxCount: max });
    },
    [collectAllStreaming, transformRows],
  );

  /** 点击收集入口：固化本次参数快照；只剩一个可用选项时跳过对话框直接收集 */
  const onCollectClick = useCallback((collectorFunc: CollectorFunc, options: CollectOpenOptions = {}): void => {
    if (!collectorFunc) return;
    snapshotRef.current = {
      collectorFunc,
      title: options.collectorTitle ?? DEFAULT_COLLECT_TITLE,
      pageSize: Math.max(1, Math.floor(options.collectPageSize ?? DEFAULT_COLLECT_PAGE_SIZE)),
      maxCount: Math.max(1, Math.floor(options.maxCollectCount ?? DEFAULT_MAX_COLLECT_COUNT)),
      format: options.format !== false,
      flat: options.flat === true,
      visibleColumnsOnly: options.visibleColumnsOnly === true,
    };
    const enabled = collectOptions.filter((o) => !o.disabled);
    if (enabled.length === 1) {
      void doCollect(enabled[0]!.value);
      return;
    }
    setCollectDialogVisible(true);
  }, [collectOptions, doCollect]);

  const closeCollectDialog = useCallback((): void => setCollectDialogVisible(false), []);

  const cancelCollect = useCallback((): void => {
    collectCancelled.current = true;
    collectAbort.current?.abort();
  }, []);

  return {
    collectOptions,
    collectDialogVisible,
    collecting,
    collectFetched,
    collectTotal,
    collectTotalKnown,
    collectEtaSeconds,
    collectPercent,
    collectTitle,
    collectMaxCount,
    onCollectClick,
    closeCollectDialog,
    doCollect,
    cancelCollect,
  };
}
