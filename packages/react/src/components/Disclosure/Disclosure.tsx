import { Collapsible as Base } from "@base-ui/react/collapsible";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRef } from "react";
import { CollapsiblePanel } from "../../utils/CollapsiblePanel";
import { kb } from "../../utils/kb";
import { useResinSurface } from "../../utils/resin/useResinSurface";
import { useMergeRefs } from "../../utils/useMergeRefs";

export type DisclosureProps = Omit<Base.Root.Props, "className"> & {
  /** Plain class string on root. */
  className?: string | undefined;
};
export type DisclosureTriggerProps = Omit<Base.Trigger.Props, "className"> & {
  /** Plain class string on trigger. */
  className?: string | undefined;
};
export type DisclosurePanelProps = Omit<Base.Panel.Props, "className"> & {
  /** Plain class string on panel. */
  className?: string | undefined;
};

function DisclosureRoot({ className, ...props }: DisclosureProps) {
  return <Base.Root {...props} {...kb("disclosure", { "kb-surface": "flat" }, className)} />;
}
function DisclosureTrigger({ className, ref, style, ...props }: DisclosureTriggerProps) {
  const root = useRef<HTMLButtonElement>(null);
  const mergedRef = useMergeRefs(root, ref);
  const { handlers } = useResinSurface(root, {
    material: "ghost",
    disabled: props.disabled,
  });
  return (
    <Base.Trigger
      {...mergeProps<"button">(handlers, props)}
      {...kb("disclosure-trigger", { "kb-surface": "ghost" }, className)}
      style={style}
      ref={mergedRef}
    />
  );
}
function DisclosurePanel({ className, children, render, ...props }: DisclosurePanelProps) {
  return (
    <Base.Panel
      {...props}
      {...kb("disclosure-panel", {}, className)}
      render={(nativeProps, state) => (
        <CollapsiblePanel nativeProps={nativeProps} state={state} render={render} />
      )}
    >
      <div className="kb-disclosure-panel-content">{children}</div>
    </Base.Panel>
  );
}

export const Disclosure = Object.assign(DisclosureRoot, {
  Trigger: DisclosureTrigger,
  Panel: DisclosurePanel,
});
