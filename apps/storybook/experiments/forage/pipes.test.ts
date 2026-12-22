import { describe, expect, test } from "bun:test";
import { planPipes, turnsFor } from "./pipes";

describe("turnsFor", () => {
  const needs = [6, 4, 2, 5, 3, 5, 4];
  test("never asks the tap for more than it gives, and waters every bed once", () => {
    for (let flow = 6; flow <= 40; flow++) {
      const turns = turnsFor(needs, flow);
      for (const turn of turns)
        expect(turn.reduce((sum, bed) => sum + needs[bed], 0)).toBeLessThanOrEqual(flow);
      expect(turns.flat().sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
  });
  test("a stronger tap needs fewer turns", () => {
    expect(turnsFor(needs, 29)).toHaveLength(1);
    expect(turnsFor(needs, 15)).toHaveLength(2);
    expect(turnsFor(needs, 10)).toHaveLength(3);
  });
  test("a bed the tap cannot fill gets a turn alone", () => {
    expect(turnsFor([8, 2], 5)).toEqual([[0], [1]]);
  });
});

describe("planPipes", () => {
  // Tap 0, trunk to 1, then two beds; 4 is a leftover that waters nothing.
  const net = {
    x: [0, 100, 200, 100, 0],
    y: [0, 0, 0, 100, 100],
    end: [0, 1, 1, 2, 1, 3, 0, 4],
    alive: [true, true, true, true],
    spots: [0, 2, 3],
  };
  test("sizes each pipe for the busiest turn and counts joints", () => {
    const plan = planPipes(net, [12, 5], 20, 10);
    expect(plan.runs.map(({ size, metres }) => [size, metres])).toEqual([
      [25, 10],
      [19, 10],
      [13, 10],
    ]);
    expect(plan.joints).toBe(1);
    expect(plan.dry).toEqual([]);
  });
  test("watering in turns lets the trunk be thinner", () => {
    const plan = planPipes(net, [12, 5], 12, 10);
    expect(plan.turns).toHaveLength(2);
    expect(plan.runs.map(({ size, metres }) => [size, metres])).toEqual([
      [19, 20],
      [13, 10],
    ]);
  });
  test("a pipe that runs on past a bed needs a joint there", () => {
    const line = { ...net, end: [0, 1, 1, 2], alive: [true, true], spots: [0, 1, 2] };
    expect(planPipes(line, [4, 5], 20, 10).joints).toBe(1);
  });
  test("says which beds no pipe reaches", () => {
    expect(planPipes({ ...net, alive: [true, true, false, true] }, [12, 5], 20, 10).dry).toEqual([
      1,
    ]);
  });
});
