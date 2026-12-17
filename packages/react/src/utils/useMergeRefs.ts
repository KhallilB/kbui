import { type Ref, type RefObject, useCallback } from "react";

export function useMergeRefs<T>(local: RefObject<T | null>, forwarded: Ref<T> | undefined) {
  return useCallback(
    (element: T | null) => {
      local.current = element;
      if (typeof forwarded !== "function") {
        if (forwarded) forwarded.current = element;
        return;
      }
      const cleanup = forwarded(element);
      if (typeof cleanup === "function") {
        return () => {
          local.current = null;
          cleanup();
        };
      }
    },
    [local, forwarded],
  );
}
