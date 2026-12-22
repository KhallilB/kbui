import { snap } from "../../kit/math";

/** Rounds from the brim up: seed stitch, border, name, border, seed stitch. */
export const ROUNDS = 32;
export const EDGE = 3;
const NAME_AT = 12;
const LETTER = 9;
/** Every border motif closes on this many stitches. */
const REPEAT = 12;
/** Longest stretch of one colour before the idle yarn needs catching. */
const CARRY = 5;

/** What each number in a chart means; 0 is the main yarn. */
export const MOTIF = ["main", "blue", "pink", "gold"] as const;
export type Chart = readonly (readonly number[])[];

const GLYPHS: Record<string, string> = {
  A: "..##.. .####. ##..## ##..## ##..## ###### ##..## ##..## ##..##",
  B: "#####. ##..## ##..## ##..## #####. ##..## ##..## ##..## #####.",
  C: ".####. ##..## ##.... ##.... ##.... ##.... ##.... ##..## .####.",
  D: "####.. ##.##. ##..## ##..## ##..## ##..## ##..## ##.##. ####..",
  E: "###### ##.... ##.... ##.... #####. ##.... ##.... ##.... ######",
  F: "###### ##.... ##.... ##.... #####. ##.... ##.... ##.... ##....",
  G: ".####. ##..## ##.... ##.... ##.### ##..## ##..## ##..## .####.",
  H: "##..## ##..## ##..## ##..## ###### ##..## ##..## ##..## ##..##",
  I: "## ## ## ## ## ## ## ## ##",
  J: "...### ....## ....## ....## ....## ....## ##..## ##..## .####.",
  K: "##..## ##..## ##.##. ####.. ###... ####.. ##.##. ##..## ##..##",
  L: "##.... ##.... ##.... ##.... ##.... ##.... ##.... ##.... ######",
  M: "##....## ###..### ######## ##.##.## ##.##.## ##....## ##....## ##....## ##....##",
  N: "##...## ###..## ###..## ####.## ##.#.## ##.#### ##..### ##..### ##...##",
  O: ".####. ##..## ##..## ##..## ##..## ##..## ##..## ##..## .####.",
  P: "#####. ##..## ##..## ##..## #####. ##.... ##.... ##.... ##....",
  Q: ".####. ##..## ##..## ##..## ##..## ##..## ##.### ##..## .###.#",
  R: "#####. ##..## ##..## ##..## #####. ####.. ##.##. ##..## ##..##",
  S: ".####. ##..## ##.... ###... .####. ...### ....## ##..## .####.",
  T: "###### ..##.. ..##.. ..##.. ..##.. ..##.. ..##.. ..##.. ..##..",
  U: "##..## ##..## ##..## ##..## ##..## ##..## ##..## ##..## .####.",
  V: "##..## ##..## ##..## ##..## ##..## ##..## .####. .####. ..##..",
  W: "##....## ##....## ##....## ##....## ##.##.## ##.##.## ######## ###..### ##....##",
  X: "##..## ##..## .####. .####. ..##.. .####. .####. ##..## ##..##",
  Y: "##..## ##..## ##..## .####. .####. ..##.. ..##.. ..##.. ..##..",
  Z: "###### ....## ...##. ...##. ..##.. .##... .##... ##.... ######",
  "0": ".####. ##..## ##..## ##.### ###.## ##..## ##..## ##..## .####.",
  "1": "..## .### #### ..## ..## ..## ..## ..## ..##",
  "2": ".####. ##..## ....## ....## ...##. ..##.. .##... ##.... ######",
  "3": ".####. ##..## ....## ....## ..###. ....## ....## ##..## .####.",
  "4": "...##. ..###. .####. ##.##. ##.##. ###### ...##. ...##. ...##.",
  "5": "###### ##.... ##.... #####. ....## ....## ....## ##..## .####.",
  "6": ".####. ##..## ##.... ##.... #####. ##..## ##..## ##..## .####.",
  "7": "###### ....## ....## ...##. ...##. ..##.. ..##.. ..##.. ..##..",
  "8": ".####. ##..## ##..## ##..## .####. ##..## ##..## ##..## .####.",
  "9": ".####. ##..## ##..## ##..## .##### ....## ....## ##..## .####.",
  "&": ".###.. ##.##. ##.##. .###.. .###.. ##.### ##.##. ##.##. .##.##",
  "'": "## ## ## .. .. .. .. .. ..",
  "-": ".... .... .... .... #### #### .... .... ....",
  " ": "... ... ... ... ... ... ... ... ...",
};
const HEART = ["", ".##.##.", "#######", "#######", "#######", ".#####.", "..###..", "...#...", ""];

/** Letters that do not come apart into a plain one and an accent. */
const SPELT: Record<string, string> = {
  Ø: "O",
  Ł: "L",
  Đ: "D",
  Æ: "AE",
  Œ: "OE",
  Þ: "TH",
  "’": "'",
  "‘": "'",
};
const signs = (name: string) => [
  ...name
    .toUpperCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[ØŁĐÆŒÞ’‘]/g, (sign) => SPELT[sign]),
];
const letters = (name: string) => signs(name).filter((sign) => sign in GLYPHS);
/** The signs in a name the chart has no shape for. */
export const leftOut = (name: string) =>
  signs(name)
    .filter((sign) => !(sign in GLYPHS))
    .join("");
/** Stitches the name takes, one plain stitch between letters. */
export const widthOf = (name: string) =>
  letters(name).reduce((sum, sign) => sum + GLYPHS[sign].indexOf(" ", 1) + 1, 0) - 1;
const roomFor = (cast: number) => cast - REPEAT;

/** Hats stretch, so they are knitted a tenth smaller than the head. */
export const castOn = (head: number, gauge: number) =>
  Math.max(REPEAT * 3, snap((head * 0.9 * gauge) / 10, REPEAT));

export function fitName(name: string, cast: number) {
  let fits = letters(name).join("").trim();
  while (widthOf(fits) > roomFor(cast)) fits = fits.slice(0, -1).trimEnd();
  return fits;
}
export const longName = (name: string, cast: number) =>
  fitName(name, cast).length < letters(name).join("").trim().length;

/** `chart[round][stitch]`, round 0 at the brim, stitches left to right as they are seen. */
export function chartFor(name: string, cast: number): Chart {
  const chart = Array.from({ length: ROUNDS }, () => Array<number>(cast).fill(0));
  const top = ROUNDS - 1;
  const middle = cast / 2;
  for (let x = 0; x < cast; x++) {
    const swing = Math.abs((x % 6) - 3);
    for (const thick of [0, 1]) {
      chart[6 + swing + thick][x] = 1;
      chart[top - 6 - swing - thick][x] = 1;
    }
    if (x % 4 === 1) {
      chart[4][x] = 3;
      chart[top - 4][x] = 3;
    }
  }
  const put = (rows: readonly string[], left: number) => {
    for (const [down, row] of rows.entries())
      for (const [right, sign] of [...row].entries())
        if (sign === "#") chart[NAME_AT + LETTER - 1 - down][(left + right + cast) % cast] = 2;
  };
  const width = Math.max(0, widthOf(name));
  let left = middle - Math.floor(width / 2);
  for (const sign of letters(name)) {
    const rows = GLYPHS[sign].split(" ");
    put(rows, left);
    left += rows[0].length + 1;
  }
  for (let at = REPEAT * -Math.floor(middle / REPEAT); at < middle - 3; at += REPEAT)
    if (!width || Math.abs(at) > width / 2 + 5) put(HEART, middle + at - 3);
  return chart;
}

export interface Run {
  yarn: number;
  count: number;
}
export interface Step {
  /** Empty for the seed stitch edges. */
  runs: Run[];
  repeat: number;
  /** A run is long enough for the idle yarn to snag. */
  carry: boolean;
}

/** One round as it is worked: from the right, with the smallest repeat folded. */
export function stepOf(chart: Chart, round: number): Step {
  if (round < EDGE || round >= ROUNDS - EDGE) return { runs: [], repeat: 1, carry: false };
  const row = [...chart[round]].reverse();
  let size = 1;
  while (size < row.length && (row.length % size || row.some((yarn, i) => yarn !== row[i % size])))
    size++;
  const runs: Run[] = [];
  for (const yarn of row.slice(0, size)) {
    const last = runs.at(-1);
    if (last?.yarn === yarn) last.count++;
    else runs.push({ yarn, count: 1 });
  }
  if (runs.length === 1)
    return { runs: [{ ...runs[0], count: row.length }], repeat: 1, carry: false };
  return { runs, repeat: row.length / size, carry: runs.some((run) => run.count > CARRY) };
}

export const seedStitch = (round: number) => (round % 2 ? "purl 1, knit 1" : "knit 1, purl 1");

export function inWords(chart: Chart, round: number, main: string) {
  const { runs, repeat, carry } = stepOf(chart, round);
  if (!runs.length) return `${seedStitch(round)}, all the way round in ${main}`;
  const named = runs.map(({ yarn, count }) => `${count} ${yarn ? MOTIF[yarn] : main}`).join(", ");
  const often = repeat > 1 ? `, ${repeat} times` : "";
  return `knit ${named}${often}${carry ? ". Catch the idle yarn every 5 stitches" : ""}`;
}

export function writtenOut(name: string, cast: number, main: string) {
  const chart = chartFor(name, cast);
  return [
    `${name ? name[0] + name.slice(1).toLowerCase() : "Hat"}: colourwork band for a hat, knitted in the round`,
    `Cast on ${cast} stitches in ${main} and join. Read every round from the right.`,
    ...chart.map((_, round) => `Round ${round + 1}: ${inWords(chart, round, main)}.`),
    "Then knit plain and shape the crown as usual.",
  ].join("\n");
}
