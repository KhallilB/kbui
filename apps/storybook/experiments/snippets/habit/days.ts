export const DAYS = 28;
export type Day = "done" | "missed" | "today" | "ahead";

/** Days before today are done or missed; today counts once it is ticked. */
export function daysOf(missed: ReadonlySet<number>, today: number, doneToday: boolean): Day[] {
  return Array.from({ length: DAYS }, (_, day) => {
    if (day > today) return "ahead";
    if (day === today) return doneToday ? "done" : "today";
    return missed.has(day) ? "missed" : "done";
  });
}

/** A gap is mended by the next day you turn up; it never sends the count back to zero. */
export function tallyOf(days: readonly Day[]) {
  const last = days.lastIndexOf("done");
  let mends = 0;
  let open = false;
  days.forEach((day, at) => {
    if (day === "missed" && days[at - 1] !== "missed" && at < last) mends++;
    if (day === "missed" && at > last) open = true;
  });
  const done = days.filter((day) => day === "done").length;
  return {
    done,
    mends,
    /** A gap you have not come back from yet. */
    open,
    share: done / days.length,
    left: days.filter((day) => day === "ahead" || day === "today").length,
    weeks: [0, 1, 2, 3].map(
      (week) => days.slice(week * 7, week * 7 + 7).filter((day) => day === "done").length / 7,
    ),
  };
}
