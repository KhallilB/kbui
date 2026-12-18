import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { clsx as cx } from "clsx";
import {
  Children,
  type ComponentPropsWithoutRef,
  createContext,
  forwardRef,
  isValidElement,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ClassNames } from "../../utils/kb";
import { type SpringState, stepSpring } from "../../utils/motion/spring";
import { usePrefersReducedMotion } from "../../utils/motion/usePrefersReducedMotion";
import { useResinSurface } from "../../utils/resin/useResinSurface";
import { useMergeRefs } from "../../utils/useMergeRefs";

export type TabsOrientation = "horizontal" | "vertical";
export type TabsVariant = "line" | "pill";
export type TabsSize = "sm" | "md";
export type TabsClassKey =
  | "root"
  | "list"
  | "tab"
  | "tabIcon"
  | "tabLabel"
  | "tabBadge"
  | "indicator"
  | "panel";

type TabsStyleContextValue = {
  variant: TabsVariant;
  size: TabsSize;
  orientation: TabsOrientation;
  classNames?: ClassNames<TabsClassKey> | undefined;
};

const TabsStyleContext = createContext<TabsStyleContextValue>({
  variant: "line",
  size: "md",
  orientation: "horizontal",
});

export interface TabsProps
  extends Omit<
    ComponentPropsWithoutRef<typeof BaseTabs.Root>,
    "className" | "orientation" | "value" | "defaultValue" | "onValueChange"
  > {
  /** Controlled active tab value. */
  value?: string | number | null | undefined;
  /** Initial active tab value when uncontrolled. */
  defaultValue?: string | number | null | undefined;
  /** Called when the active tab value changes. */
  onValueChange?:
    | ((value: string | number | null, eventDetails: BaseTabs.Root.ChangeEventDetails) => void)
    | undefined;
  /** Layout axis for the tab list and panels. */
  orientation?: TabsOrientation | undefined;
  /** Visual treatment of the tab list and active indicator. */
  variant?: TabsVariant | undefined;
  /** Control density for tab triggers. */
  size?: TabsSize | undefined;
  /** Additional root class name. */
  className?: string | undefined;
  /** Custom class names for inner anatomy slots. */
  classNames?: ClassNames<TabsClassKey> | undefined;
}

export interface TabsListProps
  extends Omit<ComponentPropsWithoutRef<typeof BaseTabs.List>, "className"> {
  /** Move selection automatically when focus moves between tabs. */
  activateOnFocus?: boolean | undefined;
  /** Wrap arrow-key focus from the last tab back to the first. */
  loopFocus?: boolean | undefined;
  /** Render the sliding active indicator inside the list. */
  showIndicator?: boolean | undefined;
  /** Additional tablist class name. */
  className?: string | undefined;
}

export interface TabsTabProps
  extends Omit<ComponentPropsWithoutRef<typeof BaseTabs.Tab>, "className" | "value"> {
  /** Unique value matching the associated panel. */
  value: string | number;
  /** Prevent selecting or activating the tab. */
  disabled?: boolean | undefined;
  /** Optional leading icon rendered inside the tab trigger. */
  icon?: ReactNode | undefined;
  /** Optional trailing count or status badge. */
  badge?: ReactNode | undefined;
  /** Additional tab button class name. */
  className?: string | undefined;
}

export interface TabsIndicatorProps
  extends Omit<ComponentPropsWithoutRef<typeof BaseTabs.Indicator>, "className"> {
  /** Additional indicator class name. */
  className?: string | undefined;
}

export interface TabsPanelProps
  extends Omit<ComponentPropsWithoutRef<typeof BaseTabs.Panel>, "className" | "value"> {
  /** Tab value that reveals this panel when active. */
  value: string | number;
  /** Keep inactive panel DOM mounted when hidden. */
  keepMounted?: boolean | undefined;
  /** Additional panel class name. */
  className?: string | undefined;
}

const ZERO_OFFSET: readonly [number, number] = [0, 0];
const TRAIL_SPRING = { response: 0.14, damping: 1 } as const;
const MAX_DOCK_STRETCH = 18;
const clampDock = (delta: number) => Math.max(-MAX_DOCK_STRETCH, Math.min(MAX_DOCK_STRETCH, delta));

const PillTabsIndicator = forwardRef<HTMLSpanElement, TabsIndicatorProps>(
  function PillTabsIndicator({ className, ...props }, ref) {
    const { classNames, variant, size, orientation } = useContext(TabsStyleContext);
    const root = useRef<HTMLSpanElement>(null);
    const mergedRef = useMergeRefs(root, ref);
    const [dockOffset, setDockOffset] = useState<readonly [number, number]>(ZERO_OFFSET);
    const reduced = usePrefersReducedMotion();

    useResinSurface(root, {
      material: "dock",
      dockOffset,
    });

    useEffect(() => {
      const indicator = root.current;
      const list = indicator?.parentElement;
      const view = indicator?.ownerDocument.defaultView;
      if (!indicator || !list || !view) return;

      let frame: number | undefined;
      let lastTime: number | undefined;
      let lastRect = indicator.getBoundingClientRect();
      let stableFrames = 0;
      let trailX: SpringState = {
        value: lastRect.left + lastRect.width * 0.5,
        velocity: 0,
        settled: true,
      };
      let trailY: SpringState = {
        value: lastRect.top + lastRect.height * 0.5,
        velocity: 0,
        settled: true,
      };

      const stop = () => {
        if (frame !== undefined) view.cancelAnimationFrame(frame);
        frame = undefined;
        lastTime = undefined;
        stableFrames = 0;
      };

      const tick = (now: number) => {
        frame = undefined;
        const dt = lastTime === undefined ? 1 / 60 : Math.max(0, (now - lastTime) / 1000);
        lastTime = now;
        const rect = indicator.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const rectMoved =
          Math.abs(rect.left - lastRect.left) > 0.05 ||
          Math.abs(rect.top - lastRect.top) > 0.05 ||
          Math.abs(rect.width - lastRect.width) > 0.05 ||
          Math.abs(rect.height - lastRect.height) > 0.05;
        lastRect = rect;
        stableFrames = rectMoved ? 0 : stableFrames + 1;
        trailX = stepSpring(trailX, cx, TRAIL_SPRING, dt);
        trailY = stepSpring(trailY, cy, TRAIL_SPRING, dt);
        const dx = clampDock(trailX.value - cx);
        const dy = clampDock(trailY.value - cy);
        if (stableFrames >= 3 && Math.hypot(dx, dy) < 0.05 && trailX.settled && trailY.settled) {
          setDockOffset(ZERO_OFFSET);
          lastTime = undefined;
          return;
        }
        setDockOffset([dx, dy]);
        frame = view.requestAnimationFrame(tick);
      };

      const observer = new view.MutationObserver(() => {
        const depthOff =
          indicator.closest("[data-kb-depth]")?.getAttribute("data-kb-depth") === "off";
        if (reduced || depthOff) return;
        const rect = indicator.getBoundingClientRect();
        if (frame === undefined) {
          lastRect = rect;
          trailX = { value: rect.left + rect.width * 0.5, velocity: 0, settled: true };
          trailY = { value: rect.top + rect.height * 0.5, velocity: 0, settled: true };
          lastTime = undefined;
          stableFrames = 0;
          frame = view.requestAnimationFrame(tick);
        } else {
          stableFrames = 0;
        }
      });

      observer.observe(list, {
        attributes: true,
        subtree: true,
        attributeFilter: ["aria-selected"],
      });

      return () => {
        stop();
        observer.disconnect();
      };
    }, [reduced]);

    return (
      <BaseTabs.Indicator
        {...props}
        data-variant={variant}
        data-size={size}
        data-orientation={orientation}
        data-kb-surface="raised"
        ref={mergedRef}
        className={cx("kb-tabs-indicator", classNames?.indicator, className)}
      />
    );
  },
);

export const TabsIndicator = forwardRef<HTMLSpanElement, TabsIndicatorProps>(function TabsIndicator(
  { className, ...props },
  ref,
) {
  const { classNames, variant, size, orientation } = useContext(TabsStyleContext);
  if (variant === "pill") {
    return <PillTabsIndicator {...props} ref={ref} className={className} />;
  }
  return (
    <BaseTabs.Indicator
      {...props}
      data-variant={variant}
      data-size={size}
      data-orientation={orientation}
      ref={ref}
      className={cx("kb-tabs-indicator", classNames?.indicator, className)}
    />
  );
});

export const TabsList = forwardRef<HTMLDivElement, TabsListProps>(function TabsList(
  { activateOnFocus = true, loopFocus = true, showIndicator = true, className, children, ...props },
  ref,
) {
  const { classNames, variant, size, orientation } = useContext(TabsStyleContext);
  const hasExplicitIndicator = Children.toArray(children).some(
    (child) => isValidElement(child) && child.type === TabsIndicator,
  );
  const list = (
    <BaseTabs.List
      {...props}
      data-variant={variant}
      data-size={size}
      data-orientation={orientation}
      ref={ref}
      activateOnFocus={activateOnFocus}
      loopFocus={loopFocus}
      className={cx("kb-tabs-list", classNames?.list, className)}
    >
      {children}
      {showIndicator && !hasExplicitIndicator ? <TabsIndicator /> : null}
    </BaseTabs.List>
  );
  if (variant === "pill") {
    return (
      <div className="kb-tabs-tray" data-kb-surface="recessed" data-orientation={orientation}>
        {list}
      </div>
    );
  }
  return list;
});

export const TabsTab = forwardRef<HTMLButtonElement, TabsTabProps>(function TabsTab(
  { value, disabled = false, icon, badge, className, children, ...props },
  ref,
) {
  const { classNames, variant, size, orientation } = useContext(TabsStyleContext);
  return (
    <BaseTabs.Tab
      {...props}
      data-variant={variant}
      data-size={size}
      data-orientation={orientation}
      ref={ref}
      value={value}
      disabled={disabled}
      className={cx("kb-tabs-tab", classNames?.tab, className)}
    >
      {icon != null ? (
        <span className={cx("kb-tabs-tab-icon", classNames?.tabIcon)} aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span className={cx("kb-tabs-tab-label", classNames?.tabLabel)}>{children}</span>
      {badge != null ? (
        <span className={cx("kb-tabs-tab-badge", classNames?.tabBadge)}>{badge}</span>
      ) : null}
    </BaseTabs.Tab>
  );
});

export const TabsPanel = forwardRef<HTMLDivElement, TabsPanelProps>(function TabsPanel(
  { value, keepMounted = false, className, children, ...props },
  ref,
) {
  const { classNames, variant, size, orientation } = useContext(TabsStyleContext);
  return (
    <BaseTabs.Panel
      {...props}
      data-variant={variant}
      data-size={size}
      data-orientation={orientation}
      ref={ref}
      value={value}
      keepMounted={keepMounted}
      className={cx("kb-tabs-panel", classNames?.panel, className)}
    >
      {children}
    </BaseTabs.Panel>
  );
});

const TabsRoot = forwardRef<HTMLDivElement, TabsProps>(function Tabs(
  {
    value,
    defaultValue,
    onValueChange,
    orientation = "horizontal",
    variant = "line",
    size = "md",
    className,
    classNames,
    children,
    ...props
  },
  ref,
) {
  return (
    <TabsStyleContext.Provider value={{ classNames, variant, size, orientation }}>
      <BaseTabs.Root
        {...props}
        ref={ref}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
        orientation={orientation}
        data-variant={variant}
        data-size={size}
        className={cx("kb-tabs", classNames?.root, className)}
      >
        {children}
      </BaseTabs.Root>
    </TabsStyleContext.Provider>
  );
});

export const Tabs = Object.assign(TabsRoot, {
  List: TabsList,
  Tab: TabsTab,
  Indicator: TabsIndicator,
  Panel: TabsPanel,
});
