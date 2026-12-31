import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, fn, waitFor, within } from "storybook/test";
import {
  expectRejection,
  expectSilentRecovery,
  expectValidation,
  held,
  settleAway,
} from "../stories/list-detail-flow/commit-scenarios";
import { controls, Harness } from "../stories/list-detail-flow/harness";
import { type CommitResult, Inbox, type InboxThread } from "./Inbox";
import { ReviewReading as ReviewReadingDemo } from "./ReviewReading";

const meta = {
  title: "Demos/Inbox",
  // Keeps published story links working.
  id: "recipes-inbox",
  component: Inbox,
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  beforeEach: () => {
    if (import.meta.env.MODE !== "test") return;
    const original = window.location.href;
    const url = new URL(original);
    url.searchParams.delete("message");
    window.history.replaceState(null, "", url);
    return () => window.history.replaceState(null, "", original);
  },
  afterEach: ({ canvasElement }) => {
    expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth + 1);
  },
} satisfies Meta<typeof Inbox>;
export default meta;
type Story = StoryObj<typeof meta>;

const failed = "Reply could not be sent. Your draft is safe; try again.";
const offline = () => Promise.reject(new Error("offline"));

export const Correspondence: Story = {
  play: async ({ canvasElement, userEvent }) => {
    if (
      import.meta.env.MODE !== "test" &&
      new URL(window.location.href).searchParams.has("message")
    )
      return;
    const canvas = within(canvasElement);
    const row = canvas.getByRole("button", { name: /Mara Ellis.*Notes from the coast/ });
    row.focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("heading", { name: "Notes from the coast" })).toHaveFocus();
    expect(new URL(window.location.href).searchParams.get("message")).toBe("coast");
    if (row.getClientRects().length) {
      await userEvent.click(row);
      await expect(canvas.getByRole("heading", { name: "Notes from the coast" })).toHaveFocus();
    }
    await userEvent.click(canvas.getByRole("button", { name: "Show sender details" }));
    await expect(canvas.getByRole("complementary", { name: "Sender details" })).toHaveTextContent(
      "Mara Ellis",
    );
    await userEvent.click(canvas.getByRole("button", { name: "Hide sender details" }));
    expect(canvas.queryByRole("complementary", { name: "Sender details" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Show sender details" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
    await expect(row).toHaveFocus();
    expect(new URL(window.location.href).searchParams.has("message")).toBe(false);
  },
};

export const ReplyAndDrafts: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis.*Notes from the coast/ }));
    await userEvent.click(canvas.getByRole("button", { name: /^Reply$/ }));
    const reply = canvas.getByRole("textbox", { name: "Your reply" });
    await expect(reply).toHaveFocus();
    expect(reply).toHaveClass("kb-textarea-control");
    expect(reply).toBeRequired();
    expect(reply).toHaveAttribute("rows", "5");
    expect(reply).toHaveAttribute("aria-invalid", "false");
    await userEvent.type(reply, "   ");
    await userEvent.click(canvas.getByRole("button", { name: "Send reply" }));
    await expect(reply).toHaveFocus();
    await expect(reply).toHaveAccessibleDescription("Write a reply before sending.");
    await userEvent.clear(reply);
    const body = "Please send the contact sheet.\nKeep São Tomé in the caption.";
    await userEvent.type(reply, body);
    await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
    await expect(canvas.getByRole("button", { name: /Mara Ellis.*Draft/ })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /Jon Bell/ }));
    expect(canvas.queryByRole("textbox", { name: "Your reply" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
    await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis/ }));
    await expect(canvas.getByRole("textbox", { name: "Your reply" })).toHaveValue(body);
    await userEvent.click(canvas.getByRole("button", { name: "Send reply" }));
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Reply added to Notes from the coast for this session.",
    );
    await expect(canvas.getByRole("button", { name: /^Reply$/ })).toHaveFocus();
    expect(
      canvas.getByRole("article", { name: "Your reply 1" }).querySelector("p")?.textContent,
    ).toBe(body);
  },
};

export const DeliveryRecovery: Story = {
  args: {
    commit: async () => {
      throw new Error("offline");
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis/ }));
    await userEvent.click(canvas.getByRole("button", { name: /^Reply$/ }));
    await userEvent.type(canvas.getByRole("textbox", { name: "Your reply" }), "Keep this draft.");
    await userEvent.click(canvas.getByRole("button", { name: "Send reply" }));
    await waitFor(() => expect(canvas.getByText(failed)).toBeVisible());
    await expect(canvas.getByRole("textbox", { name: "Your reply" })).toHaveValue(
      "Keep this draft.",
    );
    await expect(canvas.getByRole("textbox", { name: "Your reply" })).toHaveFocus();
    expect(canvas.queryByRole("article", { name: "Your reply 1" })).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Discard draft" }));
    await expect(canvas.getByRole("button", { name: /^Reply$/ })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: /^Reply$/ }));
    await expect(canvas.getByRole("textbox", { name: "Your reply" })).toHaveValue("");
  },
};

export const FilterAndHistory: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    const search = canvas.getByRole("searchbox", { name: "Search correspondence" });
    await userEvent.type(search, "no match");
    await expect(canvas.getByRole("heading", { name: "No matching messages" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Clear search" }));
    await expect(search).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis/ }));
    await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
    await userEvent.type(search, "Jon");
    window.history.back();
    await waitFor(() =>
      expect(canvas.getByRole("heading", { name: "Notes from the coast" })).toHaveFocus(),
    );
    await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
    await expect(search).toHaveFocus();
    await expect(search).toHaveValue("Jon");
  },
};

export const MissingMessage: Story = {
  args: { initialThreadId: "missing" },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Message unavailable" })).toHaveFocus();
    await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
    await expect(canvas.getByRole("searchbox", { name: "Search correspondence" })).toHaveFocus();
  },
};

export const EmptyInbox: Story = {
  args: { threads: [] },
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByRole("heading", { name: "No correspondence yet" }),
    ).toBeVisible();
  },
};

export const LongLetter: Story = {
  args: { initialThreadId: "translation" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: /Translation notes/ })).toBeVisible();
    await expect(
      canvas.getByRole("article", { name: "Letter from Amina Okafor" }),
    ).toHaveTextContent("édition");
  },
};

type Outcome = CommitResult<"body">;

const away = {
  back: "Back to inbox",
  next: /Jon Bell/,
  heading: "A small correction to the print proof",
  success: /^Reply added to Notes from the coast\.$/,
  failure: "Reply to Mara Ellis failed. Draft retained.",
};

type Context = Parameters<NonNullable<Story["play"]>>[0];

/** Opens Mara's letter, starts a reply and returns its field. */
async function replyFirst(
  { canvasElement, userEvent }: Context,
  text = "Please send the contact sheet.",
) {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis/ }));
  await userEvent.click(canvas.getByRole("button", { name: /^Reply$/ }));
  const field = canvas.getByRole("textbox", { name: "Your reply" });
  await userEvent.type(field, text);
  return field;
}

function send({ canvasElement, userEvent }: Context) {
  return userEvent.click(within(canvasElement).getByRole("button", { name: "Send reply" }));
}

const pendingDelivery = held<{ body: string }>();
export const PendingDelivery: Story = {
  args: { commit: pendingDelivery.commit },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    pendingDelivery.next();
    await replyFirst(context, "Sending once.");
    await send(context);
    await expect(canvas.getByRole("button", { name: "Sending reply…" })).toBeDisabled();
    await expect(canvas.getByRole("textbox", { name: "Your reply" })).toBeDisabled();
    await expect(canvas.getByRole("button", { name: "Discard draft" })).toBeDisabled();
    pendingDelivery.settle(true);
    await waitFor(() => expect(canvas.getByRole("button", { name: /^Reply$/ })).toHaveFocus());
    await expect(canvas.getAllByRole("article", { name: /Your reply/ })).toHaveLength(1);
    expect(pendingDelivery.commit).toHaveBeenCalledTimes(1);
  },
};

export const ClientValidationBlocksCommit: Story = {
  args: {
    commit: fn(async () => {}),
    validate: ({ body }) => (body.includes("tomorrow") ? { body: "Give a date, not a day." } : {}),
  },
  play: async (context) => {
    const field = await replyFirst(context, "I will send it tomorrow.");
    await send(context);
    await expectValidation(field, "Give a date, not a day.");
    await expect(field).toHaveValue("I will send it tomorrow.");
    expect(context.args.commit).not.toHaveBeenCalled();
  },
};

export const ServerErrorsActLikeValidation: Story = {
  args: { commit: fn(async () => ({ errors: { body: "Server says no" } })) },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    const field = await replyFirst(context);
    await send(context);
    await expectValidation(field, "Server says no");
    await expect(canvas.getByText("Server says no", { exact: true })).toBeVisible();
    await expect(canvas.getByRole("status")).toHaveTextContent(
      "Reply to Mara Ellis needs changes before sending.",
    );
    await expect(field).toHaveValue("Please send the contact sheet.");
    expect(canvas.queryByRole("article", { name: "Your reply 1" })).toBeNull();
    expect(canvas.queryByText(failed)).toBeNull();
  },
};

export const CommitRejectionShowsVisibleError: Story = {
  args: { commit: fn(offline) },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    const field = await replyFirst(context);
    await send(context);
    await expectRejection(canvas, field, failed, away.failure, "Please send the contact sheet.");
    await expect(field).not.toHaveAccessibleDescription(/could not be sent/);
  },
};

export const CommitSuccessAppliesAndClears: Story = {
  args: { commit: fn(async () => {}) },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await replyFirst(context);
    await send(context);
    await waitFor(() => expect(canvas.getByRole("button", { name: /^Reply$/ })).toHaveFocus());
    expect(context.args.commit).toHaveBeenCalledWith("coast", {
      body: "Please send the contact sheet.",
    });
    await expect(canvas.getByRole("article", { name: "Your reply 1" })).toHaveTextContent(
      "Please send the contact sheet.",
    );
    expect(canvas.queryByRole("textbox", { name: "Your reply" })).toBeNull();
  },
};

const leavingSuccess = held<{ body: string }>();
export const SuccessAfterLeavingKeepsFocus: Story = {
  args: { commit: leavingSuccess.commit },
  play: async (context) => {
    const { userEvent } = context;
    const canvas = within(context.canvasElement);
    leavingSuccess.next();
    await replyFirst(context);
    await send(context);
    await settleAway(canvas, userEvent, away, leavingSuccess, true);
    await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
    await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis/ }));
    await expect(canvas.getAllByRole("article", { name: /Your reply/ })).toHaveLength(1);
  },
};

const leavingFailure = held<{ body: string }>();
export const FailureAfterLeavingKeepsDraftAndError: Story = {
  args: { commit: leavingFailure.commit },
  play: async (context) => {
    const { userEvent } = context;
    const canvas = within(context.canvasElement);
    leavingFailure.next();
    await replyFirst(context, "Retain after late failure.");
    await send(context);
    const status = await settleAway(canvas, userEvent, away, leavingFailure, false);
    await expectSilentRecovery(status, async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Back to inbox" }));
      await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis/ }));
      await expect(canvas.getByRole("textbox", { name: "Your reply" })).toHaveValue(
        "Retain after late failure.",
      );
      await expect(canvas.getByText(failed)).toBeVisible();
    });
  },
};

const echoed: InboxThread[] = [
  {
    id: "coast",
    sender: "Mara Ellis",
    address: "mara@example.com",
    subject: "Notes from the coast",
    date: "30 October · 09:12",
    excerpt: "The last ferry left before the rain.",
    paragraphs: ["Hi Rowan, the last ferry left before the rain."],
    context: "Photographer · Winter issue.",
  },
];
export const EchoAfterFailedCommitKeepsDraft: Story = {
  args: { commit: fn(offline) },
  render: (args) => (
    <Harness
      records={echoed}
      render={(records) => <Inbox {...args} threads={records as InboxThread[]} />}
    />
  ),
  play: async (context) => {
    const canvas = within(context.canvasElement);
    const field = await replyFirst(context);
    await send(context);
    await waitFor(() => expect(canvas.getByText(failed)).toBeVisible());
    controls.setRecords(echoed.map((thread) => ({ ...thread })));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await expect(field).toHaveValue("Please send the contact sheet.");
    await expect(canvas.getByText(failed)).toBeVisible();
    expect(canvas.queryByRole("article", { name: /Your reply/ })).toBeNull();
  },
};

export const UnrenderedFieldErrorFocusesSubmit: Story = {
  args: {
    commit: fn(async () => {}),
    validate: () => ({ attachment: "Attach the contact sheet." }) as Record<string, string>,
  },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    await replyFirst(context);
    await send(context);
    await expect(canvas.getByRole("button", { name: "Send reply" })).toHaveFocus();
    const status = canvas.getByRole("status");
    await expect(status).toHaveTextContent("Attach the contact sheet.");
    let announced = 0;
    const observer = new MutationObserver((records) => {
      announced += records.length;
    });
    observer.observe(status, { subtree: true, childList: true, characterData: true });
    try {
      await send(context);
      await waitFor(() => expect(announced, "identical error announced again").toBeGreaterThan(0));
    } finally {
      observer.disconnect();
    }
    expect(context.args.commit).not.toHaveBeenCalled();
  },
};

export const CopyReplacesStrings: Story = {
  args: {
    copy: {
      title: "Letters",
      reply: "Answer",
      field: "Your response",
      required: "Add a response before answering.",
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Letters" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /Mara Ellis/ }));
    await userEvent.click(canvas.getByRole("button", { name: "Answer" }));
    const field = canvas.getByRole("textbox", { name: "Your response" });
    await expect(field).toHaveFocus();
    await userEvent.type(field, "   ");
    await userEvent.click(canvas.getByRole("button", { name: "Send reply" }));
    await expectValidation(field, "Add a response before answering.");
    await expect(
      canvas.getByText("Add a response before answering.", { exact: true }),
    ).toBeVisible();
  },
};

const answered: InboxThread[] = [
  {
    id: "coast",
    sender: "Mara Ellis",
    address: "mara@example.com",
    subject: "Notes from the coast",
    date: "30 October · 09:12",
    excerpt: "Twelve photographs for the winter issue.",
    paragraphs: ["I have twelve photographs for the winter issue."],
    context: "Photographer · Winter issue.",
    replies: [
      { id: "r1", body: "Contact sheet first, please.", author: "Rowan Hale" },
      { id: "r2", body: "Captions with it would help." },
    ],
  },
];

export const SavedReplies: Story = {
  args: { threads: answered, initialThreadId: "coast", commit: async () => {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const team = canvas.getByRole("article", { name: "Reply 1 from Rowan Hale" });
    await expect(within(team).getByRole("heading", { name: "Rowan Hale" })).toBeVisible();
    await expect(team).toHaveTextContent("Contact sheet first, please.");
    const own = canvas.getByRole("article", { name: "Your reply 2" });
    await expect(within(own).getByRole("heading", { name: "You" })).toBeVisible();
  },
};

export const FormErrorIsNotNeedsChanges: Story = {
  args: {
    commit: async (): Promise<Outcome> => ({ errors: { form: "Viewers can't edit this." } }),
  },
  play: async (context) => {
    const canvas = within(context.canvasElement);
    const field = await replyFirst(context);
    expect(canvas.queryByText(/stay in this session/)).toBeNull();
    await send(context);
    await waitFor(() => expect(canvas.getByRole("button", { name: "Send reply" })).toHaveFocus());
    await expect(canvas.getByText("Viewers can't edit this.")).toBeVisible();
    await expect(field).toHaveValue("Please send the contact sheet.");
    await expect(canvas.getByRole("status")).toHaveTextContent(
      /^Reply to Mara Ellis was not sent\. Viewers can't edit this\.$/,
    );
  },
};

export const LoadingThreads: Story = {
  args: { threads: [], loading: true, initialThreadId: "coast" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("Loading messages…")[0]).toBeVisible();
    expect(canvas.queryByRole("heading", { name: "Message unavailable" })).toBeNull();
    expect(canvas.queryByRole("heading", { name: "No correspondence yet" })).toBeNull();
  },
};

export const InsideAppShell: Story = {
  args: { landmark: false, header: false },
  render: (args) => (
    <main>
      <h1>Support desk</h1>
      <Inbox {...args} />
    </main>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    expect(canvas.getAllByRole("main")).toHaveLength(1);
    expect(canvas.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    await expect(canvas.getByRole("heading", { name: /^Inbox/ })).toBeVisible();
  },
};

export const ReviewReading: Story = {
  render: () => <ReviewReadingDemo />,
  play: async ({ canvasElement, userEvent }) => {
    if (import.meta.env.MODE !== "test") return;
    const canvas = within(canvasElement);
    const button = (name: string) => canvas.getByRole("button", { name });
    const press = async (name: string) => {
      button(name).focus();
      await userEvent.keyboard("{Enter}");
    };
    const question = () => canvas.getByRole("textbox", { name: "Question" });
    const questionCount = () => canvas.queryAllByRole("article", { name: "Question sent" });
    const saved = () => canvas.queryByText("Saved for this session");

    await expect(canvas.getByRole("heading", { name: "Review a reading" })).toBeVisible();
    await press("Ask about this reading");
    await expect(question()).toHaveFocus();
    await expect(question()).toHaveValue("What does the bearing temperature show?");
    await userEvent.keyboard("{End}{Backspace} on the test stand?");
    await userEvent.tab();
    await expect(button("Send question")).toHaveFocus();
    await userEvent.keyboard("{Enter}{Enter}");
    await expect(questionCount()).toHaveLength(1);
    await expect(questionCount()[0]).toHaveFocus();
    await expect(questionCount()[0]).toHaveTextContent(
      "What does the bearing temperature show on the test stand?",
    );

    await press("Pump vibration");
    await expect(questionCount()).toHaveLength(0);
    await press("Ask about this reading");
    await expect(question()).toHaveValue("What does the pump vibration show?");
    await press("Send question");
    await press("Resolve latest reply");
    await expect(canvas.getByRole("article", { name: "Reply" })).toHaveTextContent("3.2 mm/s");
    await press("Resolve earlier reply");
    await expect(button("Resolve latest reply")).toHaveAttribute("aria-disabled", "true");
    await expect(canvas.getByRole("article", { name: "Reply" })).toHaveTextContent("3.2 mm/s");
    expect(canvas.queryByText(/72 °C/)).toBeNull();
    expect(canvas.queryByRole("button", { name: /inspect.*bearing/i })).toBeNull();

    await press("Inspect pump vibration");
    await expect(canvas.getByRole("heading", { name: "Pump vibration source" })).toHaveFocus();
    await expect(canvas.getByText("3.2 mm/s", { exact: true })).toBeVisible();
    await press("Back to conversation");
    await expect(button("Inspect pump vibration")).toHaveFocus();
    await press("Remove selected source");
    await press("Inspect pump vibration");
    await expect(canvas.getByRole("heading", { name: "Source unavailable" })).toHaveFocus();
    expect(canvas.queryByText("3.2 mm/s", { exact: true })).toBeNull();
    await press("Back to conversation");

    await press("Ask about this reading");
    await press("Send question");
    await press("Ask about this reading");
    await userEvent.keyboard("{End} cancelled draft");
    await press("Cancel reply");
    await press("Cancel question");
    await expect(button("Ask about this reading")).toHaveFocus();
    await press("Resolve latest reply");
    expect(canvas.queryByRole("article", { name: "Reply" })).toBeNull();
    await press("Ask about this reading");
    expect(question()).not.toHaveValue(expect.stringContaining("cancelled draft"));
    await press("Send question");
    await press("Ask about this reading");
    await userEvent.keyboard("{End} old revision draft");
    await press("Switch to revision 2");
    await press("Resolve latest reply");
    expect(questionCount()).toHaveLength(0);
    expect(canvas.queryByRole("article", { name: "Reply" })).toBeNull();
    expect(canvas.queryByRole("button", { name: "Inspect pump vibration" })).toBeNull();
    await press("Ask about this reading");
    await expect(question()).toHaveValue("What does the pump vibration show?");
    await press("Cancel question");

    await press("Review choice");
    canvas.getByRole("radio", { name: "Request a recheck" }).focus();
    await userEvent.keyboard(" ");
    await press("Save choice");
    expect(saved()).toBeNull();
    await press("Fail save");
    await expect(canvas.getByRole("status")).toHaveTextContent("Choice was not saved");
    expect(saved()).toBeNull();
    await press("Review choice");
    await press("Review choice");
    await expect(canvas.getByRole("status")).toHaveTextContent("Choice was not saved");
    await press("Save choice");
    expect(saved()).toBeNull();
    await press("Acknowledge save");
    await expect(saved()).toBeVisible();
    await expect(canvas.getByRole("status")).toHaveTextContent("Request a recheck");
  },
};
