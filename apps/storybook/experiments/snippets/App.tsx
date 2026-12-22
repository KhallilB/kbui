import { Switch } from "@kb.ui/react";
import { useState } from "react";
import { FloorContext } from "../kit/Scene";
import { Alarm } from "./alarm/Alarm";
import { Approve } from "./approve/Approve";
import { Habit } from "./habit/Habit";
import { Knit } from "./knit/Knit";
import { Poster } from "./poster/Poster";
import { Recipe } from "./recipe/Recipe";
import { Sleep } from "./sleep/Sleep";

const SNIPPETS = [
  { id: "approve", job: "Approve a request" },
  { id: "habit", job: "Keep a habit" },
  { id: "alarm", job: "Set an alarm" },
  { id: "recipe", job: "Tweak a recipe" },
  { id: "poster", job: "Make a poster" },
  { id: "knit", job: "Knit a name" },
  { id: "sleep", job: "Fall asleep" },
];

export function App() {
  const [flat, setFlat] = useState(false);
  const [still, setStill] = useState(false);
  return (
    <FloorContext.Provider value={{ flat, still }}>
      <header className="top" data-kb-renderer="css">
        <h1>Seven materials, seven jobs</h1>
        <nav aria-label="Snippets">
          {SNIPPETS.map(({ id, job }) => (
            <a key={id} href={`#${id}`}>
              {job}
            </a>
          ))}
        </nav>
        <div className="top-floors">
          <Switch label="No motion" checked={still} onCheckedChange={setStill} />
          <Switch label="Flat picture" checked={flat} onCheckedChange={setFlat} />
        </div>
      </header>
      <main>
        <Approve />
        <Habit />
        <Alarm />
        <Recipe />
        <Poster />
        <Knit />
        <Sleep />
      </main>
    </FloorContext.Provider>
  );
}
