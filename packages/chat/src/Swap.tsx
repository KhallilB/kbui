import type * as React from "react";

export interface SwapProps {
  readonly show: string;
  readonly options: Readonly<Record<string, React.ReactNode>>;
  readonly activeId?: string | undefined;
}

/** Stacks every version in one grid cell so swapping text never changes layout height. */
export function Swap({ show, options, activeId }: SwapProps) {
  return (
    <span className="kb-chat-swap">
      {Object.entries(options).map(([key, content]) => {
        const shown = key === show;
        return (
          <span
            key={key}
            id={shown ? activeId : undefined}
            data-shown={shown ? "true" : "false"}
            aria-hidden={shown ? undefined : true}
          >
            {content}
          </span>
        );
      })}
    </span>
  );
}
