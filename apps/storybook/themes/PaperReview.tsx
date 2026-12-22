import { Button, Heading, Status } from "@kb.ui/react";
import { useState } from "react";

export function PaperReview() {
  const [approved, setApproved] = useState(false);
  const paper = {
    "--kb-color-bg": "#fffaf0",
    "--kb-font-display": "Georgia, serif",
    "--kb-control-focus-ring": "#274778",
    "--kb-control-focus-offset": "3px",
    "--kb-button-edge-size": "3px",
    "--kb-button-primary-edge": "#722707",
  };
  return (
    <section
      data-theme="light"
      data-kb-renderer="css"
      style={{
        ...paper,
        display: "grid",
        justifyItems: "start",
        gap: "1rem",
        padding: "1.5rem",
        background: "var(--kb-color-bg)",
        color: "var(--kb-color-fg)",
      }}
    >
      <Heading size="xl">Print proof</Heading>
      <Status live tone={approved ? "success" : "attention"}>
        {approved ? "Approved" : "Approval needed"}
      </Status>
      <Button onClick={() => setApproved(!approved)}>
        {approved ? "Undo approval" : "Approve"}
      </Button>
    </section>
  );
}
