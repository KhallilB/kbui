import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, type SyntheticEvent } from "react";
import { describe, expect, test } from "vitest";
import { Avatar, type AvatarShape } from "./Avatar";

const shapes: AvatarShape[] = ["circle", "square", "rounded", "hexagon", "diamond"];

describe("Avatar", () => {
  test.each(shapes)("exposes %s shape without changing accessible identity", (shape) => {
    render(<Avatar name="Maya Chen" shape={shape} />);
    expect(screen.getByRole("img", { name: "Maya Chen" })).toHaveAttribute("data-shape", shape);
    expect(screen.getByText("MC")).toBeInTheDocument();
  });
  test("shape changes preserve photo state and its native request", () => {
    const { container, rerender } = render(<Avatar name="Maya Chen" src="/maya.jpg" />);
    const root = screen.getByRole("img", { name: "Maya Chen" });
    const photo = requiredImage(container);
    fireEvent.load(photo);
    for (const shape of shapes) {
      rerender(<Avatar name="Maya Chen" src="/maya.jpg" shape={shape} />);
      expect(screen.getByRole("img", { name: "Maya Chen" })).toBe(root);
      expect(requiredImage(container)).toBe(photo);
      expect(container.querySelector(".kb-image")).toHaveAttribute("data-state", "loaded");
    }
    fireEvent.error(photo);
    rerender(<Avatar name="Maya Chen" src="/maya.jpg" shape="rounded" />);
    expect(container.querySelector(".kb-image")).toHaveAttribute("data-state", "error");
    expect(screen.getByText("MC")).toBeInTheDocument();
  });
  test("forwards native photo events with image event types", () => {
    let loaded = false;
    const onLoad = (event: SyntheticEvent<HTMLImageElement>) => {
      loaded = event.currentTarget.tagName === "IMG";
    };
    const { container } = render(<Avatar name="Maya Chen" src="/maya.jpg" onLoad={onLoad} />);
    fireEvent.load(requiredImage(container));
    expect(loaded).toBe(true);
  });
  test.each([
    ["Maya Chen", "MC"],
    ["  Ana María López  ", "AL"],
    ["Robin Ellis", "RE"],
    ["Amir Haddad", "AH"],
    ["Sora Ito", "SI"],
    ["Noor Rahman", "NR"],
    ["Alexandria Catherine Montgomery", "AM"],
    ["Jean-Luc Picard", "JP"],
    ["Zoë Dupré", "ZD"],
    ["Élodie Brun", "ÉB"],
    ["Søren Lind", "SL"],
    ["İpek Yılmaz", "İY"],
    ["李小龙", "李"],
    ["山田 太郎", "山太"],
    ["김 하늘", "김하"],
    ["أميرة خالد", "أخ"],
    ["נועה כהן", "נכ"],
    ["Chiwetel Ejiofor", "CE"],
    ["Björk", "B"],
    ["Prince", "P"],
    ["", "?"],
  ])("names %s and derives fallback %s", (name, initials) => {
    render(<Avatar name={name} />);
    expect(screen.getByRole("img", { name: name.trim() || "Unknown person" })).toBeInTheDocument();
    expect(screen.getByText(initials)).toBeInTheDocument();
  });
  test.each([
    ["North Studio", "N"],
    ["Studio 04", "04"],
    ["Field Notes", "FN"],
  ])("uses supplied mark for %s", (name, initials) => {
    render(<Avatar name={name} initials={initials} />);
    expect(screen.getByRole("img", { name })).toHaveTextContent(initials);
  });
  test("preserves identity after failure and resets for another person", () => {
    const { container, rerender } = render(
      <Avatar name="Maya Chen" initials="M" src="/maya.jpg" />,
    );
    expect(screen.getByText("M")).toBeInTheDocument();
    fireEvent.error(requiredImage(container));
    expect(screen.getByRole("img", { name: "Maya Chen" })).toBeInTheDocument();
    expect(container.querySelector(".kb-image")).toHaveAttribute("data-state", "error");
    rerender(<Avatar name="Robin Ellis" src="/robin.jpg" />);
    expect(screen.getByRole("img", { name: "Robin Ellis" })).toBeInTheDocument();
    expect(screen.getByText("RE")).toBeInTheDocument();
    expect(container.querySelector(".kb-image")).toHaveAttribute("data-state", "loading");
  });
  test("supports decorative identity and forwards root ref", () => {
    const ref = createRef<HTMLSpanElement>();
    render(
      <Avatar ref={ref} name="Maya Chen" decorative size="lg" shape="square" className="custom" />,
    );
    expect(screen.queryByRole("img")).toBeNull();
    expect(ref.current).toHaveAttribute("aria-hidden", "true");
    expect(ref.current).toHaveAttribute("data-size", "lg");
    expect(ref.current).toHaveAttribute("data-shape", "square");
    expect(ref.current).toHaveClass("custom");
  });
});

function requiredImage(container: HTMLElement): HTMLImageElement {
  const image = container.querySelector("img");
  if (!image) throw new Error("Expected a native image request");
  return image;
}

test("initials preserve combining marks and joined emoji", () => {
  render(<Avatar name={"e\u0301mile 👩🏽‍💻"} />);
  expect(screen.getByText("E\u0301👩🏽‍💻")).toBeInTheDocument();
});
