import { useRef } from "react";

/**
 * 始终指向最新值的 ref：每次渲染后同步。
 *
 * 用于「函数型 prop」——包内所有对 dataFun / metaFun / rowActionsFunc 等
 * 回调的调用都走 ref.current，因此消费方不需要再用 useCallback / useMemo
 * 稳住引用；换了新函数也只是「下次调用用新函数」，不会触发重载或状态重置。
 *
 * 如需在换函数后重新取数，消费方应显式调用 table.reload()，或给组件加 key 强制重建。
 */
export function useLatest<T>(value: T): { readonly current: T } {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
