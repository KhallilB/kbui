import { describe, expect, test } from "bun:test";
import { createDraftController, createReceiptController, createRunController } from "./controllers";
import { createDecisionCommand } from "./receipts";
import type { NavTarget, PendingDecision } from "./types";

const targetA: NavTarget = { kind: "file-range", ref: "src/a.ts:1-10", label: "src/a.ts:1-10" };
const targetB: NavTarget = { kind: "file-range", ref: "src/b.ts:20-30", label: "src/b.ts:20-30" };

describe("controllers", () => {
  test("satisfies useSyncExternalStore snapshot identity and unsubscribe semantics", () => {
    const controller = createDraftController();
    const initial = controller.getSnapshot();
    expect(controller.getSnapshot()).toBe(initial);

    let calls = 0;
    const unsub1 = controller.subscribe(() => {
      calls += 1;
      unsub1();
    });
    let secondCalls = 0;
    const unsub2 = controller.subscribe(() => {
      secondCalls += 1;
    });

    // No-op update must preserve snapshot reference and skip notification.
    controller.setText("");
    expect(controller.getSnapshot()).toBe(initial);
    expect(calls).toBe(0);
    expect(secondCalls).toBe(0);

    controller.setText("Check diff");
    const next = controller.getSnapshot();
    expect(next).not.toBe(initial);
    expect(next.text).toBe("Check diff");
    expect(calls).toBe(1);
    expect(secondCalls).toBe(1);

    // Idempotent unsubscribe + unsub1 no longer notified.
    unsub1();
    controller.setText("Check diff again");
    expect(calls).toBe(1);
    expect(secondCalls).toBe(2);

    unsub2();
  });

  test("preserves draft on failed send and conflict, clearing only on completeSend", () => {
    const controller = createDraftController({ selection: targetA });
    controller.setText("Apply migration");

    const frozen = controller.beginSend();
    expect(frozen.sendStatus).toBe("sending");
    expect(frozen.frozenSelection).toEqual(targetA);

    controller.failSend("Network timeout");
    expect(controller.getSnapshot().text).toBe("Apply migration");
    expect(controller.getSnapshot().sendStatus).toBe("failed");
    expect(controller.getSnapshot().error).toBe("Network timeout");

    controller.beginSend();
    controller.conflictSend("Revision drifted");
    expect(controller.getSnapshot().text).toBe("Apply migration");
    expect(controller.getSnapshot().sendStatus).toBe("conflict");
    expect(controller.getSnapshot().error).toBe("Revision drifted");

    controller.beginSend();
    controller.setHostSelection(targetB);
    controller.completeSend();
    expect(controller.getSnapshot().text).toBe("");
    expect(controller.getSnapshot().selection).toEqual(targetB);
    expect(controller.getSnapshot().selectionPrompt).toBeNull();
    expect(controller.getSnapshot().sendStatus).toBe("idle");
    expect(controller.getSnapshot().frozenSelection).toBeNull();

    // Text and selection prompt created while a send is in flight must survive completeSend.
    controller.setHostSelection(targetA);
    controller.setText("First message");
    controller.beginSend();
    controller.setText("Next message");
    controller.setHostSelection(targetB);
    controller.completeSend();
    expect(controller.getSnapshot().text).toBe("Next message");
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(controller.getSnapshot().selectionPrompt).toEqual({
      current: targetA,
      incoming: targetB,
    });
    expect(controller.getSnapshot().sendStatus).toBe("idle");
    expect(controller.getSnapshot().frozenSelection).toBeNull();
  });

  test("freezes selection on send and prompts keep/switch on mid-draft selection change", () => {
    const controller = createDraftController();

    // Empty draft updates active selection immediately without prompting.
    controller.setHostSelection(targetA);
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(controller.getSnapshot().selectionPrompt).toBeNull();

    // Mid-draft host selection change prompts keep/switch without losing draft, and Send waits.
    controller.setText("Explain this block");
    controller.setHostSelection(targetB);
    expect(controller.getSnapshot().text).toBe("Explain this block");
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(controller.getSnapshot().selectionPrompt).toEqual({
      current: targetA,
      incoming: targetB,
    });

    const beforeSend = controller.getSnapshot();
    expect(controller.beginSend()).toBe(beforeSend);
    expect(controller.getSnapshot().sendStatus).toBe("idle");
    expect(controller.getSnapshot().frozenSelection).toBeNull();

    controller.keepSelection();
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(controller.getSnapshot().selectionPrompt).toBeNull();
    expect(controller.getSnapshot().text).toBe("Explain this block");

    controller.setHostSelection(targetB);
    controller.switchSelection();
    expect(controller.getSnapshot().selection).toEqual(targetB);
    expect(controller.getSnapshot().selectionPrompt).toBeNull();
    expect(controller.getSnapshot().text).toBe("Explain this block");

    // Sending freezes target identity; repeated beginSend while sending must not re-freeze.
    controller.beginSend();
    controller.setHostSelection(targetA);
    expect(controller.getSnapshot().frozenSelection).toEqual(targetB);
    controller.switchSelection();
    const whileSending = controller.getSnapshot();
    expect(controller.beginSend()).toBe(whileSending);
    expect(controller.getSnapshot().frozenSelection).toEqual(targetB);
  });

  test("prompts on host selection change for attachment-only drafts when setHasAttachments is true", () => {
    const controller = createDraftController({ selection: targetA });
    controller.setHasAttachments(true);
    controller.setHostSelection(targetB);
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(controller.getSnapshot().selectionPrompt).toEqual({
      current: targetA,
      incoming: targetB,
    });

    // Clearing attachments allows an empty draft to follow host selection immediately.
    controller.keepSelection();
    controller.setHasAttachments(false);
    controller.setHostSelection(targetB);
    expect(controller.getSnapshot().selection).toEqual(targetB);
    expect(controller.getSnapshot().selectionPrompt).toBeNull();

    // completeSend(true) clears sent text while preserving selection and selectionPrompt for remaining attachments.
    controller.setText("Initial");
    controller.beginSend();
    controller.setHasAttachments(true);
    controller.setHostSelection(targetA);
    controller.completeSend(true);
    expect(controller.getSnapshot().text).toBe("");
    expect(controller.getSnapshot().selection).toEqual(targetB);
    expect(controller.getSnapshot().selectionPrompt).toEqual({
      current: targetB,
      incoming: targetA,
    });
  });

  test("AC-002: carries text, pastes, file references, and target in one serializable payload and restores all four", () => {
    const controller = createDraftController({ selection: targetA });
    controller.setText("Review these logs");
    const paste = controller.addPaste(
      Array.from({ length: 14 }, (_, i) => `log ${i + 1}`).join("\n"),
    );
    controller.setFiles([{ id: "file-1", name: "trace.log", mediaType: "text/plain", size: 4096 }]);

    // Pastes and files count as draft content when host selection changes.
    controller.setHostSelection(targetB);
    expect(controller.getSnapshot().selectionPrompt).toEqual({
      current: targetA,
      incoming: targetB,
    });
    controller.keepSelection();

    // Sending freezes target and exposes one JSON-serializable payload with all four parts.
    controller.beginSend();
    controller.setHostSelection(targetB);
    const payload = controller.toPayload();
    expect(JSON.parse(JSON.stringify(payload))).toEqual({
      text: "Review these logs",
      pastes: [paste],
      files: [{ id: "file-1", name: "trace.log", mediaType: "text/plain", size: 4096 }],
      target: targetA,
    });

    // Adding a new paste while sending survives completeSend while sent items clear.
    const nextPaste = controller.addPaste("Follow-up\n".repeat(13));
    controller.completeSend();
    expect(controller.getSnapshot().text).toBe("");
    expect(controller.getSnapshot().pastes).toEqual([nextPaste]);
    expect(controller.getSnapshot().files).toEqual([]);

    // Replacing a paste's content by id while a send is in flight preserves the newer unsent paste.
    const editInFlight = createDraftController({ selection: targetA });
    editInFlight.addPaste("sent", "p");
    editInFlight.beginSend();
    const updatedPaste = editInFlight.addPaste("newer unsent", "p");
    editInFlight.completeSend();
    expect(editInFlight.getSnapshot().pastes).toEqual([updatedPaste]);

    // Restoring onto an empty draft brings back all four fields verbatim.
    controller.removePaste(nextPaste.id);
    controller.setHostSelection(targetB);
    controller.restore(payload);
    expect(controller.getSnapshot().text).toBe("Review these logs");
    expect(controller.getSnapshot().pastes).toEqual([paste]);
    expect(controller.getSnapshot().files).toEqual([
      { id: "file-1", name: "trace.log", mediaType: "text/plain", size: 4096 },
    ]);
    expect(controller.getSnapshot().selection).toEqual(targetA);
    expect(controller.getSnapshot().sendStatus).toBe("idle");

    // Restoring onto an existing draft prepends text, joins pastes/files, and keeps the draft's target.
    const editController = createDraftController({ text: "Newer note", selection: targetB });
    const draftPaste = editController.addPaste("Draft paste");
    editController.setFiles([{ id: "file-2", name: "patch.diff" }]);
    editController.restore(payload);
    expect(editController.getSnapshot().text).toBe("Review these logs\nNewer note");
    expect(editController.getSnapshot().pastes).toEqual([paste, draftPaste]);
    expect(editController.getSnapshot().files).toEqual([
      { id: "file-1", name: "trace.log", mediaType: "text/plain", size: 4096 },
      { id: "file-2", name: "patch.diff" },
    ]);
    expect(editController.getSnapshot().selection).toEqual(targetB);

    // Restoring a payload with a colliding file id must preserve the draft's newer file reference.
    const fileConflict = createDraftController({ text: "Updated draft", selection: targetB });
    fileConflict.setFiles([
      { id: "file-1", name: "trace-v2.log", mediaType: "text/plain", size: 8192 },
    ]);
    fileConflict.restore(payload);
    expect(fileConflict.getSnapshot().files).toEqual([
      { id: "file-1", name: "trace-v2.log", mediaType: "text/plain", size: 8192 },
    ]);

    // Restoring the same payload after failSend retains the draft text once without duplicating it.
    const failedSend = createDraftController({ text: "Review logs", selection: targetA });
    failedSend.beginSend();
    const failedPayload = failedSend.toPayload();
    failedSend.failSend("Network error");
    failedSend.restore(failedPayload);
    expect(failedSend.getSnapshot().text).toBe("Review logs");
    expect(failedSend.getSnapshot().sendStatus).toBe("idle");
  });

  test("manages decision receipts via subscribe/getSnapshot without synthesizing applied", () => {
    const controller = createReceiptController<string>();
    let notifications = 0;
    controller.subscribe(() => {
      notifications += 1;
    });

    const cmd = createDecisionCommand({
      commandId: "cmd-10",
      reviewId: "rev-10",
      proposalVersion: "v1",
      expectedRevision: "r1",
      action: "approve",
    });

    const submitted = controller.submit(cmd, undefined);
    expect(submitted.status).toBe("unconfirmed");
    expect(notifications).toBe(1);

    controller.markTimedOut("cmd-10", "Timed out waiting for host");
    expect(controller.getSnapshot().byCommandId["cmd-10"]?.nextAction).toBe("check-status");

    controller.acknowledge("cmd-10", { status: "received" });
    expect(controller.getSnapshot().byCommandId["cmd-10"]?.status).toBe("received");

    const pending: readonly PendingDecision<string>[] = [
      {
        reviewId: "rev-10",
        label: "Deploy config",
        blocking: true,
        revision: "r2",
        viewed: true,
        explicitlyReviewed: true,
        authorized: false,
      },
    ];
    const reconciled = controller.reconcile(pending);
    expect(reconciled[0]?.receipt?.status).toBe("conflict");
    expect(controller.getSnapshot().byCommandId["cmd-10"]?.status).toBe("conflict");
  });

  test("enforces Disconnect != Cancel and lets late completion win over pending cancel", () => {
    const controller = createRunController();
    controller.startRun("run-1");
    expect(controller.getSnapshot()).toMatchObject({
      connectionStatus: "connected",
      runStatus: "running",
      cancelStatus: "none",
      activeRunId: "run-1",
    });

    // Losing transport updates connection state only.
    controller.setConnectionStatus("disconnected");
    expect(controller.getSnapshot()).toMatchObject({
      connectionStatus: "disconnected",
      runStatus: "running",
      cancelStatus: "none",
    });

    // Cancel stays pending until host-acknowledged, even while disconnected.
    controller.requestCancel();
    expect(controller.getSnapshot()).toMatchObject({
      connectionStatus: "disconnected",
      runStatus: "running",
      cancelStatus: "pending",
    });

    // Reconnecting and receiving a late completion lets completion win.
    controller.setConnectionStatus("connected");
    controller.completeRun("run-1");
    expect(controller.getSnapshot()).toMatchObject({
      runStatus: "completed",
      cancelStatus: "none",
    });

    // Late cancel ack after completion must not overwrite completed state.
    controller.acknowledgeCancel("run-1");
    expect(controller.getSnapshot().runStatus).toBe("completed");

    // Host-acknowledged cancel on an active run transitions to cancelled.
    controller.startRun("run-2");
    controller.requestCancel();
    controller.acknowledgeCancel("run-2");
    expect(controller.getSnapshot()).toMatchObject({
      runStatus: "cancelled",
      cancelStatus: "acknowledged",
    });
  });
});
