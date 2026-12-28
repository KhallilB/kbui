import content from "virtual:kbui-system";
import { Canvas } from "@storybook/addon-docs/blocks";
import type { ComponentProps } from "react";

export function RecipeDocs({ name, stories }: { name: string; stories: Record<string, unknown> }) {
  const recipe = content.recipes.find((entry) => entry.name === name);
  if (!recipe) throw new Error(`Missing demo: ${name}`);
  return (
    <>
      <p>Demo · Runs on sample data</p>
      <h1>{recipe.name} demo</h1>
      <p>{recipe.description}</p>
      <h2>Runnable examples</h2>
      {recipe.stories.map((story) => (
        <section key={story.id} aria-label={story.name}>
          <h3>{story.name}</h3>
          <Canvas of={stories[story.exportName] as ComponentProps<typeof Canvas>["of"]} />
        </section>
      ))}
    </>
  );
}
