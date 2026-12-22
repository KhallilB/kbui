import { describe, expect, test } from "bun:test";
import { fadeOf, HUB, inTime, LONGEST, loudness, minutesFor, radiusOf, wind } from "./timer";

describe("tape", () => {
  test("is as thick as the time on it", () => {
    expect(radiusOf(0)).toBe(HUB);
    expect(radiusOf(45)).toBeCloseTo(7.32, 1);
    expect(radiusOf(LONGEST)).toBeLessThan(9.2);
  });
  test("keeps its area when it moves to the other reel", () => {
    const area = (minutes: number) => radiusOf(minutes) ** 2 - HUB ** 2;
    expect(area(30) + area(15)).toBeCloseTo(area(45), 6);
  });
});

describe("turning the reel", () => {
  test("one turn is half an hour, in steps of five, within the limits", () => {
    expect(wind(45, Math.PI)).toBe(60);
    expect(wind(45, -0.2)).toBe(45);
    expect(wind(45, 40)).toBe(LONGEST);
    expect(wind(45, -40)).toBe(5);
  });
});

describe("fading out", () => {
  test("starts five minutes before the end, sooner for a short timer", () => {
    expect(fadeOf(45)).toBe(5);
    expect(fadeOf(5)).toBe(2);
  });
  test("is full before, silent at the end and never jumps up", () => {
    expect(loudness(20, 5)).toBe(1);
    expect(loudness(0, 5)).toBe(0);
    let last = 1;
    for (let left = 5; left >= 0; left -= 0.1) {
      expect(loudness(left, 5)).toBeLessThanOrEqual(last);
      last = loudness(left, 5);
    }
  });
});

describe("words", () => {
  test("count down in minutes, then seconds", () => {
    expect(inTime(44.2)).toBe("45 minutes");
    expect(inTime(1)).toBe("1 minute");
    expect(inTime(0.33)).toBe("20 seconds");
  });
  test("adding time never passes the longest tape", () => {
    expect(minutesFor(88)).toBe(LONGEST);
  });
});
