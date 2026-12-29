#!/usr/bin/env bash
set -euo pipefail

if [[ -n ${BASE_SHA:-} ]] && git diff --quiet --no-renames "$BASE_SHA" HEAD -- \
  .dockerignore docker apps packages docs/guides/components-and-recipes.md \
  package.json bun.lock tsconfig.base.json scripts deployment .github/workflows/ci.yml; then
  exit 0
fi

repo=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/context" "$tmp/source"
git archive HEAD | tar -x -C "$tmp/source"
test ! -e "$tmp/source/docker/docs/Dockerfile.dockerignore"
cp "$tmp/source/.dockerignore" "$tmp/context/"
cd "$tmp/context"
printf 'FROM scratch\nCOPY . /\n' > Dockerfile
mkdir -p apps/example docs/guides
touch apps/example/keep.ts docs/guides/{components-and-recipes,other}.md
for file in .env.local debug.log playwright-report/index.html test-results/trace.zip \
  .playwright/session.json .claude/settings.json .codex/config.toml .agents/test \
  .internal/test .waveboard/test AGENTS.md .infigraph/test; do
  mkdir -p "apps/example/$(dirname "$file")"
  touch "apps/example/$file"
done
docker build --output "type=local,dest=$tmp/context-out" .
cd "$tmp/context-out"
test "$(ls -A apps/example)" = keep.ts
test "$(ls -A docs/guides)" = components-and-recipes.md

cd "$tmp/source"
docker build -f docker/docs/Dockerfile --output "type=local,dest=$tmp/image" .
cd "$repo"
site="$tmp/image/usr/share/nginx/storybook"
test -s "$site/iframe.html"
bun -e 'const entries = Object.values(require(process.argv[1]).entries);
  if (!entries.length || entries.some(e => e.importPath.startsWith("./stories/"))) process.exit(1)' "$site/index.json"
