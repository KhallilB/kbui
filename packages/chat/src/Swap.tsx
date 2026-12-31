import type * as React from "react";

type SwapProps = {
  readonly show: string;
  readonly options: Readonly<Record<string, React.ReactNode>>;
  readonly activeId?: string | undefined;
};

/** Stacks every version in one grid cell so swapping text never changes layout height. */
export function Swap({ show, options, activeId }: SwapProps) {
  return (
    <span className="kb-chat-swap">
      {Object.entries(options).map(([k, v]) => (
        <span
          key={k}
          id={k === show ? activeId : undefined}
          data-shown={k === show ? "true" : "false"}
          aria-hidden={k === show ? undefined : true}
        >
          {v}
        </span>
      ))}
    </span>
  );
}
