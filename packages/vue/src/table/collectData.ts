import { computed, onScopeDispose, ref, type Ref } from "vue";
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

/** useCollectData 的入参：组件内已有的响应式状态与工具函数 */
interface UseCollectDataOptions {
  props: CollectProps;
  /** 界面是否显示勾选列——决定「选中」范围是否出现 */
  selectable: Ref<boolean>;
  /** 当前页行数据 */
  currentRows: Ref<Record<string, unknown>[]>;
  /** checkbox 列当前选中的行（跨页累计） */
  selectedRows: Ref<unknown[]>;
  /** 数据总条数（驱动进度条初始分母；响应带回 totalCount 时会被修正） */
  total: Ref<number>;
  /** 总条数是否已知（dataFun 返回了 totalCount）；已知时「所有数据」选项带「共 N 条」 */
  totalKnown: Ref<boolean>;
  /** 是否还有下一页（决定「所有数据」选项是否出现） */
  hasMorePage: Ref<boolean>;
  /** 界面可见列（已应用显隐/排序）：visibleColumnsOnly=true 时据此投影 */
  columns: Ref<Column[]>;
  /** 全部列（meta 原始列）：flat=true 且 visibleColumnsOnly=false 时据此平铺 */
  allColumns: Ref<Column[]>;
  /** 「page」范围的文案前缀；缺省「当前页的数据」 */
  pageScopeLabel?: Ref<string | undefined>;
}

/**
 * 收集数据逻辑：范围选择对话框、逐页拉取并累积、进度与取消。
 *
 * 与 useExportExcel 同构，区别在于不写文件——全部分页拉取完成后，
 * 把原始行对象数组一次性交给 collectorFunc（附范围与截断信息）。
 * 单次收集受 maxCollectCount 上限保护：达到上限即停止并标记 truncated。
 */
export function useCollectData({
  props,
  selectable,
  currentRows,
  selectedRows,
  total,
  totalKnown,
  hasMorePage,
  columns,
  allColumns,
  pageScopeLabel,
}: UseCollectDataOptions) {
  /** 本次 openCollectDialog 的参数快照（未打开过时为 null） */
  const snapshot = ref<CollectSnapshot | null>(null);

  /** 本次收集的条数上限（快照优先，缺省回落到默认值） */
  function maxCount(): number {
    return snapshot.value?.maxCount ?? DEFAULT_MAX_COLLECT_COUNT;
  }

  /** 对话框标题 / 上限：供 UI 展示本次调用的参数 */
  const collectTitle = computed(() => snapshot.value?.title ?? DEFAULT_COLLECT_TITLE);
  const collectMaxCount = computed(() => maxCount());

  /** 收集选项：可勾选时含「选中」；只有一页时不出现「所有数据」 */
  const collectOptions = computed<ExportOption[]>(() => {
    const opts: ExportOption[] = [];
    if (selectable.value) {
      opts.push({
        value: "selected",
        label: `选中的数据（已选 ${selectedRows.value.length} 项）`,
        disabled: selectedRows.value.length === 0,
      });
    }
    opts.push({
      value: "page",
      label: `${pageScopeLabel?.value ?? "当前页的数据"}（${currentRows.value.length} 条）`,
      disabled: false,
    });
    if (hasMorePage.value) {
      opts.push({
        value: "all",
        label: totalKnown.value ? `所有数据（共 ${total.value} 条）` : "所有数据",
        disabled: false,
      });
    }
    return opts;
  });

  const collectDialogVisible = ref(false);

  /** 按本次快照把原始行转换为回调结果：
   *  - flat=true：以 propertyPath 为字面量键输出（visibleColumnsOnly=false 时用全部列）
   *  - visibleColumnsOnly=true 且非平铺：仅保留可见列并还原嵌套结构
   *  - 否则：整行原样返回，format=true 时仅覆盖声明了 formatter 的可见列 */
  function transformRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    const snap = snapshot.value;
    if (!snap) return rows;
    const pick = (c: Column, row: Record<string, unknown>) =>
      snap.format ? formatCellValue(c, row) : getValueByPath(row, c.propertyPath);

    if (snap.flat) {
      const cols = snap.visibleColumnsOnly ? columns.value : allColumns.value;
      return rows.map((row) => {
        const out: Record<string, unknown> = {};
        for (const c of cols) out[c.propertyPath] = pick(c, row);
        return out;
      });
    }

    if (snap.visibleColumnsOnly) {
      return rows.map((row) => {
        const out: Record<string, unknown> = {};
        for (const c of columns.value) setValueByPath(out, c.propertyPath, pick(c, row));
        return out;
      });
    }

    if (!snap.format) return rows;
    const fmtCols = columns.value.filter((c) => c.formatter);
    if (fmtCols.length === 0) return rows;
    return rows.map((row) => {
      const out = { ...row };
      for (const c of fmtCols) out[c.propertyPath] = formatCellValue(c, row);
      return out;
    });
  }
  /** 「收集所有」进度状态 */
  const collecting = ref(false);
  const collectFetched = ref(0);
  const collectTotal = ref(0);
  /** 服务端是否已带回真实 totalCount（否则 total 只是界面估算值，不能当已知总数） */
  const collectTotalKnown = ref(false);

  /** 取消标记：每页返回后检查，兼容忽略 AbortSignal 的 dataFun */
  let collectCancelled = false;
  let collectAbort: AbortController | null = null;

  /** 剩余时间估算：本轮起始时刻 + 500ms 节拍 */
  let collectStartedAt = 0;
  let etaTimer: ReturnType<typeof setInterval> | null = null;
  const etaNow = ref(0);
  onScopeDispose(stopEtaTimer);

  function stopEtaTimer(): void {
    if (etaTimer != null) {
      clearInterval(etaTimer);
      etaTimer = null;
    }
  }

  /** 预计剩余秒数：总数已知且已加载至少一页后按已耗时速率外推 */
  const collectEtaSeconds = computed<number | null>(() => {
    if (!collectTotalKnown.value || collectFetched.value === 0) return null;
    const elapsed = (etaNow.value - collectStartedAt) / 1000;
    if (elapsed < 0.5) return null;
    const remaining = collectTotal.value - collectFetched.value;
    if (remaining <= 0) return null;
    return Math.max(1, Math.ceil(remaining / (collectFetched.value / elapsed)));
  });

  /** 收集进度百分比：totalCount 未知时按已收集条数滚动到 99% 封顶 */
  const collectPercent = computed(() => {
    if (collectTotalKnown.value && collectTotal.value > 0)
      return Math.min(100, Math.round((collectFetched.value / collectTotal.value) * 100));
    return collectFetched.value > 0 ? 99 : 0;
  });

  /** 点击收集入口：固化本次参数快照；只剩一个可用选项时跳过对话框直接收集 */
  function onCollectClick(collectorFunc: CollectorFunc, options: CollectOpenOptions = {}): void {
    if (!collectorFunc) return;
    snapshot.value = {
      collectorFunc,
      title: options.collectorTitle ?? DEFAULT_COLLECT_TITLE,
      pageSize: Math.max(1, Math.floor(options.collectPageSize ?? DEFAULT_COLLECT_PAGE_SIZE)),
      maxCount: Math.max(1, Math.floor(options.maxCollectCount ?? DEFAULT_MAX_COLLECT_COUNT)),
      format: options.format !== false,
      flat: options.flat === true,
      visibleColumnsOnly: options.visibleColumnsOnly === true,
    };
    const enabled = collectOptions.value.filter((o) => !o.disabled);
    if (enabled.length === 1) {
      void doCollect(enabled[0]!.value);
      return;
    }
    collectDialogVisible.value = true;
  }

  /** 按范围收集：选中 / 当前页直接回调；所有数据走逐页拉取 */
  async function doCollect(scope: ExportScope): Promise<void> {
    collectDialogVisible.value = false;
    const snap = snapshot.value;
    if (!snap) return;
    if (scope === "all") {
      await collectAllStreaming(snap.collectorFunc);
      return;
    }
    const source = (scope === "selected" ? selectedRows.value : currentRows.value) as Record<string, unknown>[];
    const max = snap.maxCount;
    const truncated = source.length > max;
    const rows = (truncated ? source.slice(0, max) : source).slice();
    await snap.collectorFunc(transformRows(rows), { scope, truncated, maxCount: max });
  }

  /** 收集所有：循环调 dataFun 累积到数组，带进度与取消、受 maxCollectCount 上限保护；
   *  取消后不回调（已收集的数据直接丢弃） */
  async function collectAllStreaming(collector: CollectorFunc): Promise<void> {
    collecting.value = true;
    collectCancelled = false;
    collectFetched.value = 0;
    collectTotal.value = total.value;
    collectTotalKnown.value = false;
    collectStartedAt = Date.now();
    etaNow.value = collectStartedAt;
    stopEtaTimer();
    etaTimer = setInterval(() => {
      etaNow.value = Date.now();
    }, 500);
    collectAbort = new AbortController();
    const collected: Record<string, unknown>[] = [];
    const max = maxCount();
    let truncated = false;
    try {
      const limit = snapshot.value?.pageSize ?? DEFAULT_COLLECT_PAGE_SIZE;
      let offset = 0;
      for (;;) {
        const res = await props.dataFun({ limit, offset }, collectAbort.signal);
        if (res.totalCount != null) {
          collectTotal.value = res.totalCount;
          collectTotalKnown.value = true;
        }
        const items = res.items as Record<string, unknown>[];
        const remaining = max - collected.length;
        if (items.length >= remaining) {
          collected.push(...items.slice(0, remaining));
          collectFetched.value = collected.length;
          // 恰好收满且确实还有下一页/还有多余行 → 截断
          truncated = res.hasNext || items.length > remaining;
          break;
        }
        collected.push(...items);
        collectFetched.value = collected.length;
        if (collectCancelled || !res.hasNext || items.length === 0) break;
        offset += limit;
      }
    } catch (e) {
      if (!collectCancelled) throw e;
    } finally {
      collecting.value = false;
      stopEtaTimer();
      collectAbort = null;
    }
    // 用户取消：不回调
    if (collectCancelled) return;
    await collector(transformRows(collected), { scope: "all", truncated, maxCount: max });
  }

  /** 取消「收集所有」：中断后续请求，不回调 */
  function cancelCollect(): void {
    collectCancelled = true;
    collectAbort?.abort();
  }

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
    doCollect,
    cancelCollect,
  };
}
