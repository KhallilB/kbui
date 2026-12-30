import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useResinSurface } from "./useResinSurface";

const scaleOf = (label: HTMLElement) => Number(/scale\(([^)]+)\)/.exec(label.style.transform)?.[1]);
const frames = new Map<number, FrameRequestCallback>();
let serial = 0;
const clear = vi.fn();
const draw = vi.fn();
const copy = vi.fn();
const scissor = vi.fn();
const surfaceKeys = Array.from({ length: 24 }, (_, index) => `surface-${index}`);
const gl = {
  createShader: () => ({}),
  createProgram: () => ({}),
  createBuffer: () => ({}),
  getShaderParameter: () => true,
  getProgramParameter: () => true,
  getUniformLocation: () => ({}),
  getAttribLocation: () => 0,
  shaderSource: vi.fn(),
  compileShader: vi.fn(),
  attachShader: vi.fn(),
  linkProgram: vi.fn(),
  deleteShader: vi.fn(),
  deleteProgram: vi.fn(),
  deleteBuffer: vi.fn(),
  bindBuffer: vi.fn(),
  bufferData: vi.fn(),
  enableVertexAttribArray: vi.fn(),
  vertexAttribPointer: vi.fn(),
  enable: vi.fn(),
  disable: vi.fn(),
  blendFunc: vi.fn(),
  clearColor: vi.fn(),
  clear,
  viewport: vi.fn(),
  scissor,
  drawArrays: draw,
  useProgram: vi.fn(),
  uniform1f: vi.fn(),
  uniform2f: vi.fn(),
  uniform3fv: vi.fn(),
  uniform4fv: vi.fn(),
  getExtension: vi.fn(),
  isContextLost: () => false,
};
let context: HTMLCanvasElement | undefined;
let available = true;
let media: Map<string, EventTarget & { matches: boolean }>;
const webgl = vi.fn((canvas: HTMLCanvasElement) => {
  context = canvas;
  return available ? gl : null;
});
function frame(time: number) {
  const callbacks = [...frames.values()];
  frames.clear();
  act(() => {
    for (const callback of callbacks) callback(time);
  });
}

function Surface() {
  const ref = useRef<HTMLButtonElement>(null);
  const { handlers, activeMode, labelStyle } = useResinSurface(ref, { material: "raised" });
  return (
    <button {...handlers} ref={ref} type="button">
      <span style={labelStyle}>{activeMode}</span>
    </button>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  available = true;
  media = new Map();
  vi.stubGlobal("matchMedia", (query: string) => {
    if (!media.has(query)) media.set(query, Object.assign(new EventTarget(), { matches: false }));
    return media.get(query);
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ x: 40, y: 60, width: 80, height: 32 }),
  );
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frames.set(++serial, callback);
    return serial;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    frames.delete(id);
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
    type: string,
  ) {
    return (type === "2d"
      ? { clearRect: vi.fn(), drawImage: copy }
      : webgl(this)) as unknown as RenderingContext;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  frames.clear();
});

test("25 surfaces across two planes allocate one WebGL context and release both canvases", () => {
  const { unmount, rerender } = render(
    <>
      <main>
        {surfaceKeys.map((key) => (
          <Surface key={key} />
        ))}
      </main>
      <aside data-kb-overlay-surface>
        <Surface />
      </aside>
    </>,
  );
  frame(16);
  expect(screen.getAllByRole("button", { name: "webgl" })).toHaveLength(25);
  expect(webgl).toHaveBeenCalledTimes(1);
  expect(document.querySelectorAll("[data-kb-resin-compositor]")).toHaveLength(2);
  expect(scissor).toHaveBeenCalledWith(26, window.innerHeight - 106, 108, 60);
  expect(draw).toHaveBeenCalledTimes(25);
  expect(copy).toHaveBeenCalledTimes(2);
  rerender(
    <main>
      <Surface key={surfaceKeys[0]} />
    </main>,
  );
  expect(document.querySelector('[data-kb-resin-compositor="overlay"]')).toBeNull();
  unmount();
  expect(document.querySelector("[data-kb-resin-compositor]")).toBeNull();
  expect(frames.size).toBe(0);
});

test("keeps a surface visible when a positioned ancestor paints over the base canvas", () => {
  render(
    <>
      <main style={{ position: "relative", background: "#fff" }}>
        <Surface />
      </main>
      <Surface />
    </>,
  );
  frame(16);
  expect(screen.getByRole("button", { name: "css" })).toBeVisible();
  expect(screen.getByRole("button", { name: "webgl" })).toBeVisible();
});

const painted = { background: "#fff" };
const layers = [
  ["position", { position: "relative" }],
  ["will-change", { willChange: "transform, color" }],
  ["containment", { contain: "paint" }],
  ["content visibility", { contentVisibility: "auto" }],
  ["a view transition name", { viewTransitionName: "panel" }],
  ["3D space", { transformStyle: "preserve-3d" }],
] as const;

test.each(layers)("uses CSS when %s lifts a painted child over the base canvas", (_, style) => {
  render(
    <main style={style}>
      <div style={painted}>
        <Surface />
      </div>
    </main>,
  );
  frame(16);
  expect(screen.getByRole("button", { name: "css" })).toBeVisible();
});

test.each(layers)("keeps WebGL when %s lifts nothing painted around the surface", (_, style) => {
  render(
    <main style={painted}>
      <div style={style}>
        <Surface />
      </div>
    </main>,
  );
  frame(16);
  expect(screen.getByRole("button", { name: "webgl" })).toBeVisible();
});

test.each(["clipPath", "maskImage", "mixBlendMode", "translate", "rotate", "scale"])(
  "uses CSS when an ancestor sets %s, which the shared canvas cannot follow",
  (property) => {
    const values: Record<string, string> = {
      clipPath: "inset(0)",
      maskImage: "linear-gradient(#000, #000)",
      mixBlendMode: "multiply",
      translate: "1px",
      rotate: "1deg",
      scale: "1.1",
    };
    render(
      <main style={{ [property]: values[property] }}>
        <Surface />
      </main>,
    );
    frame(16);
    expect(screen.getByRole("button", { name: "css" })).toBeVisible();
  },
);

test.each([
  ["opacity", "css"],
  ["transform", "css"],
  ["color", "webgl"],
])("a filling %s animation around a painted child resolves to %s", (property, mode) => {
  render(
    <main data-testid="animated">
      <div style={painted}>
        <Surface />
      </div>
    </main>,
  );
  screen.getByTestId("animated").getAnimations = () =>
    [{ effect: { getKeyframes: () => [{ [property]: "initial" }] } }] as unknown as Animation[];
  frame(16);
  expect(screen.getByRole("button", { name: mode })).toBeVisible();
});

test.each(["disabled", "data-disabled"])(
  "follows layout changes when an ancestor gains %s",
  async (attribute) => {
    render(
      <>
        <style>{`[${attribute}] > div { opacity: 0.5 }`}</style>
        <section data-testid="group">
          <div>
            <Surface />
          </div>
        </section>
      </>,
    );
    frame(16);
    expect(screen.getByRole("button", { name: "webgl" })).toBeVisible();
    await act(async () => screen.getByTestId("group").setAttribute(attribute, ""));
    frame(32);
    expect(screen.getByRole("button", { name: "css" })).toBeVisible();
  },
);

test("sleeps after one static paint and wakes on focus", () => {
  render(<Surface />);
  frame(16);
  expect(frames.size).toBe(0);
  act(() => screen.getByRole("button").focus());
  expect(frames.size).toBe(1);
  for (let time = 32; frames.size && time < 6000; time += 16) frame(time);
  expect(frames.size).toBe(0);
});

test.each(["(prefers-reduced-motion: reduce)", "(forced-colors: active)"])(
  "falls back and wakes on preference changes for %s",
  (query) => {
    const preference = window.matchMedia(query) as unknown as EventTarget & { matches: boolean };
    preference.matches = true;
    render(<Surface />);
    expect(screen.getByRole("button", { name: "css" })).toHaveAttribute(
      "data-kb-resin-mode",
      "css",
    );
    expect(webgl).not.toHaveBeenCalled();
    act(() => {
      preference.matches = false;
      preference.dispatchEvent(new Event("change"));
    });
    frame(16);
    expect(screen.getByRole("button", { name: "webgl" })).toBeInTheDocument();
  },
);

test("falls back for missing WebGL and an off depth scope", () => {
  available = false;
  const { unmount } = render(<Surface />);
  frame(16);
  expect(screen.getByRole("button", { name: "css" })).toBeInTheDocument();
  unmount();
  webgl.mockClear();
  render(
    <div data-kb-depth="off">
      <Surface />
    </div>,
  );
  frame(32);
  expect(screen.getByRole("button", { name: "css" })).toBeInTheDocument();
  expect(webgl).not.toHaveBeenCalled();
});

test("falls back on context loss and restores the same context", () => {
  render(<Surface />);
  frame(16);
  const event = new Event("webglcontextlost", { cancelable: true });
  act(() => {
    context?.dispatchEvent(event);
  });
  expect(event.defaultPrevented).toBe(true);
  expect(screen.getByRole("button", { name: "css" })).toBeInTheDocument();
  act(() => {
    context?.dispatchEvent(new Event("webglcontextrestored"));
  });
  frame(32);
  expect(screen.getByRole("button", { name: "webgl" })).toBeInTheDocument();
  expect(webgl).toHaveBeenCalledTimes(1);
});

test("only the front portal paints, then hands the plane back without creating a context", () => {
  function Portals({ front }: { front: boolean }) {
    return (
      <>
        <aside aria-label="back" data-kb-overlay-surface>
          <Surface />
        </aside>
        {front && (
          <aside aria-label="front" data-kb-overlay-surface>
            <Surface />
          </aside>
        )}
      </>
    );
  }
  const { rerender } = render(<Portals front />);
  frame(16);
  const front = screen.getByRole("complementary", { name: "front" });
  const back = screen.getByRole("complementary", { name: "back" });
  const overlay = '[data-kb-resin-compositor="overlay"]';
  expect(front.querySelector(overlay)).toBeInTheDocument();
  expect(within(back).getByRole("button", { name: "css" })).toBeInTheDocument();
  rerender(<Portals front={false} />);
  frame(32);
  expect(back.querySelector(overlay)).toBeInTheDocument();
  expect(within(back).getByRole("button", { name: "webgl" })).toBeInTheDocument();
  expect(webgl).toHaveBeenCalledTimes(1);
});

test("press re-engages on re-entry and the release wave keeps the frame loop awake", () => {
  render(<Surface />);
  frame(16);
  const button = screen.getByRole("button", { name: "webgl" });
  const label = screen.getByText("webgl");
  const pointer = {
    pointerId: 1,
    pointerType: "mouse",
    isPrimary: true,
    button: 0,
    clientX: 60,
    clientY: 70,
  };
  fireEvent.pointerDown(button, pointer);
  frame(32);
  frame(500);
  expect(label.style.transform).toMatch(/^translate3d\(0, .+px, 0\) scale\(0\.992/);
  fireEvent.pointerMove(window, { ...pointer, clientX: 180 });
  frame(1000);
  expect(scaleOf(label)).toBeCloseTo(1, 3);
  fireEvent.pointerMove(window, pointer);
  frame(1500);
  expect(scaleOf(label)).toBeCloseTo(0.992, 3);
  fireEvent.pointerUp(window, pointer);
  frame(2400);
  expect(scaleOf(label)).toBeCloseTo(1, 3);
  expect(frames.size).toBe(1);
  frame(6000);
  expect(frames.size).toBe(0);
});

test("clips paint at an overflow ancestor without shrinking the shader viewport", () => {
  render(
    <div data-testid="clip" style={{ overflowX: "hidden", overflowY: "hidden" }}>
      <Surface />
    </div>,
  );
  const clip = screen.getByTestId("clip");
  Object.defineProperties(clip, {
    clientWidth: { value: 48 },
    clientHeight: { value: 120 },
  });
  Object.defineProperty(clip, "getBoundingClientRect", {
    value: () => DOMRect.fromRect({ x: 36, y: 20, width: 48, height: 120 }),
  });
  frame(16);
  expect(scissor).toHaveBeenCalledWith(36, window.innerHeight - 106, 48, 60);
  expect(gl.viewport).toHaveBeenCalledWith(26, window.innerHeight - 106, 108, 60);
});

test.each(["disabled", "aria-disabled", "data-disabled", "fieldset"])(
  "releases held motion when %s changes without a pointer event",
  async (attribute) => {
    render(
      <fieldset data-testid="control-group">
        <Surface />
      </fieldset>,
    );
    frame(16);
    const button = screen.getByRole("button", { name: "webgl" });
    const label = screen.getByText("webgl");
    fireEvent.pointerDown(button, {
      pointerId: 1,
      pointerType: "mouse",
      isPrimary: true,
      button: 0,
      clientX: 60,
      clientY: 70,
    });
    frame(32);
    frame(500);
    expect(scaleOf(label)).toBeCloseTo(0.992, 3);
    await act(async () => {
      if (attribute === "fieldset")
        screen.getByTestId("control-group").setAttribute("disabled", "");
      else button.setAttribute(attribute, "true");
    });
    frame(1500);
    expect(scaleOf(label)).toBeCloseTo(1, 3);
  },
);

test("magnetic proximity wakes the compositor within 52px and sleeps after settling", () => {
  render(<Surface />);
  frame(16);
  expect(frames.size).toBe(0);
  // Button rect is (40..120, 60..92); pointer at (20, 76) is 20px away (< 52px).
  fireEvent.pointerMove(window, { clientX: 20, clientY: 76, pointerType: "mouse" });
  expect(frames.size).toBe(1);
  for (let time = 32; frames.size && time < 4000; time += 16) frame(time);
  expect(frames.size).toBe(0);
  // Moving far away clears proximity and settles back to idle.
  fireEvent.pointerMove(window, { clientX: 400, clientY: 400, pointerType: "mouse" });
  expect(frames.size).toBe(1);
  for (let time = 4016; frames.size && time < 8000; time += 16) frame(time);
  expect(frames.size).toBe(0);
});

test("overlay surfaces re-measure and stay awake while the overlay host is animating", () => {
  render(
    <aside aria-label="popover" data-kb-overlay-surface="">
      <Surface />
    </aside>,
  );
  const host = screen.getByRole("complementary", { name: "popover" });
  let running = true;
  Object.defineProperty(host, "getAnimations", {
    value: () => (running ? [{ playState: "running" }] : []),
    configurable: true,
  });
  frame(16);
  expect(frames.size).toBe(1);
  running = false;
  frame(32);
  expect(frames.size).toBe(0);
});

test("the base canvas covers only its surfaces, on whole device pixels", () => {
  vi.stubGlobal("devicePixelRatio", 1.25);
  render(<Surface />);
  const button = screen.getByRole("button");
  frame(16);
  const canvas = document.querySelector<HTMLCanvasElement>('[data-kb-resin-compositor="base"]');
  // The button and its bleed span 26-134 by 46-106, rounded out to the 20px grid.
  expect(canvas).toHaveStyle({ left: "20px", top: "40px", width: "120px", height: "80px" });
  expect([canvas?.width, canvas?.height]).toEqual([150, 100]);
  expect(copy).toHaveBeenLastCalledWith(context, -25, -50);
  Object.defineProperty(button, "getBoundingClientRect", {
    value: () => DOMRect.fromRect({ x: -20, y: 60, width: 80, height: 32 }),
  });
  fireEvent.scroll(window);
  frame(32);
  expect(canvas).toHaveStyle({ left: "0px", top: "40px", width: "80px", height: "80px" });
});

test("an animating overlay repaints the base canvas only when a base surface changes", () => {
  render(
    <>
      <main>
        <Surface />
      </main>
      <aside aria-label="popover" data-kb-overlay-surface="">
        <Surface />
      </aside>
    </>,
  );
  const host = screen.getByRole("complementary", { name: "popover" });
  const base = within(screen.getByRole("main")).getByRole("button");
  let x = 40;
  Object.defineProperty(host, "getAnimations", { value: () => [{ playState: "running" }] });
  Object.defineProperty(within(host).getByRole("button"), "getBoundingClientRect", {
    value: () => DOMRect.fromRect({ x: x++, y: 60, width: 80, height: 32 }),
  });
  const copies = (time: number) => {
    copy.mockClear();
    frame(time);
    return copy.mock.calls.length;
  };
  expect(copies(16)).toBe(2);
  expect(copies(32)).toBe(1);
  // A finished child animation re-measures every surface; unchanged ones still need no repaint.
  fireEvent(host, new Event("animationend", { bubbles: true }));
  expect(copies(48)).toBe(1);
  Object.defineProperty(base, "getBoundingClientRect", {
    value: () => DOMRect.fromRect({ x: 40, y: 90, width: 80, height: 32 }),
  });
  fireEvent.scroll(window);
  expect(copies(64)).toBe(2);
  act(() => base.focus());
  expect(copies(80)).toBe(2);
});

test.each(["transitionend", "animationend"])(
  "%s inside the page re-measures surfaces once motion stops",
  (type) => {
    render(
      <aside aria-label="popover" data-kb-overlay-surface="">
        <Surface />
      </aside>,
    );
    frame(16);
    frame(32);
    expect(frames.size).toBe(0);
    fireEvent(screen.getByRole("complementary"), new Event(type, { bubbles: true }));
    expect(frames.size).toBe(1);
  },
);

test("unmounting the last surface tears down compositor layers and remounts cleanly without stale listeners", () => {
  const first = render(<Surface />);
  frame(16);
  expect(document.querySelector('[data-kb-resin-compositor="base"]')).toBeInTheDocument();
  expect(frames.size).toBe(0);

  first.unmount();
  expect(document.querySelector('[data-kb-resin-compositor="base"]')).toBeNull();
  // Pointer move after unmount must not schedule frames on a stale listener.
  fireEvent.pointerMove(window, { clientX: 60, clientY: 70, pointerType: "mouse" });
  expect(frames.size).toBe(0);

  const second = render(<Surface />);
  frame(32);
  expect(document.querySelector('[data-kb-resin-compositor="base"]')).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "webgl" })).toBeInTheDocument();
  second.unmount();
  expect(document.querySelector('[data-kb-resin-compositor="base"]')).toBeNull();
});

test.each(["data-kb-theme", "data-kb-scheme", "data-complete"])(
  "mutating %s on documentElement wakes the compositor to repaint resin core",
  async (attribute) => {
    render(<Surface />);
    frame(16);
    expect(frames.size).toBe(0);
    await act(async () => {
      document.documentElement.setAttribute(attribute, "cobalt");
    });
    expect(frames.size).toBe(1);
    document.documentElement.removeAttribute(attribute);
  },
);

test("switches renderer at the closest scope and preserves sibling registrations", async () => {
  render(
    <main data-kb-renderer="css">
      <section>
        <Surface />
      </section>
      <Surface />
    </main>,
  );
  const main = screen.getByRole("main");
  const [first, second] = screen.getAllByRole("button") as [HTMLElement, HTMLElement];
  const region = first.closest("section") as HTMLElement;
  frame(16);
  expect(webgl).not.toHaveBeenCalled();
  expect(document.querySelector("canvas")).toBeNull();

  await act(async () => {
    region.dataset.kbRenderer = "auto";
  });
  frame(32);
  expect(first).toHaveAttribute("data-kb-resin-mode", "webgl");
  expect(second).toHaveAttribute("data-kb-resin-mode", "css");
  await act(async () => {
    main.removeAttribute("data-kb-renderer");
  });
  frame(48);
  expect(second).toHaveAttribute("data-kb-resin-mode", "webgl");
  await act(async () => {
    first.dataset.kbRenderer = "css";
  });
  frame(64);
  expect(first).toHaveAttribute("data-kb-resin-mode", "css");
  expect(second).toHaveAttribute("data-kb-resin-mode", "webgl");
  expect(webgl).toHaveBeenCalledTimes(1);
  await act(async () => {
    main.dataset.kbRenderer = "css";
  });
  expect(document.querySelector("canvas")).toBeNull();
  expect(frames.size).toBe(0);
});

test.each(["(forced-colors: active)", "(prefers-reduced-motion: reduce)"])(
  "auto respects %s",
  (query) => {
    media.set(query, Object.assign(new EventTarget(), { matches: true }));
    render(
      <main data-kb-renderer="css">
        <section data-kb-renderer="auto">
          <Surface />
        </section>
      </main>,
    );
    frame(16);
    expect(webgl).not.toHaveBeenCalled();
    expect(screen.getByRole("button")).toHaveAttribute("data-kb-resin-mode", "css");
  },
);

test("auto checks live forced colors before the preference event arrives", async () => {
  render(
    <main data-kb-renderer="css">
      <Surface />
    </main>,
  );
  const button = screen.getByRole("button");
  const forced = media.get("(forced-colors: active)");
  if (!forced) throw new Error("Expected a forced colors subscription");
  await act(async () => {
    forced.matches = true;
    button.dataset.kbRenderer = "auto";
  });
  frame(16);
  expect(webgl).not.toHaveBeenCalled();
  act(() => {
    forced.dispatchEvent(new Event("change"));
  });
  act(() => {
    forced.matches = false;
    forced.dispatchEvent(new Event("change"));
  });
  frame(32);
  expect(button).toHaveAttribute("data-kb-resin-mode", "webgl");
});

test("a mounted host follows moves between renderer scopes without resetting siblings", async () => {
  const { unmount } = render(
    <>
      <main>
        <section>
          <Surface />
        </section>
        <Surface />
      </main>
      <aside data-kb-renderer="css" />
    </>,
  );
  const source = screen.getByRole("main");
  const destination = screen.getByRole("complementary");
  const host = source.querySelector("section") as HTMLElement;
  const moved = within(host).getByRole("button");
  const sibling = screen.getAllByRole("button")[1];
  frame(16);
  expect(moved.dataset.kbResinMode).toBe("webgl");
  await act(async () => {
    destination.append(host);
  });
  frame(32);
  expect(moved.dataset.kbResinMode).toBe("css");
  expect(sibling).toHaveAttribute("data-kb-resin-mode", "webgl");
  await act(async () => {
    destination.dataset.kbRenderer = "auto";
  });
  frame(48);
  expect(moved.dataset.kbResinMode).toBe("webgl");
  await act(async () => {
    destination.dataset.kbRenderer = "css";
  });
  expect(moved.dataset.kbResinMode).toBe("css");
  await act(async () => {
    source.append(host);
  });
  frame(64);
  expect(moved.dataset.kbResinMode).toBe("webgl");
  await act(async () => {
    host.remove();
  });
  await act(async () => {
    destination.append(host);
  });
  frame(80);
  expect(moved.dataset.kbResinMode).toBe("css");
  await act(async () => {
    source.append(host);
  });
  frame(96);
  expect(moved.dataset.kbResinMode).toBe("webgl");
  expect(webgl).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => {
    destination.append(host);
  });
  expect(frames.size).toBe(0);
  expect(document.querySelector("canvas")).toBeNull();
});
