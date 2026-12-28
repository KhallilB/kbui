import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, within } from "storybook/test";
import { Recipes } from "../site/Recipes";

const meta = {
  title: "Site/Recipes",
  component: Recipes,
  args: { siteRoot: "../", storybookRoot: "./", search: "" },
  parameters: { layout: "fullscreen" },
  afterEach: async ({ canvasElement }) => {
    expect(canvasElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
} satisfies Meta<typeof Recipes>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Directory: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(canvas.getByRole("heading", { level: 1, name: "Demos" })).toBeVisible();
    const demos = within(canvas.getByRole("list", { name: "Available demos" }));
    expect(demos.getByRole("link", { name: "ListDetail" })).toHaveAttribute(
      "href",
      "../recipes/?recipe=listdetail",
    );
    expect(demos.getByRole("link", { name: "Inbox" })).toHaveAttribute(
      "href",
      "../recipes/?recipe=inbox",
    );
    expect(demos.getByRole("link", { name: "RequestIntake" })).toHaveAttribute(
      "href",
      "../recipes/?recipe=requestintake",
    );
    for (const name of ["PageHeader", "FormSection"])
      expect(demos.queryByRole("link", { name })).toBeNull();
    const navigation = within(canvas.getByRole("navigation", { name: "Main navigation" }));
    expect(navigation.getByRole("link", { name: "Demos" })).toHaveAttribute("aria-current", "page");
    expect(canvas.getByRole("heading", { name: "What each part provides" })).toBeVisible();
  },
};

export const ListDetail: Story = {
  args: { search: "?recipe=listdetail" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(canvas.getByRole("heading", { level: 1, name: "ListDetail" })).toBeVisible();
    expect(canvas.getByRole("link", { name: "Open in Storybook" })).toHaveAttribute(
      "href",
      "./?path=/docs/recipes-listdetail--docs",
    );
    const used = within(canvas.getByRole("navigation", { name: "Components used" }));
    expect(used.getByRole("link", { name: "Input" })).toHaveAttribute(
      "href",
      "../components/?component=input",
    );
    expect(used.getByRole("link", { name: "PageHeader" })).toHaveAttribute(
      "href",
      "../components/?component=pageheader",
    );
    expect(canvas.getByRole("link", { name: "Long Content" })).toHaveAttribute(
      "href",
      "../recipes/?recipe=listdetail&state=recipes-listdetail--long-content",
    );
    expect(canvas.getByRole("link", { name: "View source on GitHub" })).toHaveAttribute(
      "href",
      "https://github.com/KhallilB/kbui/blob/main/apps/storybook/recipes/ListDetail.tsx",
    );
    expect(canvas.queryByRole("button", { name: "Copy code" })).toBeNull();
  },
};

export const RetiredRecipe: Story = {
  args: {
    search: "?recipe=pageheader&state=recipes-pageheader--pending&theme=dark",
    hash: "#usage",
    replaceLocation: fn(),
  },
  play: async ({ args, canvasElement }) => {
    const component = "../components/?component=pageheader&theme=dark#usage";
    expect(args.replaceLocation).toHaveBeenCalledWith(component);
    const canvas = within(canvasElement);
    expect(canvas.getByRole("heading", { level: 1, name: "Recipe moved" })).toBeVisible();
    expect(canvas.getByRole("link", { name: "Open the component" })).toHaveAttribute(
      "href",
      component,
    );
  },
};

export const MissingRecipe: Story = {
  args: { search: "?recipe=missing" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(canvas.getByRole("heading", { level: 1, name: "Demo unavailable" })).toBeVisible();
    expect(canvas.getByRole("link", { name: "Browse demos" })).toHaveAttribute(
      "href",
      "../recipes/",
    );
  },
};
