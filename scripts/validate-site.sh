#!/usr/bin/env bash
set -euo pipefail

stage=${1:-all}
if [[ $# -gt 1 ]] || [[ ! "$stage" =~ ^(all|stories|stories-default|stories-reduced-motion|overlays|themes|responsive|responsive-desktop|responsive-mobile|built|built-site|built-docs|built-journeys)$ ]]; then
  echo "Usage: validate-site.sh [all|stories|stories-default|stories-reduced-motion|overlays|themes|responsive|responsive-desktop|responsive-mobile|built|built-site|built-docs|built-journeys]" >&2
  exit 2
fi
# SITE_SHARD=i/n splits the stories, themes, docs and journey suites across CI jobs.
shard=()
if [[ -n "${SITE_SHARD:-}" ]]; then
  if [[ ! "$SITE_SHARD" =~ ^[1-9][0-9]*/[1-9][0-9]*$ ]]; then
    echo "SITE_SHARD must look like 1/2" >&2
    exit 2
  fi
  index=${SITE_SHARD%/*}
  total=${SITE_SHARD#*/}
  if (( ${#index} > ${#total} )) || [[ ${#index} == ${#total} && "$index" > "$total" ]]; then
    echo "SITE_SHARD index exceeds total" >&2
    exit 2
  fi
  shard=(--shard="$SITE_SHARD")
fi

run_check() {
  local label=$1
  shift
  if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
    echo "::group::$label"
  else
    printf '\n==> %s\n' "$label"
  fi
  "$@"
  if [[ "${GITHUB_ACTIONS:-}" == true ]]; then echo "::endgroup::"; fi
}

validate_stories() {
  run_check "Test: stories" bun run test:stories
}

# CI splits stories and layouts by Vitest project; each list must cover its config.
validate_stories_project() {
  run_check "Test: stories ($1)" bun run --cwd apps/storybook test --project "$1" ${shard[@]+"${shard[@]}"}
}

validate_overlays() {
  run_check "Test: overlay compatibility" bun run test:overlays
}

validate_themes() {
  run_check "Test: themes" bun run --cwd apps/storybook test:themes --maxWorkers=1 ${shard[@]+"${shard[@]}"}
}

validate_responsive() {
  run_check "Test: layouts" bun run --cwd apps/storybook test:site
  run_check "Test: accessibility" bun run --cwd apps/storybook test:a11y
}

validate_layouts() {
  local label=$1
  shift
  local projects=()
  for project in "$@"; do projects+=(--project "$project"); done
  run_check "Test: layouts ($label)" bun run --cwd apps/storybook test:site "${projects[@]}"
}

# built = built-site + built-docs + built-journeys, sharing one site build.
validate_built() (
  part=$1
  wants() { [[ "$part" == built || "$part" == "built-$1" ]]; }
  site_port=${SITE_VALIDATION_PORT:-4175}
  qa_port=$((site_port + 1))
  ports=("$site_port")
  if wants site; then ports+=("$qa_port"); fi
  python3 - "${ports[@]}" <<'PY'
import socket
import sys

for port in map(int, sys.argv[1:]):
    with socket.socket() as listener:
        try:
            listener.bind(("127.0.0.1", port))
        except OSError as error:
            raise SystemExit(f"Validation port {port} is unavailable: {error}")
PY
  if wants site; then
    run_check "Install deployment tools" npm ci --prefix deployment/site
    run_check "Deployment contracts" npm test --prefix deployment/site
    run_check "Theme override contracts" bun run --cwd apps/storybook verify:overrides
  fi
  run_check "Build public site and Storybook" bun run --cwd apps/storybook build:site
  run_check "Stage production site" bun scripts/site-stage.ts

  qa_output=$(mktemp -d)
  cleanup() {
    for pid in "${site_server_pid:-}" "${qa_server_pid:-}"; do
      if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; fi
    done
    rm -rf "$qa_output"
  }
  trap cleanup EXIT

  if wants site; then
    run_check "Build internal control fixtures" bun run --cwd apps/storybook build:internal --output-dir "$qa_output/storybook"
  fi
  node apps/storybook/node_modules/vite/bin/vite.js preview --config apps/storybook/vite.site.config.ts --host 127.0.0.1 --port "$site_port" --strictPort --outDir "$PWD/deployment/site/public" &
  site_server_pid=$!
  if wants site; then
    node apps/storybook/node_modules/vite/bin/vite.js preview --config apps/storybook/vite.site.config.ts --host 127.0.0.1 --port "$qa_port" --strictPort --outDir "$qa_output" &
    qa_server_pid=$!
  fi
  curl --fail --retry 8 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$site_port/" > /dev/null
  if wants site; then
    curl --fail --retry 8 --retry-connrefused --retry-delay 1 "http://127.0.0.1:$qa_port/storybook/index.json" > /dev/null
  fi
  if wants site; then
    run_check "Storybook navigation and themes" env STORYBOOK_URL=http://127.0.0.1:$site_port/storybook bun run --cwd apps/storybook verify:storybook
    run_check "Recipe documentation and navigation" env RECIPE_SITE_URL=http://127.0.0.1:$site_port bun run --cwd apps/storybook verify:recipes
  fi
  if wants docs; then
    run_check "Component documentation" env STORYBOOK_URL=http://127.0.0.1:$site_port/storybook bun run --cwd apps/storybook verify:component-docs ${shard[@]+"${shard[@]}"}
  fi
  if wants journeys; then
    run_check "Chromium and WebKit site journeys" env CATALOG_PREVIEW_URL=http://127.0.0.1:$site_port bun run --cwd apps/storybook verify:release ${shard[@]+"${shard[@]}"}
  fi
  if wants site; then
    run_check "Form controls and reflow" env CONTROL_EDGES_URL=http://127.0.0.1:$qa_port/storybook bun run --cwd apps/storybook verify:controls
    run_check "Resin visibility" env CONTROL_EDGES_URL=http://127.0.0.1:$qa_port/storybook bun run --cwd apps/storybook verify:resin
    run_check "Keyboard focus" env CONTROL_EDGES_URL=http://127.0.0.1:$qa_port/storybook bun run --cwd apps/storybook verify:focus
    run_check "Preview layouts" env CATALOG_PREVIEW_URL=http://127.0.0.1:$site_port PREVIEW_SCOPE=sample bun run --cwd apps/storybook verify:previews
    run_check "Chat browser checks" env CONTROL_EDGES_URL=http://127.0.0.1:$qa_port/storybook bun run --cwd apps/storybook verify:chat
  fi

  if wants site; then
    run_check "Build deployment package" npm run build --prefix deployment/site
    run_check "Deployment dry-run" npm run check --prefix deployment/site
  fi
)

case "$stage" in
  all)
    validate_stories
    validate_overlays
    validate_themes
    validate_responsive
    validate_built built
    ;;
  stories) validate_stories ;;
  stories-default) validate_stories_project chromium ;;
  stories-reduced-motion) validate_stories_project chromium-reduced-motion ;;
  overlays) validate_overlays ;;
  themes) validate_themes ;;
  responsive) validate_responsive ;;
  responsive-desktop) validate_layouts desktop small-laptop small-desktop desktop forced-colors ;;
  responsive-mobile)
    validate_layouts mobile narrow-mobile mobile tablet
    run_check "Test: accessibility" bun run --cwd apps/storybook test:a11y
    ;;
  built | built-site | built-docs | built-journeys) validate_built "$stage" ;;
esac
