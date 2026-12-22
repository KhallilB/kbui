import { describe, expect, test } from "bun:test";
import { type Linked, rangeOf, relate } from "./linked";

const job: Linked<"hours" | "rate" | "price"> = {
  factors: ["hours", "rate"],
  product: "price",
  limits: { hours: [10, 99], rate: [10, 99], price: [100, 9800] },
  gives: { hours: "price", rate: "price", price: "rate" },
};
const start = { hours: 40, rate: 30, price: 1200 };

describe("relate", () => {
  test("the one value nobody holds takes up the change", () => {
    expect(relate(job, start, "price", "hours", 48)).toEqual({ hours: 48, rate: 25, price: 1200 });
    expect(relate(job, start, "price", "rate", 60)).toEqual({ hours: 20, rate: 60, price: 1200 });
    expect(relate(job, start, "rate", "hours", 50)).toEqual({ hours: 50, rate: 30, price: 1500 });
    expect(relate(job, start, "rate", "price", 900)).toEqual({ hours: 30, rate: 30, price: 900 });
    expect(relate(job, start, "hours", "price", 1600)).toEqual({
      hours: 40,
      rate: 40,
      price: 1600,
    });
  });
  test("changing the held value itself moves the agreed partner", () => {
    expect(relate(job, start, "price", "price", 2000)).toEqual({
      hours: 40,
      rate: 50,
      price: 2000,
    });
    expect(relate(job, start, "hours", "hours", 20)).toEqual({ hours: 20, rate: 30, price: 600 });
  });
  test("stops where another value would leave its limits", () => {
    const { hours, rate, price } = relate(job, start, "price", "hours", 11);
    expect(rate).toBeCloseTo(99);
    expect(hours * rate).toBeCloseTo(1200);
    expect(price).toBe(1200);
    expect(rangeOf(job, start, "price", "hours")).toEqual([1200 / 99, 99]);
    expect(rangeOf(job, start, "rate", "price")).toEqual([300, 2970]);
  });
  test("every reachable state still multiplies out", () => {
    let values = start;
    const ids = ["hours", "rate", "price"] as const;
    for (let i = 0; i < 600; i++) {
      const id = ids[(i * 7) % 3];
      const [low, high] = job.limits[id];
      values = relate(
        job,
        values,
        ids[(i * 5 + 1) % 3],
        id,
        low + ((i * 37) % 101) * ((high - low) / 100),
      );
      expect(values.hours * values.rate).toBeCloseTo(values.price, 6);
      for (const name of ids) {
        expect(values[name]).toBeGreaterThanOrEqual(job.limits[name][0] - 1e-6);
        expect(values[name]).toBeLessThanOrEqual(job.limits[name][1] + 1e-6);
      }
    }
  });
});
