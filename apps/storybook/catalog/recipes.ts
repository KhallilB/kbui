import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCsf } from "storybook/internal/csf-tools";
import { type RecipeDefinition, recipeDefinitions, systemGuide } from "./content.ts";
import { definitions } from "./definitions.ts";
import type { RecipeReference } from "./types";

const root = fileURLToPath(new URL("../../../", import.meta.url));

export function loadRecipes(
  directory = root,
  registry: RecipeDefinition[] = recipeDefinitions,
): RecipeReference[] {
  return registry.map((definition) => {
    for (const component of definition.components)
      if (!definitions[component]) throw new Error(`Unknown recipe component: ${component}`);
    const path = resolve(directory, definition.storyFile);
    const csf = loadCsf(readFileSync(path, "utf8"), {
      fileName: path,
      makeTitle: (title) => title,
    }).parse();
    const stories = csf.stories.map((story) => ({
      id: story.id,
      name: story.name ?? story.localName ?? story.id,
      exportName: Object.keys(csf._stories).find((key) => csf._stories[key]?.id === story.id) ?? "",
    }));
    if (!stories.some((story) => story.id === definition.defaultStoryId))
      throw new Error(`Missing default recipe story: ${definition.defaultStoryId}`);
    // Pages link to these on GitHub, where a stale path is a dead link.
    for (const file of definition.files)
      if (!existsSync(resolve(directory, file))) throw new Error(`Missing demo source: ${file}`);
    return {
      ...definition,
      docsId: `${definition.defaultStoryId.split("--")[0]}--docs`,
      stories,
    };
  });
}

export function loadSystemContent() {
  return { recipes: loadRecipes(), guide: readFileSync(resolve(root, systemGuide), "utf8") };
}

export const systemContentFiles = [
  systemGuide,
  ...recipeDefinitions.map((entry) => entry.storyFile),
].map((path) => resolve(root, path));
