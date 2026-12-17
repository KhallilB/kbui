import { mergeProps } from "@base-ui/react/merge-props";
import {
  type ComponentProps,
  type ComponentType,
  createContext,
  type ReactNode,
  useContext,
  useRef,
} from "react";
import { kb } from "../../utils/kb";
import { useResinSurface } from "../../utils/resin/useResinSurface";
import { useMergeRefs } from "../../utils/useMergeRefs";

export type LinkProps = ComponentProps<"a"> & {
  /** Navigation destination; use Button for actions. */
  href: string;
  /** Standalone actions get a quiet resin halo. Inline is the default for prose. */
  appearance?: "inline" | "standalone" | undefined;
};

/** Router adapter contract: render an anchor with href; pass other props and ref through. */
export type LinkComponent = "a" | ComponentType<LinkProps>;

const LinkComponentContext = createContext<LinkComponent>("a");

export type LinkProviderProps = {
  /** Renders every kbui anchor below it; adapt your router's link here. */
  component: LinkComponent;
  children?: ReactNode;
};

function LinkProvider({ component, children }: LinkProviderProps) {
  return (
    <LinkComponentContext.Provider value={component}>{children}</LinkComponentContext.Provider>
  );
}

export function useLinkComponent(): LinkComponent {
  return useContext(LinkComponentContext);
}

function LinkRoot({ appearance = "inline", className, href, ref, ...props }: LinkProps) {
  const Anchor = useLinkComponent();
  const root = useRef<HTMLAnchorElement>(null);
  const mergedRef = useMergeRefs(root, ref);
  const { handlers } = useResinSurface(root, { material: "ghost" });
  if (appearance === "inline")
    return <Anchor {...props} {...kb("link", {}, className)} href={href} ref={ref} />;
  return (
    <Anchor
      {...mergeProps<"a">(handlers, props)}
      {...kb("link", { "kb-surface": "ghost" }, className)}
      href={href}
      ref={mergedRef}
    />
  );
}

export const Link = Object.assign(LinkRoot, { Provider: LinkProvider });
