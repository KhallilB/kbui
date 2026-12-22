import { Switch } from "@kb.ui/react";
import { useState } from "react";
import { Elbow } from "./elbow/Elbow";
import { Forage } from "./forage/Forage";
import { FloorContext } from "./kit/Scene";
import { Nodal } from "./nodal/Nodal";
import { Parts } from "./parts/Parts";
import { Umbra } from "./umbra/Umbra";

const WORLDS = [
  {
    id: "umbra",
    job: "Price a job",
    who: "A freelancer writing a quote",
    how: "Hours times rate is the price. Say which one can’t move, change another, and copy the finished quote.",
    language:
      "Umbra: one hanging object throws both numbers as shadows. They only read once the deal is settled.",
    parts: "Linked values, Ruler, Scene",
  },
  {
    id: "nodal",
    job: "Place your speaker",
    who: "Anyone setting up music in a real room",
    how: "Type in your room, put the chair where you sit, and it finds the spot where bass is most even. You can hear the difference.",
    language: "Nodal: salt on a steel floor collects where each note goes quiet.",
    parts: "Point, Ruler, Scene",
  },
  {
    id: "elbow",
    job: "Split your pay",
    who: "Anyone planning a month",
    how: "Give savings more and watch what pays for it. It always adds up to your pay, and tells you when you reach your goal.",
    language: "Elbow: the words are the budget, and they shove each other to make room.",
    parts: "Allotment",
  },
  {
    id: "forage",
    job: "Water the garden",
    who: "Someone laying garden pipe at the weekend",
    how: "Place the tap and the beds, and get a shopping list: pipe by size, joints, and which beds to water together.",
    language: "Forage: a slime mould spreads everywhere, then keeps the pipes worth buying.",
    parts: "Point, Scene",
  },
];

export function App() {
  const [flat, setFlat] = useState(false);
  const [still, setStill] = useState(false);
  return (
    <FloorContext.Provider value={{ flat, still }}>
      <header className="top" data-kb-renderer="css">
        <h1>Four tools built on kbui</h1>
        <nav aria-label="Tools">
          {WORLDS.map(({ id, job }) => (
            <a key={id} href={`#${id}`}>
              {job}
            </a>
          ))}
          <a href="#parts">The parts</a>
        </nav>
        <div className="top-floors">
          <Switch label="No motion" checked={still} onCheckedChange={setStill} />
          <Switch label="Flat picture" checked={flat} onCheckedChange={setFlat} />
        </div>
      </header>
      <main>
        <Umbra />
        <Nodal />
        <Elbow />
        <Forage />
        <Parts />
      </main>
      <footer className="notes">
        <h2>What each one is for</h2>
        <p>
          Four jobs people do for real, each with its own look. The thing you see is always the
          thing you are deciding.
        </p>
        <table>
          <thead>
            <tr>
              <th scope="col">Job</th>
              <th scope="col">Who it helps</th>
              <th scope="col">What it does for them</th>
              <th scope="col">Language and new parts</th>
            </tr>
          </thead>
          <tbody>
            {WORLDS.map(({ id, job, who, how, language, parts }) => (
              <tr key={id}>
                <th scope="row">
                  <a href={`#${id}`}>{job}</a>
                </th>
                <td>{who}</td>
                <td>{how}</td>
                <td>
                  {language} Built with {parts}.
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Every number, choice, switch, toggle, table and button is a kbui component. The new parts
          are not in kbui yet. The room sound, pipe sizes and joint counts are good planning
          estimates, not measurements.
        </p>
      </footer>
    </FloorContext.Provider>
  );
}
