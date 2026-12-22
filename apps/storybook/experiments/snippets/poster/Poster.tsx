import { Button, Input, RadioGroup, Switch } from "@kb.ui/react";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useSaveFile } from "../../kit/save";
import { INKS, type InkName, type Poster as Job, MARGIN, PAGE, printPoster } from "./print";
import { SCENES, type SceneName } from "./scenes";
import "./poster.css";

const LOUPE = 220;
const ZOOM = 4.2;

/** A thumbnail pulled through the same press, so the choice looks like the result. */
function Thumb({ job }: { job: Job }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { scene, night, inks } = job;
  useEffect(() => {
    if (!canvas.current) return;
    const side = 92 * Math.min(2, devicePixelRatio || 1);
    printPoster(
      canvas.current,
      { scene, night, inks, title: "", when: "", where: "", copy: 5 },
      { x: 30, y: 60, scale: side / 520, width: side, height: side },
    );
  }, [scene, night, inks]);
  return (
    <i aria-hidden="true">
      <canvas ref={canvas} />
    </i>
  );
}

export function Poster() {
  const [job, setJob] = useState<Job>({
    title: "Harbour swim",
    when: "Sunday 13 June, 08:00",
    where: "Meet at the lighthouse",
    scene: "Harbour",
    night: false,
    inks: "Pink",
    copy: 0,
  });
  const pulled = useRef(0);
  const [note, setNote] = useState("");
  const { title, when, where, scene, night, inks, copy } = job;
  /** Changing anything means a new proof. */
  const change = (next: Partial<Job>) => {
    setNote("");
    setJob((now) => ({ ...now, copy: 0, ...next }));
  };

  const sheet = useRef<HTMLCanvasElement>(null);
  const loupe = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);
  const ratio = Math.min(2, globalThis.devicePixelRatio || 1);

  useEffect(() => {
    Promise.allSettled(
      [800, 900].map((weight) => document.fonts.load(`${weight} 40px Archivo`)),
    ).then(() => setReady(true));
    const size = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    if (sheet.current) size.observe(sheet.current);
    return () => size.disconnect();
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `ready` redraws once the font is here.
  useLayoutEffect(() => {
    if (!sheet.current || !width) return;
    const scale = (width * ratio) / PAGE.width;
    const crop = {
      x: -MARGIN,
      y: -MARGIN,
      scale,
      width: width * ratio,
      height: PAGE.height * scale,
    };
    printPoster(sheet.current, job, crop, true);
  }, [job, width, ratio, ready]);

  useLayoutEffect(() => {
    if (!spot || !loupe.current || !width) return;
    const scale = (width / PAGE.width) * ZOOM * ratio;
    const side = LOUPE * ratio;
    const crop = {
      x: (spot.x / width) * PAGE.width - MARGIN - side / scale / 2,
      y: (spot.y / width) * PAGE.width - MARGIN - side / scale / 2,
      scale,
      width: side,
      height: side,
    };
    printPoster(loupe.current, job, crop);
  }, [spot, job, width, ratio]);

  const look = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    setSpot({ x: event.clientX - box.left, y: event.clientY - box.top });
  };

  const save = useSaveFile();
  const saveSheet = () => {
    const big = document.createElement("canvas");
    const scale = 3;
    printPoster(big, job, {
      x: -MARGIN,
      y: -MARGIN,
      scale,
      width: PAGE.width * scale,
      height: PAGE.height * scale,
    });
    const name =
      title
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, "-") || "poster";
    big.toBlob((data) => {
      if (!data || !save) return;
      save(`${name}.png`, data).then(
        () => setNote("Saved as a picture you can print or send."),
        () => setNote("The picture wasn’t saved."),
      );
    }, "image/png");
  };

  const { bright, dark } = INKS[inks];
  return (
    <section
      className="world snip poster"
      id="poster"
      aria-labelledby="poster-name"
      data-kb-depth="off"
      style={{ "--bright": bright, "--dark": dark } as CSSProperties}
    >
      <div className="poster-form">
        <h2 id="poster-name">Make a poster</h2>
        <Input
          label="What"
          value={title}
          maxLength={26}
          onChange={(event) => change({ title: event.currentTarget.value })}
          className="poster-what"
        />
        <div className="poster-pair">
          <Input
            label="When"
            value={when}
            maxLength={40}
            onChange={(event) => change({ when: event.currentTarget.value })}
          />
          <Input
            label="Where"
            value={where}
            maxLength={40}
            onChange={(event) => change({ where: event.currentTarget.value })}
          />
        </div>
        <div className="poster-pair">
          <RadioGroup
            label="Picture"
            value={scene}
            onValueChange={(value) => change({ scene: value as SceneName })}
            className="poster-scenes"
          >
            {(Object.keys(SCENES) as SceneName[]).map((each) => (
              <RadioGroup.Item key={each} value={each}>
                <Thumb job={{ ...job, scene: each }} />
                <span>{each}</span>
              </RadioGroup.Item>
            ))}
          </RadioGroup>
          <div>
            <RadioGroup
              label="Inks"
              value={inks}
              onValueChange={(value) => change({ inks: value as InkName })}
              className="poster-inks"
            >
              {(Object.keys(INKS) as InkName[]).map((each) => (
                <RadioGroup.Item key={each} value={each}>
                  <i
                    aria-hidden="true"
                    style={
                      { "--bright": INKS[each].bright, "--dark": INKS[each].dark } as CSSProperties
                    }
                  />
                  <span className="kb-sr-only">{INKS[each].name}</span>
                </RadioGroup.Item>
              ))}
            </RadioGroup>
            <Switch
              label="At night"
              checked={night}
              onCheckedChange={(value) => change({ night: value })}
            />
          </div>
        </div>
        <div className="poster-act">
          <Button
            className="poster-print"
            onClick={() => {
              pulled.current += 1;
              change({ copy: pulled.current });
            }}
          >
            {copy ? "Print another" : "Print it"}
          </Button>
          {copy > 0 && save && (
            <Button className="s-link" onClick={saveSheet}>
              Save as PNG
            </Button>
          )}
        </div>
        <p aria-live="polite">
          {note ||
            (copy
              ? `Copy ${copy}. The inks land a little differently each time.`
              : "This is a proof. The colour goes on when you print.")}
        </p>
      </div>
      <div
        className="poster-sheet"
        role="img"
        aria-label={`${copy ? "Printed poster" : "Proof"}: ${title}. ${when}. ${where}.`}
        onPointerMove={look}
        onPointerLeave={() => setSpot(null)}
      >
        <canvas ref={sheet} style={{ aspectRatio: `${PAGE.width} / ${PAGE.height}` }} />
        {spot && (
          <canvas
            ref={loupe}
            className="poster-loupe"
            style={{ left: spot.x - LOUPE / 2, top: spot.y - LOUPE / 2 }}
          />
        )}
      </div>
    </section>
  );
}
