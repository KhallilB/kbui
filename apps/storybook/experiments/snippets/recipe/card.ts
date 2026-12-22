export const SERVES = [4, 8, 16] as const;
export type Serves = (typeof SERVES)[number];
export type Whose = "noor" | "yours";
export type Taste = Record<"sugar" | "butter" | "spice" | "oven", Whose>;

/** Amounts are for eight people; half a cake fits a 16 cm tin, two cakes fill two. */
const BAKES: Record<Serves, { tin: string; noor: number; yours: number }> = {
  4: { tin: "a 16 cm tin", noor: 35, yours: 30 },
  8: { tin: "a 23 cm tin", noor: 45, yours: 40 },
  16: { tin: "two 23 cm tins", noor: 45, yours: 40 },
};
const amount = (forEight: number, serves: Serves) =>
  String((forEight * serves) / 8).replace("0.5", "½");

export const IDEAS = [
  {
    id: "sugar",
    title: "Sugar",
    why: "Less sweet, so you taste the apples.",
    says: (whose: Whose, serves: Serves) => `${amount(whose === "noor" ? 110 : 150, serves)} g`,
  },
  {
    id: "butter",
    title: "Butter",
    why: "Browning takes five minutes and tastes of hazelnuts.",
    says: (whose: Whose) => (whose === "noor" ? "browned" : "melted"),
  },
  {
    id: "spice",
    title: "Spice",
    why: "Fresher and a little like lemon.",
    says: (whose: Whose) => (whose === "noor" ? "cardamom" : "cinnamon"),
  },
  {
    id: "oven",
    title: "Oven",
    why: "Slower, for a softer crust.",
    says: (whose: Whose, serves: Serves) =>
      `${whose === "noor" ? "170°" : "180°"} for ${BAKES[serves][whose]} min`,
  },
] as const;
export type Idea = (typeof IDEAS)[number]["id"];

/** Plain text, or a place where the two recipes differ. */
export type Piece = string | { idea: Idea; now: string; other: string };
export interface Card {
  subtitle: string;
  /** Ingredients first, then the numbered steps. */
  lines: Piece[][];
  steps: number;
}

export function cardFor(taste: Taste, serves: Serves): Card {
  const idea = (id: Idea): Piece => {
    const { says } = IDEAS.find((each) => each.id === id) ?? IDEAS[0];
    const whose = taste[id];
    return {
      idea: id,
      now: says(whose, serves),
      other: says(whose === "noor" ? "yours" : "noor", serves),
    };
  };
  const of = (forEight: number) => amount(forEight, serves);
  const { tin } = BAKES[serves];
  const steps: Piece[][] = [
    [`Heat the oven and line ${tin}.`],
    ["Cook the butter until ", idea("butter"), ", then cool it."],
    ["Beat in the eggs, sugar and milk, then fold in everything dry."],
    ["Slice the apples and press them into the top."],
    ["Bake at ", idea("oven"), "."],
  ];
  return {
    subtitle: `For ${serves} people`,
    lines: [
      [`${of(4)} apples, ${of(200)} g flour,`],
      [idea("sugar"), ` sugar, ${of(120)} g butter,`],
      [`${of(2)} ${serves === 4 ? "egg" : "eggs"}, ${of(120)} ml milk,`],
      [`${of(2)} tsp baking powder, ${of(1)} tsp `, idea("spice")],
      ...steps,
    ],
    steps: steps.length,
  };
}

export function shoppingFor(taste: Taste, serves: Serves) {
  const of = (forEight: number) => amount(forEight, serves);
  return [
    `${of(4)} apples`,
    `${of(200)} g flour`,
    `${of(taste.sugar === "noor" ? 110 : 150)} g sugar`,
    `${of(120)} g butter`,
    `${of(2)} ${serves === 4 ? "egg" : "eggs"}`,
    `${of(120)} ml milk`,
    `${of(2)} tsp baking powder`,
    `${of(1)} tsp ${taste.spice === "noor" ? "cardamom" : "cinnamon"}`,
  ];
}
