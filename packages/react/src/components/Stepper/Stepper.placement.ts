import { definePlacement } from "../../protocol/placement";

// A column of steps when compact; one row of equal columns from medium.
export const placement = definePlacement({
  root: ".kb-stepper",
  rules: [
    { part: ":scope", place: "fill" },
    { part: ".kb-stepper-step", of: ".kb-stepper-item", place: "fill" },
    { part: ".kb-stepper-list", place: "stack", at: ["compact"] },
    { part: ".kb-stepper-list", place: "line", at: ["medium", "wide"] },
  ],
});
