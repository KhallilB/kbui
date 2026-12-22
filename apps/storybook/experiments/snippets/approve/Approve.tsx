import { Button, NumberField, RadioGroup, Switch } from "@kb.ui/react";
import { useEffect, useRef, useState } from "react";
import { HoldButton, useHold } from "../../kit/HoldButton";
import { Into } from "../../kit/Into";
import { Scene } from "../../kit/Scene";
import { drawPicture, type Picture } from "./pixels";
import { type Block, createBlock } from "./scene";
import "./approve.css";

const PAID = 48;
const TRAINS = {
  "08:12": { price: 34, arrives: "09:21" },
  "08:42": { price: 21, arrives: "09:51" },
};
type Train = keyof typeof TRAINS;
type Answer = "waiting" | "approved" | "declined";
const ORDER = ["refund", "ticket", "photos"] as const;
type Request = (typeof ORDER)[number];
const PICTURE: Record<Request, Picture> = { refund: "coin", ticket: "train", photos: "photos" };
const SAID: Record<Answer, string> = {
  waiting: "Waiting for you",
  approved: "Approved",
  declined: "You said no",
};

function Pixels({ picture }: { picture: Picture }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) drawPicture(canvas.current, picture);
  }, [picture]);
  return (
    <i aria-hidden="true">
      <canvas ref={canvas} width={16} height={16} />
    </i>
  );
}

export function Approve() {
  const [open, setOpen] = useState<Request>("refund");
  const [answers, setAnswers] = useState<Record<Request, Answer>>({
    refund: "waiting",
    ticket: "waiting",
    photos: "waiting",
  });
  const [amount, setAmount] = useState(PAID);
  const [train, setTrain] = useState<Train>("08:12");
  const [bin, setBin] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const act = useRef<HTMLDivElement>(null);
  const acted = useRef(false);

  const answer = answers[open];
  const approved = answer === "approved";
  const reply = (next: Answer) => {
    progress.current = 0;
    acted.current = true;
    setAnswers((now) => ({ ...now, [open]: next }));
  };
  /** A changed request is a new request, so it needs a new answer. */
  const edit = (change: () => void) => {
    change();
    if (answer !== "waiting") reply("waiting");
  };

  const request = {
    refund: {
      why: `Mira’s scarf arrived torn, and the photos show it. Mira paid €${PAID}.`,
      after: "Goes back to Mira’s card tonight. You can stop it until 18:00.",
      done: `€${amount} goes back to Mira’s card at 18:00.`,
      final: false,
    },
    ticket: {
      why: `Your meeting in Ghent starts at 10:00. This train gets in at ${TRAINS[train].arrives}.`,
      after: `Pays €${TRAINS[train].price} with your saved card. You can cancel until it leaves.`,
      done: `Booked. The ${train} to Ghent, €${TRAINS[train].price}.`,
      final: false,
    },
    photos: {
      why: "Each one is an exact copy of a photo you’re keeping. It frees 6.8 GB.",
      after: bin
        ? "They stay in the bin for 30 days, so you can get them back."
        : "This can’t be undone, so it takes a longer hold.",
      done: bin ? "In the bin for 30 days. 6.8 GB is free after that." : "Deleted. 6.8 GB is free.",
      final: !bin,
    },
  }[open];

  const hold = useHold({
    seconds: request.final ? 2.6 : 1.1,
    onHeld: () => reply("approved"),
    progress,
  });
  const block: Block = {
    picture: PICTURE[open],
    final: request.final,
    held: progress,
    approved,
    label: "Approved by you",
  };
  const drive = useRef(block);
  Object.assign(drive.current, block);
  const next = ORDER.find((each) => each !== open && answers[each] === "waiting");
  const go = (to: Request) => {
    progress.current = 0;
    acted.current = true;
    setOpen(to);
  };
  // The pressed button is gone after an answer, so focus stays beside its replacements.
  useEffect(() => {
    if (acted.current && document.activeElement === document.body)
      act.current?.focus({ preventScroll: true });
    acted.current = false;
  });

  return (
    <section
      className="world snip approve"
      id="approve"
      aria-labelledby="approve-name"
      data-final={request.final ? "" : undefined}
      data-answer={answer}
      data-kb-depth="off"
    >
      <Scene
        className="approve-scene"
        setup={(canvas, gl) => createBlock(canvas, gl, drive.current, () => stage.current)}
        flat={
          <Into holder={stage}>
            <Pixels picture={PICTURE[open]} />
          </Into>
        }
      />
      <h2 id="approve-name">
        {open === "refund" && (
          <>
            Refund €
            <NumberField
              label="Refund in euros"
              visuallyHidden
              value={amount}
              onValueChange={(value) =>
                value !== null &&
                value >= 1 &&
                value <= PAID &&
                edit(() => setAmount(Math.round(value * 100) / 100))
              }
              min={1}
              max={PAID}
              className="x-bare"
            />{" "}
            to Mira?
          </>
        )}
        {open === "ticket" && `Book the ${train} to Ghent?`}
        {open === "photos" && (bin ? "Bin 1,204 photos?" : "Delete 1,204 photos?")}
      </h2>

      <div className="approve-why">
        <p>{request.why}</p>
        {open === "ticket" && (
          <RadioGroup
            label="Train"
            visuallyHidden
            value={train}
            onValueChange={(value) => edit(() => setTrain(value as Train))}
            className="approve-trains"
          >
            {Object.entries(TRAINS).map(([time, { price }]) => (
              <RadioGroup.Item key={time} value={time}>
                {time}, €{price}
              </RadioGroup.Item>
            ))}
          </RadioGroup>
        )}
        {open === "photos" && (
          <Switch
            label="Keep them in the bin first"
            checked={bin}
            disabled={approved && request.final}
            onCheckedChange={(value) => edit(() => setBin(value))}
          />
        )}
      </div>

      <div
        ref={stage}
        className="approve-stage"
        aria-hidden="true"
        {...(answer === "waiting" ? hold.pointer : {})}
      ></div>

      <section
        ref={act}
        className="approve-act"
        aria-label="Your answer"
        tabIndex={-1}
        // The key that was held down is still repeating, and would scroll the page.
        onKeyDown={(event) => event.repeat && event.key === " " && event.preventDefault()}
      >
        <p aria-live="polite">
          {approved
            ? request.done
            : answer === "declined"
              ? "Nothing was done. The assistant has been told."
              : request.after}
        </p>
        <div>
          {answer === "waiting" ? (
            <>
              <HoldButton hold={hold} seconds={1} onHeld={() => {}} className="approve-hold">
                Approve
              </HoldButton>
              <Button className="s-link" onClick={() => reply("declined")}>
                Not this one
              </Button>
            </>
          ) : (
            <>
              {next && (
                <Button className="approve-next" onClick={() => go(next)}>
                  Next request
                </Button>
              )}
              {(answer === "declined" || !request.final) && (
                <Button className="s-link" onClick={() => reply("waiting")}>
                  Undo
                </Button>
              )}
            </>
          )}
        </div>
      </section>

      <RadioGroup
        label="Requests from your assistant"
        value={open}
        onValueChange={(value) => go(value as Request)}
        className="approve-queue"
      >
        {ORDER.map((each) => (
          <RadioGroup.Item key={each} value={each} data-answer={answers[each]}>
            <Pixels picture={PICTURE[each]} />
            <span>
              <b>
                {each === "refund"
                  ? `Refund €${amount}`
                  : each === "ticket"
                    ? "Book a train"
                    : `${bin ? "Bin" : "Delete"} photos`}
              </b>
              {SAID[answers[each]]}
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup>
    </section>
  );
}
