import { filter, con, Operator, type FilterInfo } from "ys.knife.query.js";
import type { EnumOption } from "./enumOptionsSource";
import type { SelectFilterOption } from "./filter";

type EnumValue = string | number | boolean;

export function enumSelectOptions(options: readonly EnumOption[], path: string, op?: Operator): SelectFilterOption[] {
  return options.map(opt => ({
    label: opt.label,
    filter: filter(path, op ?? Operator.Equals, con(opt.value as unknown as string)) as unknown as FilterInfo,
  }));
}

export function enumSelectDefault(options: readonly EnumOption[], value: unknown, multiple: boolean): number | number[] | null {
  const indexOf = (v: unknown) => options.findIndex(opt => opt.value === v);
  if (multiple) return Array.isArray(value) ? value.map(indexOf).filter(i => i >= 0) : [];
  const index = indexOf(value);
  return index < 0 ? null : index;
}

export function enumSelectMultiple(options: readonly EnumOption[], path: string, indices: number[]): FilterInfo | null {
  const values: EnumValue[] = indices.flatMap(i => options[i] ? [options[i]!.value] : []);
  if (!values.length) return null;
  if (values.length === 1) return filter(path, Operator.Equals, con(values[0] as unknown as string)) as unknown as FilterInfo;
  return filter(path, Operator.In, con(values as unknown as string[])) as unknown as FilterInfo;
}
