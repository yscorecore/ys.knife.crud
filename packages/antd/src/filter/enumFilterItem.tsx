import { forwardRef, useMemo } from "react";
import { enumSelectOptions, enumSelectDefault, enumSelectMultiple,
  type EnumOptionsSource, type FilterItemApi, type Operator } from "@ys-knife-crud/core";
import { YsSelectFilterItem } from "./selectFilterItem";

export interface EnumFilterItemProps {
  label: string;
  op?: Operator;
  propertyPath: string;
  defaultValue?: string | number | boolean | (string | number | boolean)[] | null;
  placeholder?: string;
  optionsSource: EnumOptionsSource;
  clearable?: boolean;
  multiple?: boolean;
}

export const YsEnumFilterItem = forwardRef<FilterItemApi, EnumFilterItemProps>(
  function YsEnumFilterItem(props, ref) {
    const options = useMemo(() => enumSelectOptions(props.optionsSource, props.propertyPath,
      props.multiple ? undefined : props.op), [props.optionsSource, props.propertyPath, props.op, props.multiple]);
    const initial = useMemo(() => enumSelectDefault(props.optionsSource, props.defaultValue, !!props.multiple),
      [props.optionsSource, props.defaultValue, props.multiple]);
    return <YsSelectFilterItem ref={ref} label={props.label} options={options} defaultValue={initial}
      multiple={props.multiple} placeholder={props.placeholder} clearable={props.clearable}
      combineFilters={indices => enumSelectMultiple(props.optionsSource, props.propertyPath, indices)} />;
  },
);
