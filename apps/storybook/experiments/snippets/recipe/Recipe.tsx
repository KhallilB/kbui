import { Button, CopyableText, RadioGroup, Switch } from "@kb.ui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Into } from "../../kit/Into";
import { Scene } from "../../kit/Scene";
import {
  type Card,
  cardFor,
  IDEAS,
  type Idea,
  SERVES,
  type Serves,
  shoppingFor,
  type Taste,
  type Whose,
} from "./card";
import { printCard } from "./print";
import { createDesk, type Desk } from "./scene";
import "./recipe.css";

/** The page as plain ink on paper, with each idea boxed. */
function FlatCard({ card, light }: { card: Card; light: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const draw = () => {
      const marks = printCard(element, card);
      const pen = element.getContext("2d", { willReadFrequently: true });
      if (!pen) return;
      const image = pen.getImageData(0, 0, element.width, element.height);
      for (let i = 0; i < image.data.length; i += 4) {
        const ink = image.data[i] / 255;
        const old = light ? image.data[i + 2] / 255 : 0;
        image.data[i] = 251 * (1 - ink) - 91 * old * (1 - ink);
        image.data[i + 1] = 247 * (1 - ink) - 225 * old * (1 - ink);
        image.data[i + 2] = 236 * (1 - ink) - 226 * old * (1 - ink);
      }
      pen.putImageData(image, 0, 0);
      pen.strokeStyle = "#b4530a";
      pen.lineWidth = 5;
      const air = 0.0045;
      for (const [x, y, wide, h] of marks) {
        const w = wide - air;
        pen.strokeRect(
          ((x - w + 0.74) / 1.48) * element.width,
          ((1 - y - h) / 2) * element.height,
          (w / 0.74) * element.width,
          h * element.height,
        );
      }
    };
    draw();
    document.fonts.ready.then(draw);
  }, [card, light]);
  return <canvas ref={canvas} className="recipe-flat" />;
}

const ALL = (whose: Whose): Taste => ({ sugar: whose, butter: whose, spice: whose, oven: whose });

export function Recipe() {
  const [light, setLight] = useState(false);
  const [lifted, setLifted] = useState(false);
  const [taste, setTaste] = useState(ALL("noor"));
  const [serves, setServes] = useState<Serves>(8);
  const [near, setNear] = useState<Idea | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const card = useMemo(() => cardFor(taste, serves), [taste, serves]);

  const drive: Desk = {
    card,
    serves,
    light,
    lifted,
    marks: IDEAS.map(({ id }) =>
      near === id ? 1.5 : (taste[id] === "noor" ? 0.8 : 0.1) * (near ? 0.5 : 1),
    ),
    onLift: setLifted,
  };
  const desk = useRef(drive);
  Object.assign(desk.current, drive);

  return (
    <section
      className="world snip recipe"
      id="recipe"
      aria-labelledby="recipe-name"
      data-kb-depth="off"
    >
      <Scene
        className="recipe-scene"
        setup={(canvas, gl) => createDesk(canvas, gl, desk.current, () => stage.current)}
        flat={
          <Into holder={stage}>
            <FlatCard card={lifted ? cardFor(ALL("yours"), serves) : card} light={light} />
          </Into>
        }
      />
      <div className="recipe-notes">
        <h2 id="recipe-name">Noor tweaked your apple cake</h2>
        <p className="recipe-lead">Keep the ideas you like. The recipe follows.</p>
        <p className="recipe-heads" aria-hidden="true">
          <span>Noor’s</span>
          <span>Yours</span>
        </p>
        <ul>
          {IDEAS.map(({ id, title, why, says }) => (
            <li
              key={id}
              onPointerEnter={() => setNear(id)}
              onPointerLeave={() => setNear(null)}
              onFocus={() => setNear(id)}
              onBlur={() => setNear(null)}
            >
              <div>
                <h3>{title}</h3>
                <p>{why}</p>
              </div>
              <RadioGroup
                label={title}
                visuallyHidden
                value={taste[id]}
                onValueChange={(whose) => setTaste((all) => ({ ...all, [id]: whose as Whose }))}
              >
                {(["noor", "yours"] as const).map((whose) => (
                  <RadioGroup.Item key={whose} value={whose}>
                    <span className="s-said">{whose === "noor" ? "Noor’s: " : "Yours: "}</span>
                    {says(whose, serves).replace(" for ", ", ")}
                  </RadioGroup.Item>
                ))}
              </RadioGroup>
            </li>
          ))}
        </ul>
        <div className="recipe-shop">
          <h3>Shopping for</h3>
          <RadioGroup
            label="People"
            visuallyHidden
            value={String(serves)}
            onValueChange={(value) => setServes(Number(value) as Serves)}
          >
            {SERVES.map((each) => (
              <RadioGroup.Item key={each} value={String(each)}>
                {each}
                <span className="s-said"> people</span>
              </RadioGroup.Item>
            ))}
          </RadioGroup>
          <CopyableText
            value={shoppingFor(taste, serves).join("\n")}
            mono={false}
            format="text"
            appearance="plain"
            copyLabel="Copy the list"
          />
        </div>
      </div>
      <div className="recipe-page">
        <div ref={stage} className="recipe-stage" aria-hidden="true" />
        <div className="recipe-look">
          <Switch label="Hold it up to the light" checked={light} onCheckedChange={setLight} />
          <Button className="s-link" onClick={() => setLifted(!lifted)}>
            {lifted ? "Put the new card back" : "Lift it to see yours"}
          </Button>
        </div>
      </div>
    </section>
  );
}
