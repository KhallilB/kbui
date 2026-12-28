# Components and demos

Import a component when you want something to build with. Try a demo to see how components handle a whole task. The workspace demo shows them working together in one app.

## What each part provides

| You need | Start with |
| --- | --- |
| Tokens, themes, styling or setup | Foundations and guides |
| A supported API to import from `@kb.ui/react` | Components |
| A whole task, working from start to finish | Demos |
| Several screens in one app | The workspace demo |

Layout is a component category. A component can use other components; size alone does not make it a demo.

## Import a component

kbui maintains the component, its tests, documentation and compatibility across releases. Your app supplies content, handlers and anything the component reference asks you to handle.

Upgrade the package to get component fixes. Check release notes for changes and migration steps. You still need to check accessibility in your own page.

## Try a demo

Each demo is one complete task on sample data. [ListDetail](https://kbui.kcb.pro/recipes/?recipe=listdetail) works through a queue of requests, [Inbox](https://kbui.kcb.pro/recipes/?recipe=inbox) reads and answers messages, and [RequestIntake](https://kbui.kcb.pro/recipes/?recipe=requestintake) prepares a new request. Use them to judge how kbui behaves with real states: empty lists, long text, invalid fields, and saves that are slow or fail.

Demos are not a supported API. Their code can change in any release without a migration note. Read the source on GitHub to see how a task is put together, then build yours from the components. [Developing components and screen patterns](component-and-screen-patterns.md#keep-peoples-work-safe) lists the behavior worth keeping.

### The flow contract

Demos that share a kind of task are tested against one set of rules, so they behave alike. ListDetail and Inbox share the list-and-detail rules: where focus goes when you open a record or go back, what browser history does, what survives a resize, and how drafts, saves and errors behave. RequestIntake has its own rules for validation, assignment, preparing a request and editing it again. The rules run as browser tests, and fail when a demo breaks one.

### When a demo becomes a component

Consider a package component when several real apps need the same behavior or layout, and existing components do not express it clearly. Repeated code alone is not enough: some layouts are easier to keep in each app.

## If you copied a recipe

Demos used to be offered as recipes: source to copy into your app. kbui no longer offers that. A copy already in your app keeps working and stays yours, but kbui no longer documents it or lists changes to it.

### Retired recipes

PageHeader and FormSection were copied recipes before they became package components. Import `PageHeader` or `FormSection` from `@kb.ui/react` instead; the old recipe links open the component pages.

To move a copy to the package component:

| In your copy | In the package component |
| --- | --- |
| PageHeader `level` | `headingLevel`, from 1 to 3 |
| PageHeader `metadata`, on its own row | `meta`, beside the title |
| PageHeader renders `<header>` | Renders `<div>`; wrap it in `<header>` if you need the element |
| FormSection `level` | `headingLevel`, from 2 to 6 |
| FormSection titles its group with `<legend>` | Titles it with a heading and `aria-labelledby` |
| FormSection shows `error` before the fields | Shows `error` after the fields |

## Try the workspace demo

The workspace demo runs settings and a job queue in one app built from kbui components. Try it to see how the pieces behave together. Its sample content and demo actions belong to the demo; they do not add package features.

## Contribute without duplicating content

Keep API details in the component reference and running examples in source and stories. The content index connects those files to the website and Storybook. Follow the [demo contribution steps](https://github.com/KhallilB/kbui/blob/main/CONTRIBUTING.md#components-and-demos) for registration and checks.
