import content from "virtual:kbui-system";
import { Button, Container, Heading, Text } from "@kb.ui/react";
import { useEffect, useState } from "react";
import { retiredRecipes, systemGuide } from "../catalog/content";
import type { RecipeReference } from "../catalog/types";
import { StoryPreview } from "./CatalogPreview";
import { previewUrl } from "./catalog-model";
import { GuideContent } from "./GuideContent";
import { SiteFrame, SiteLink, useSiteTheme } from "./SiteFrame";
import "./recipes.css";

const sourceRoot = "https://github.com/KhallilB/kbui/blob/main/";

function RecipePreview({ src, title }: { src: string; title: string }) {
  const theme = useSiteTheme();
  const [status, setStatus] = useState<"loading" | "ready" | "slow" | "failed">("loading");
  const [generation, setGeneration] = useState(0);
  return (
    <section aria-label="Live demo" className="recipe-preview">
      <StoryPreview
        src={src}
        title={title}
        layout={{ width: 1120, minimum: 240 }}
        expanded={false}
        appearance={{ theme }}
        generation={generation}
        pending={status === "loading"}
        status={
          status === "loading"
            ? "Loading live example…"
            : status === "ready"
              ? ""
              : "Preview unavailable. Retry or open the example directly."
        }
        onLoad={() => setStatus("ready")}
        onSlow={() => setStatus("slow")}
        onError={() => setStatus("failed")}
      />
      {(status === "slow" || status === "failed") && (
        <Text>
          <Button
            variant="secondary"
            onClick={() => {
              setStatus("loading");
              setGeneration((value) => value + 1);
            }}
          >
            Retry preview
          </Button>{" "}
          <a href={src}>Open example directly</a>
        </Text>
      )}
    </section>
  );
}

function RecipeDetails({
  recipe,
  state,
  siteRoot,
  storybookRoot,
}: {
  recipe: RecipeReference;
  state: string | null;
  siteRoot: string;
  storybookRoot: string;
}) {
  const story =
    recipe.stories.find((entry) => entry.id === state) ??
    recipe.stories.find((entry) => entry.id === recipe.defaultStoryId);
  if (!story) throw new Error(`Missing demo example: ${recipe.name}`);
  return (
    <>
      <div className="page-heading">
        <Text className="page-kicker">Demo · Runs on sample data</Text>
        <Heading level={1}>{recipe.name}</Heading>
        <Text>{recipe.description}</Text>
      </div>
      <nav className="recipe-links" aria-label="Demo links">
        <SiteLink href={`${siteRoot}recipes/`}>Browse demos</SiteLink>
        <a href={`${storybookRoot}?path=/docs/${recipe.docsId}`}>Open in Storybook</a>
        <a href={`${sourceRoot}${recipe.files[0]}`}>View source on GitHub</a>
      </nav>
      <nav className="recipe-links" aria-label="Components used">
        {recipe.components.map((name) => (
          <SiteLink key={name} href={`${siteRoot}components/?component=${name.toLowerCase()}`}>
            {name}
          </SiteLink>
        ))}
      </nav>
      <Heading level={2} id="recipe-example">
        Live example
      </Heading>
      <nav className="recipe-links" aria-label="Demo examples">
        {recipe.stories.map((entry) => (
          <SiteLink
            key={entry.id}
            href={`${siteRoot}recipes/?recipe=${recipe.id}&state=${entry.id}`}
            aria-current={entry.id === story.id ? "true" : undefined}
          >
            {entry.name}
          </SiteLink>
        ))}
      </nav>
      {state && state !== story.id && (
        <Text role="status">That example is unavailable. Showing {story.name}.</Text>
      )}
      <RecipePreview
        key={story.id}
        title={`${recipe.name} — ${story.name} live example`}
        src={previewUrl(storybookRoot, story.id)}
      />
    </>
  );
}

const replaceWindowLocation = (href: string) => window.location.replace(href);

export function Recipes({
  siteRoot = "../",
  storybookRoot = "../storybook/",
  search = "",
  hash = "",
  replaceLocation = replaceWindowLocation,
}: {
  siteRoot?: string;
  storybookRoot?: string;
  search?: string;
  hash?: string;
  replaceLocation?: (href: string) => void;
}) {
  const params = new URLSearchParams(search);
  const requested = params.get("recipe");
  const recipe = content.recipes.find((entry) => entry.id === requested);
  const retired = requested ? retiredRecipes[requested] : undefined;
  const theme = params.get("theme");
  const component = retired
    ? `${siteRoot}components/?${new URLSearchParams({ component: retired, ...(theme && { theme }) })}${hash}`
    : undefined;
  useEffect(() => {
    if (component) replaceLocation(component);
  }, [component, replaceLocation]);
  return (
    <SiteFrame
      current="recipes"
      className="kbui-recipes"
      siteRoot={siteRoot}
      storybookRoot={storybookRoot}
    >
      <Container as="main" id="main" className="inner-page">
        {recipe ? (
          <RecipeDetails
            recipe={recipe}
            state={params.get("state")}
            siteRoot={siteRoot}
            storybookRoot={storybookRoot}
          />
        ) : component ? (
          <div className="page-heading">
            <Heading level={1}>Recipe moved</Heading>
            <Text>This recipe is now a package component.</Text>
            <SiteLink href={component}>Open the component</SiteLink>
          </div>
        ) : requested ? (
          <div className="page-heading">
            <Heading level={1}>Demo unavailable</Heading>
            <Text>This demo is unavailable. Choose another from the list.</Text>
            <SiteLink href={`${siteRoot}recipes/`}>Browse demos</SiteLink>
          </div>
        ) : (
          <>
            <div className="page-heading">
              <Text className="page-kicker">Built with kbui</Text>
              <Heading level={1}>Demos</Heading>
              <Text>Try whole tasks built from kbui components.</Text>
            </div>
            <ul className="recipe-directory" aria-label="Available demos">
              {content.recipes.map((entry) => (
                <li key={entry.id}>
                  <Heading level={2}>
                    <SiteLink href={`${siteRoot}recipes/?recipe=${entry.id}`}>
                      {entry.name}
                    </SiteLink>
                  </Heading>
                  <Text>{entry.description}</Text>
                </li>
              ))}
            </ul>
            <section id="system-guide" aria-labelledby="system-guide-title">
              <Heading level={2} id="system-guide-title">
                Components and demos
              </Heading>
              <GuideContent markdown={content.guide} path={systemGuide} siteRoot={siteRoot} />
            </section>
          </>
        )}
      </Container>
    </SiteFrame>
  );
}
