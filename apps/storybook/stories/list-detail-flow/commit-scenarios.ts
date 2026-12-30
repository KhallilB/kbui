import { expect, fn, waitFor, type within } from "storybook/test";
import type { CommitResult } from "../../recipes/flow-router";

type Canvas = ReturnType<typeof within>;

export function held<Draft>() {
  type Outcome = CommitResult<keyof Draft & string>;
  const commit = fn(async (_id: string, _draft: Draft): Promise<Outcome> => {});
  let settle: (ok: boolean) => void = () => {};
  const next = () =>
    commit.mockReturnValueOnce(
      new Promise<Outcome>((resolve, reject) => {
        settle = (ok) => (ok ? resolve() : reject(new Error("offline")));
      }),
    );
  return { commit, next, settle: (ok: boolean) => settle(ok) };
}

export async function expectValidation(field: HTMLElement, description: string) {
  await waitFor(() => expect(field).toHaveFocus());
  await expect(field).toHaveAccessibleDescription(description);
}

export async function expectRejection(
  canvas: Canvas,
  field: HTMLElement,
  error: string,
  status: string,
  draft: string,
) {
  await waitFor(() => expect(canvas.getByText(error)).toBeVisible());
  await expect(canvas.getByRole("status")).toHaveTextContent(status);
  await expect(field).toHaveFocus();
  await expect(field).toHaveValue(draft);
}

export async function settleAway(
  canvas: Canvas,
  userEvent: { click(element: HTMLElement): Promise<void> },
  target: { back: string; next: RegExp; heading: string; success: RegExp; failure: string },
  pending: { settle(ok: boolean): void; commit: unknown },
  success: boolean,
) {
  await userEvent.click(canvas.getByRole("button", { name: target.back }));
  await userEvent.click(canvas.getByRole("button", { name: target.next }));
  const heading = canvas.getByRole("heading", { name: target.heading });
  await waitFor(() => expect(heading).toHaveFocus());
  pending.settle(success);
  const status = canvas.getByRole("status");
  await waitFor(() => expect(status).toHaveTextContent(success ? target.success : target.failure));
  await expect(heading).toHaveFocus();
  expect(pending.commit).toHaveBeenCalledTimes(1);
  return status;
}

export async function expectSilentRecovery(status: HTMLElement, reopen: () => Promise<void>) {
  let announced = 0;
  const observer = new MutationObserver((records) => {
    announced += records.length;
  });
  observer.observe(status, { subtree: true, childList: true, characterData: true });
  try {
    await reopen();
    expect(announced, "failure announced again on reopen").toBe(0);
  } finally {
    observer.disconnect();
  }
}
