import type { AggInfo, FilterInfo, OrderByInfo, PageFunc, PageReq, PagedList } from "ys.knife.query.js";

export type { PageFunc, PageReq } from "ys.knife.query.js";

/** 列表数据源：由业务侧实现（通常是一次全量查询，可据 filterObj 自行过滤） */
export type ListFunc<T> = (ctx: { filterObj?: FilterInfo; signal?: AbortSignal }) => Promise<T[]>;

/**
 * 带结构化查询条件的数据加载入参：在分页契约 PageReq 之上，
 * 把序列化的 filter / orderBy / agg 字符串换成强类型对象
 * （filterObj / orderByObj / aggObj）。
 * 供自带筛选面板的组件（YsTablePage 等）把面板条件交给消费者。
 */
export type LoadDataReq = Omit<PageReq, "filter" | "orderBy" | "agg"> & {
    /** 当前筛选条件；通常是 Empty Filter——无筛选时组件注入 emptyFilter() */
    filterObj?: FilterInfo;
    /** 排序条件（强类型），对应 PageReq.orderBy 的序列化字符串 */
    orderByObj?: OrderByInfo;
    /** 聚合条件（强类型），对应 PageReq.agg 的序列化字符串 */
    aggObj?: AggInfo;
};

/**
 * 增强版数据加载签名：入参为 LoadDataReq（多一个 filterObj）。
 * 仅在「组件层自带筛选面板」的场景使用——组件内部把它适配成 PageFunc 再交给
 * 表格 / 列表，所以它是对 PageFunc 的增强而非替代：
 * ys.knife.query.js 的 loadAll / count / queryPage 等工具函数只接受 PageFunc。
 */
export type LoadDataFunc<T = unknown> = (req: LoadDataReq, signal?: AbortSignal) => Promise<PagedList<T>>;

/**
 * 常量数据源：忽略查询条件，只按 limit/offset 切片。
 * 返回 PageFunc，可直接用于 YsTable / YsInfiniteList / 导出 / 收集数据；
 * 需要按 filterObj 过滤时用 filteredData。
 */
export function constData<T>(values: T[]): PageFunc<T> {
    const defaultOffset = 0;
    const defaultLimit = 10;
    return ({ limit, offset }) => {
        const o = Math.max(0, offset ?? defaultOffset);
        const l = Math.max(0, limit ?? defaultLimit);
        return Promise.resolve({
            limit: l,
            offset: o,
            totalCount: values.length,
            hasNext: o + l < values.length,
            items: values.slice(o, o + l),
        });
    };
}

export function emptyData<T>(): PageFunc<T> {
    return constData<T>([]);
}

/**
 * 内存过滤数据源：先用 predicate 按 filterObj 过滤，再按 limit/offset 切片。
 * 每次请求都会全量过滤一次，仅适用于前端持有全量数据的小数据量场景。
 */
export function filteredData<T>(
    values: T[],
    predicate: (item: T, filterObj?: FilterInfo) => boolean,
): LoadDataFunc<T> {
    const defaultOffset = 0;
    const defaultLimit = 10;
    return ({ limit, offset, filterObj }) => {
        const o = Math.max(0, offset ?? defaultOffset);
        const l = Math.max(0, limit ?? defaultLimit);
        const allItems = values.filter((item) => predicate(item, filterObj));
        return Promise.resolve({
            limit: l,
            offset: o,
            totalCount: allItems.length,
            hasNext: o + l < allItems.length,
            items: allItems.slice(o, o + l),
        });
    };
}

/**
 * 列表数据源：调用 listFunc 拉取数据后在前端切片。
 * filterObj 透传给 listFunc，供其自行拼查询条件。
 */
export function listData<T>(listFunc: ListFunc<T>): LoadDataFunc<T> {
    return async (req, signal) => {
        const values = await listFunc({ filterObj: req.filterObj, signal });
        return constData(values)(req, signal);
    };
}

/**
 * 组合两个筛选条件（AND 关系）：任一侧为空（含 isEmpty）时返回另一侧，
 * 两侧都为空时返回 undefined。
 * 用于把 YsTable 的固定 filter 与 YsTablePage 界面上的 filter 合并后交给 dataFun。
 */
export function combineFilter(
    base?: FilterInfo | null,
    extra?: FilterInfo | null,
): FilterInfo | undefined {
    if (!base || base.isEmpty()) return extra ?? undefined;
    if (!extra || extra.isEmpty()) return base;
    return base.andAlso(extra);
}

/**
 * PageFunc -> LoadDataFunc 适配：把结构化条件序列化进 req.filter / orderBy / agg 交给 pageFunc。
 * 分页结果原样透传——totalCount / hasNext 等由 pageFunc 决定，不能再二次切片。
 */
export function pageData<T>(pageFunc: PageFunc<T>): LoadDataFunc<T> {
    return (req, signal) => {
        const { filterObj, orderByObj, aggObj, ...rest } = req;
        return pageFunc({
            ...rest,
            filter: filterObj?.toString() || undefined,
            orderBy: orderByObj?.toString() || undefined,
            agg: aggObj?.toString() || undefined,
        }, signal);
    };
}
