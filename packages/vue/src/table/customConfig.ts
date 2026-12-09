import { computed, ref, type Ref } from "vue";
import {
  hasCustomColumns,
  resolveConfig,
  type Column,
  type CustomColumnConfig,
  type CustomConfig,
  type DraftColumn,
  type Meta,
  type CustomConfigProps,
} from "@ys-knife-crud/core";

/**
 * 取「参与显示」的列并按 displayOrder 排序。
 * Column 多数字段可省略（见 core/meta.ts）：showForDisplay 缺省视为 true，
 * displayOrder 缺省按数组顺序回落，排序对同权重保持稳定。
 */
function displayableColumns(columns: Column[]): Column[] {
  return columns
    .map((col, idx) => ({ col, idx }))
    .filter(({ col }) => col.showForDisplay ?? true)
    .sort((a, b) => (a.col.displayOrder ?? a.idx) - (b.col.displayOrder ?? b.idx))
    .map(({ col }) => col);
}

/**
 * 列自定义配置逻辑：管理列的显隐、顺序、宽度以及用户默认分页大小，
 * 并提供列设置面板的状态与操作。
 *
 * @param props  组件 props（只需 loadCustomConfigFun / saveCustomConfigFun）
 * @param meta   列元数据 ref（用于获取 showForDisplay=true 的候选列）
 */
export function useCustomConfig(
  props: Pick<CustomConfigProps, "loadCustomConfigFun" | "loadDefaultConfigFun" | "saveCustomConfigFun">,
  meta: Ref<Meta | null>,
) {
  /* ---------------- 状态 ---------------- */

  /** 用户自定义配置（列的 visible/order/width，以及用户默认分页大小） */
  const customConfigs = ref<CustomConfig>({ columns: {} });

  /** 业务预设的默认配置（loadDefaultConfigFun 返回值；用于重置草稿与默认态判定） */
  const defaultConfigs = ref<CustomConfig | null>(null);

  /** 当前生效的列设置是否来自默认配置（保存分页大小时据此避免把默认列固化进用户配置） */
  const columnsFromDefault = ref(false);

  /** 自定义配置加载态：loadCustomConfigs 进行中为 true */
  const customConfigLoading = ref(false);

  /**
   * 内部维护用户默认分页大小：saveConfigDialog 时读取此值一并保存；
   * loadCustomConfigs 加载到已保存的 pageSize 时会写回此 ref。
   * 初始为 undefined——只在加载到保存值或父组件调用 updateDefaultPageSize
   * 时才被设置，便于父组件区分「未保存过分页大小」与「保存过某数字」。
   */
  const defaultPageSize = ref<number | undefined>(undefined);

  /** 列设置面板显隐 */
  const configDialogVisible = ref(false);

  /** 列设置面板的草稿列（与最终 customConfigs 解耦，保存后才同步过去） */
  const draftColumns = ref<DraftColumn[]>([]);

  /* ---------------- 派生（最终显示列） ---------------- */

  /**
   * 最终显示的列，两层规则：
   * 1. 先看 meta：showForDisplay=true 的列才进入候选（也是列设置面板里可编辑的列）
   * 2. 再应用 CustomConfig：visible=false 隐藏、order 调整顺序、
   *    width 写到返回列对象上（表格组件直接读 col.width 设置列宽，不再单独查表）
   */
  const columns = computed(() => {
    const sorted = displayableColumns(meta.value?.columns ?? []);

    const cfg = customConfigs.value.columns;
    const merged = sorted.map((col, idx) => ({ col, cfg: cfg[col.propertyPath], idx }));
    const visibleCols = merged.filter((x) => x.cfg?.visible ?? true);
    visibleCols.sort((a, b) => (a.cfg?.order ?? a.idx) - (b.cfg?.order ?? b.idx));
    return visibleCols.map(({ col, cfg: c }) => ({
      ...col,
      // displayName 缺省回落到 propertyPath（Column 允许只填 propertyPath）
      displayName: col.displayName ?? col.propertyPath,
      // 空字符串视为未设置（与原 columnWidth() 行为一致：返回 undefined）
      width: c?.width || undefined,
    }));
  });

  /* ---------------- 配置加载与持久化 ---------------- */

  /**
   * 按默认配置（loadDefaultConfigFun）生成草稿：候选列同 generateDraftColumns，
   * 但 visible/order/width 取自 defaultConfigs（缺省时全部显示、按 displayOrder、空宽度）。
   * 供「重置」按钮与「是否默认态」判定共用。
   */
  function defaultDraftColumns(): DraftColumn[] {
    const sorted = displayableColumns(meta.value?.columns ?? []);
    const cfg = defaultConfigs.value?.columns ?? {};
    const merged = sorted.map((col, idx) => ({ col, cfg: cfg[col.propertyPath], idx }));
    merged.sort((a, b) => (a.cfg?.order ?? a.idx) - (b.cfg?.order ?? b.idx));
    return merged.map(({ col, cfg: c }) => ({
      propertyPath: col.propertyPath,
      displayName: col.displayName ?? col.propertyPath,
      visible: c?.visible ?? true,
      width: c?.width ?? "",
    }));
  }

  /** 加载用户自定义配置（含列设置与默认分页大小）。
   *  自定义配置无列级内容（返回 null / 空 columns）时回落到默认配置；
   *  进行中将 customConfigLoading 置 true（含 watch 触发的内部调用） */
  async function loadCustomConfigs(signal?: AbortSignal): Promise<void> {
    customConfigLoading.value = true;
    try {
      const [custom, defaults] = await Promise.all([
        props.loadCustomConfigFun ? props.loadCustomConfigFun(signal) : null,
        props.loadDefaultConfigFun ? props.loadDefaultConfigFun(signal) : null,
      ]);
      defaultConfigs.value = defaults ?? null;
      columnsFromDefault.value = !hasCustomColumns(custom);
      const resolved = resolveConfig(custom, defaults);
      customConfigs.value = resolved;
      // 应用用户上次选择的每页条数（自定义优先，其次默认配置）
      if (resolved.pageSize !== undefined) {
        defaultPageSize.value = resolved.pageSize;
      }
    } finally {
      customConfigLoading.value = false;
    }
  }

  /**
   * 用户切换每页条数时调用：更新内部状态并持久化为默认分页大小
   * （保留已有列设置）。当前列设置来自默认配置时不写入 columns，
   * 避免把默认列固化成用户配置、导致后续默认配置变更不再生效。
   * 父组件（Table）经 defineExpose 透传此方法。 */
  function updateDefaultPageSize(size: number): void {
    defaultPageSize.value = size;
    const configs: CustomConfig = {
      pageSize: size,
      columns: columnsFromDefault.value ? {} : customConfigs.value.columns,
    };
    props.saveCustomConfigFun?.(configs);
    customConfigs.value = { pageSize: size, columns: customConfigs.value.columns };
  }

  /* ---------------- 列宽拖拽（header-dragend） ---------------- */

  /** 拖动列宽的防抖保存时长（ms）：连续拖多列/多次时合并为一次保存调用 */
  const WIDTH_SAVE_DEBOUNCE_MS = 500;

  /** 防抖定时器（每个表格实例独立） */
  let widthSaveTimer: ReturnType<typeof setTimeout> | undefined;

  /** 防抖保存当前 customConfigs：只落最后一次，避免频繁调用保存接口 */
  function scheduleWidthSave(): void {
    if (widthSaveTimer !== undefined) clearTimeout(widthSaveTimer);
    widthSaveTimer = setTimeout(() => {
      widthSaveTimer = undefined;
      void props.saveCustomConfigFun?.(customConfigs.value);
    }, WIDTH_SAVE_DEBOUNCE_MS);
  }

  /**
   * 拖动列宽结束（el-table header-dragend）时调用：立即写回 customConfigs
   * （columns computed 重算，表格保持拖动后的宽度），再防抖持久化。
   * 未拖过的列按需创建配置项，visible/order 留空走缺省语义。
   */
  function updateColumnWidth(propertyPath: string, width: number): void {
    const prev = customConfigs.value.columns[propertyPath];
    // 拖宽是用户自定义行为：生效列设置从此固化，不再跟随默认配置
    columnsFromDefault.value = false;
    customConfigs.value = {
      ...customConfigs.value,
      columns: {
        ...customConfigs.value.columns,
        [propertyPath]: { ...prev, propertyPath, width: String(Math.round(width)) },
      },
    };
    scheduleWidthSave();
  }

  /* ---------------- 列设置面板操作 ---------------- */

  /**
   * 生成草稿：候选列 = meta 中 showForDisplay=true 的列
   * （含当前被 CustomConfig 隐藏的，方便用户重新开启；meta 层隐藏的列不出现）。
   * 列表顺序取 CustomConfig.order（缺省回落到 displayOrder 顺序）。
   */
  function generateDraftColumns(): DraftColumn[] {
    const sorted = displayableColumns(meta.value?.columns ?? []);
    const cfg = customConfigs.value.columns;
    const merged = sorted.map((col, idx) => ({ col, cfg: cfg[col.propertyPath], idx }));
    merged.sort((a, b) => (a.cfg?.order ?? a.idx) - (b.cfg?.order ?? b.idx));
    return merged.map(({ col, cfg: c }) => ({
      propertyPath: col.propertyPath,
      displayName: col.displayName ?? col.propertyPath,
      visible: c?.visible ?? true,
      width: c?.width ?? "",
    }));
  }

  /** 打开列设置面板 */
  function openConfigDialog(): void {
    draftColumns.value = generateDraftColumns();
    configDialogVisible.value = true;
  }

  /**
   * 重置草稿：恢复到「默认状态」——即 loadDefaultConfigFun 提供的默认配置
   * （未提供时为全部可见、按 displayOrder 排序、清空宽度）。
   * 与 generateDraftColumns 的区别：忽略用户 CustomConfig 的 order/visible/width。
   */
  function resetDraft(): void {
    draftColumns.value = defaultDraftColumns();
  }

  /** 调整草稿中某列的顺序（上移/下移） */
  function moveDraft(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= draftColumns.value.length) return;
    const arr = [...draftColumns.value];
    const [item] = arr.splice(index, 1);
    arr.splice(target, 0, item!);
    draftColumns.value = arr;
  }

  /** 保存列设置：与默认配置一致（含重置后未再修改）保存空 columns（表示继续跟随默认）；
   *  否则保存全量草稿 */
  async function saveConfigDialog(): Promise<void> {
    const defaults = defaultDraftColumns();
    const isDefault = draftColumns.value.length === defaults.length && draftColumns.value.every((d, i) =>
      d.propertyPath === defaults[i]?.propertyPath && d.visible === defaults[i]?.visible && d.width === defaults[i]?.width,
    );
    const columns: Record<string, CustomColumnConfig> = {};
    if (!isDefault) {
      draftColumns.value.forEach((d, i) => {
        columns[d.propertyPath] = {
          propertyPath: d.propertyPath,
          visible: d.visible,
          order: i,
          width: d.width,
        };
      });
    }
    const configs: CustomConfig = { pageSize: defaultPageSize.value, columns };
    await props.saveCustomConfigFun?.(configs);
    // 生效配置重新解析：空 columns 时回落到默认配置的列
    columnsFromDefault.value = isDefault;
    const resolved = resolveConfig(configs, defaultConfigs.value);
    customConfigs.value = resolved;
    if (resolved.pageSize !== undefined) defaultPageSize.value = resolved.pageSize;
    configDialogVisible.value = false;
  }

  /* ---------------- 副作用 ---------------- */

  // loadCustomConfigFun 换引用不重载：调用处直接读 props，始终是最新函数；
  // 需要重新取列配置时由调用方调 loadCustomConfigs() 或 reload()。

  /* ---------------- 暴露 ----------------
   * 字段（状态 + 派生）集中在前，函数集中在后，便于消费方按类别解构。 */
  return {
    // 字段
    customConfigs,
    customConfigLoading,
    defaultPageSize,
    configDialogVisible,
    draftColumns,
    columns,
    // 函数
    loadCustomConfigs,
    updateDefaultPageSize,
    updateColumnWidth,
    openConfigDialog,
    moveDraft,
    resetDraft,
    saveConfigDialog,
  };
}
