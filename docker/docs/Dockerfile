FROM oven/bun:1.3.11 AS build
WORKDIR /app
COPY package.json bun.lock ./
COPY packages ./packages
COPY apps ./apps
COPY docs/guides/components-and-recipes.md ./docs/guides/
COPY tsconfig.base.json ./
RUN bun install --frozen-lockfile --ignore-scripts
RUN bun run build && bun run --cwd apps/storybook build-storybook --output-dir dist/storybook
COPY scripts/site-stage.ts scripts/public-copy.ts ./scripts/
RUN bun scripts/site-stage.ts --preview

FROM nginx:alpine
COPY docker/docs/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/storybook/dist/storybook /usr/share/nginx/storybook
