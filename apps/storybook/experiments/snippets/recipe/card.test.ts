import { describe, expect, test } from "bun:test";
import { cardFor, IDEAS, shoppingFor, type Taste } from "./card";

const noor: Taste = { sugar: "noor", butter: "noor", spice: "noor", oven: "noor" };
const yours: Taste = { sugar: "yours", butter: "yours", spice: "yours", oven: "yours" };
const plain = (taste: Taste, serves: 4 | 8 | 16) =>
  cardFor(taste, serves)
    .lines.flat()
    .map((piece) => (typeof piece === "string" ? piece : piece.now))
    .join("");

describe("recipe card", () => {
  test("takes only the ideas you kept", () => {
    const text = plain({ ...yours, spice: "noor" }, 8);
    expect(text).toContain("cardamom");
    expect(text).toContain("150 g");
    expect(text).toContain("180°");
  });
  test("remembers the other wording of every idea", () => {
    const ideas = cardFor(noor, 8)
      .lines.flat()
      .filter((piece) => typeof piece !== "string");
    expect(ideas.map(({ idea }) => idea).sort()).toEqual(IDEAS.map(({ id }) => id).sort());
    for (const { now, other } of ideas) expect(now).not.toBe(other);
  });
  test("scales amounts and swaps the tin", () => {
    expect(plain(noor, 4)).toContain("55 g");
    expect(plain(noor, 4)).toContain("16 cm tin");
    expect(plain(noor, 16)).toContain("two 23 cm tins");
    expect(plain(noor, 4)).toContain("1 egg,");
  });
});

describe("shopping list", () => {
  test("follows both the ideas and the number of people", () => {
    expect(shoppingFor(noor, 16)).toEqual([
      "8 apples",
      "400 g flour",
      "220 g sugar",
      "240 g butter",
      "4 eggs",
      "240 ml milk",
      "4 tsp baking powder",
      "2 tsp cardamom",
    ]);
    expect(shoppingFor(yours, 4)).toContain("½ tsp cinnamon");
  });
});
