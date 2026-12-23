# ys.knife.crud

A typed CRUD toolkit for the web. Published as scoped npm packages from a pnpm + TypeScript monorepo.

## Packages

| Name | Path | Status | Description |
| --- | --- | --- | --- |
| [`@ys-knife-crud/core`](./packages/core) | `packages/core` | published | Framework-agnostic CRUD contract, data-source interface and an in-memory implementation. |
| [`@ys-knife-crud/vue`](./packages/vue) | `packages/vue` | published | UI-library-agnostic Vue 3 composables (column config, excel export, row actions, row selection) built on `core`. |
| [`@ys-knife-crud/export-exceljs`](./packages/export-exceljs) | `packages/export-exceljs` | published | ExcelJS implementation of the `ExportApi` contract from `core`. |
| [`@ys-knife-crud/element-plus`](./packages/element-plus) | `packages/element-plus` | published | Vue 3 + element-plus UI components built on top of `core` and `@ys-knife-crud/vue`. Distributed as a Vue plugin + individual components. |
| [`@ys-knife-crud/taro`](./packages/taro) | `packages/taro` | **private, not published** | Vue 3 + Taro 4 小程序端组件库，包含 `YsInfiniteList`、`YsFilterPanel`、`YsCommandBar` 等，对齐 element-plus 版的 FilterInfo / TableAction 契约。 |
| `@ys-knife-crud/element-plus-demo` | `packages/element-plus-demo` | **private, not published** | Vite-powered playground used to validate `element-plus` during development. |
| `@ys-knife-crud/taro-demo` | `packages/taro-demo` | **private, not published** | Taro + Vue3 小程序宿主，用于在微信开发者工具里预览 `@ys-knife-crud/taro`。 |

## Requirements

- Node.js ≥ 18 (recommended 22 LTS)
- pnpm 9 (`corepack enable` is enough)

## Getting started

```bash
pnpm install
```

## Common scripts

Run from the repo root:

| Script | What it does |
| --- | --- |
| `pnpm build` | Build every published package with `tsup` (ESM + CJS + `.d.ts`). |
| `pnpm test` | Run all unit tests with `vitest`. |
| `pnpm test:watch` | Watch mode for tests. |
| `pnpm typecheck` | Type-check every workspace (`tsc` / `vue-tsc`). |
| `pnpm lint` | Run ESLint over `packages/*/src`. |
| `pnpm clean` | Remove every `dist/` and `node_modules/`. |
| `pnpm changeset` | Record a change for the next release. |
| `pnpm version-packages` | Apply changesets and bump versions. |
| `pnpm release` | Build + publish to npm. |

### Running the demo

```bash
pnpm --filter @ys-knife-crud/element-plus-demo dev
```

Then open <http://localhost:5173>. The demo depends on the workspace copy of `@ys-knife-crud/element-plus` and is marked `private` so it will never be published to npm.

## Relative dates in advanced queries

Both Ant Design and Element Plus offer **在指定范围内** and **不在指定范围内** for date fields in `YsAdvancedFilterPanel`.
Choose today, yesterday, the most recent N days (default 7),
this/last week, this/last month, or this/last year. Weeks start on Monday; calendar
periods are complete periods. The most recent N days includes today. Boundaries
use the browser's local calendar and produce `field >= start AND field < end`
with `YYYY-MM-DD` values. Excluding a range produces `field < start OR field >= end`.

Saved queries retain the expression, for example:

```ts
{ id: "date", propertyPath: "createdAt", op: "in_relative_date",
  value: { preset: "recent_days", days: 7 } }
```

Editing, saving and `restoreSavedQuery(query)` only handle the expression, without resolving dates.
Restoration displays the original operator, preset and day count. Clicking Search
(or using `applySavedQuery` for an immediate quick search) resolves the dates at that moment.
The demos persist expressions in localStorage so they can be restored after a reload.
The React and Vue `useAdvancedFilter` APIs also expose `buildFilter()` for explicit
fresh evaluation, as does explicitly reading the panel `filter`. A previously captured `FilterInfo` remains a snapshot; request
a fresh filter when executing another search. Existing fixed-date queries are unchanged.

## Release flow

Releases are triggered by pushing git tags; CI ([release.yml](./.github/workflows/release.yml)) publishes to npm via **Trusted Publisher (GitHub OIDC)** — no local npm login or token required.

- `v*` tag — release every package whose version changed (already-published versions are skipped automatically)
- `@ys-knife-crud/<pkg>@x.y.z` tag — release a single package

See **[RELEASING.md](./RELEASING.md)** for the full step-by-step procedure, prerequisites and troubleshooting.

## Repo layout

```
ys.knife.crud/
├── packages/
│   ├── core/                    @ys-knife-crud/core
│   ├── vue/                     @ys-knife-crud/vue
│   ├── export-exceljs/          @ys-knife-crud/export-exceljs
│   ├── element-plus/            @ys-knife-crud/element-plus
│   ├── element-plus-demo/       @ys-knife-crud/element-plus-demo (private)
│   ├── taro/                    @ys-knife-crud/taro (private)
│   └── taro-demo/               @ys-knife-crud/taro-demo (private)
├── .changeset/
├── .github/workflows/ci.yml
├── eslint.config.js
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── README.md
```

## License

MIT.

## 自定义下拉筛选

Element Plus 和 Ant Design 均提供 `YsSelectFilterItem`。每个选项包含显示名称和完整的 `FilterInfo`，可以使用不同字段、运算符或组合条件。

```ts
import { filter, con, Operator, FilterInfo } from "@ys-knife-crud/core";
import type { SelectFilterOption } from "@ys-knife-crud/core";

const options: SelectFilterOption[] = [
  { label: "待处理", filter: filter("status", Operator.Equals, con("pending")) },
  {
    label: "高优先级待处理",
    filter: FilterInfo.createAnd(
      filter("status", Operator.Equals, con("pending")),
      filter("priority", Operator.Equals, con(1)),
    ),
  },
];
```

在筛选面板内使用 Vue 组件

```vue
<YsSelectFilterItem label="快捷筛选" :options="options" />
```

在 React 中从 `@ys-knife-crud/antd` 导入同名组件

```tsx
<YsSelectFilterItem label="快捷筛选" options={options} />
```

默认单选，清空时不产生条件。可用 `defaultValue` 指定从 0 开始的选项下标。设置 `multiple` 后，默认值为下标数组，多个条件默认以 OR 组合。可通过 `combineFilters` 接收选中下标并返回自定义条件。选项顺序变化时下标含义也会变化。

### 高级查询的自定义选项

在列配置中设置 `selectOptionsSource`，高级查询会显示下拉框。每项直接使用其 `filter`，因此可以组合多个字段。

```ts
const column: Column = {
  propertyPath: "status",
  displayName: "状态",
  selectOptionsSource: [
    { label: "待处理", filter: filter("status", Operator.Equals, con("pending")) },
    {
      label: "高优先级待处理",
      filter: FilterInfo.createAnd(
        filter("status", Operator.Equals, con("pending")),
        filter("priority", Operator.Equals, con(1)),
      ),
    },
  ],
};
```

同时设置 `enumOptionsSource` 时，优先使用 `selectOptionsSource`。空数组也会启用自定义下拉。已保存的高级查询以选项下标记录选择，调整选项顺序可能改变已保存查询的含义。
