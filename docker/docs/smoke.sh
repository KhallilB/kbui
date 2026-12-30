#!/usr/bin/env bash
set -euo pipefail
image="kbui-docs-test-$$"
docker build --no-cache -t "$image" -f docker/docs/Dockerfile .
container=$(docker run -d --rm -p 127.0.0.1::80 "$image")
cleanup() {
  docker stop "$container" >/dev/null
  docker image rm "$image" >/dev/null
}
trap cleanup EXIT
base="http://$(docker port "$container" 80/tcp)"
curl -fsS --retry 5 --retry-all-errors "$base/" >/dev/null
node --input-type=module - "$base" <<'JS'
import assert from "node:assert/strict";
const base = process.argv[2];
const index = await fetch(base + "/index.json");
assert.match(index.headers.get("content-type"), /application\/json/);
assert(Object.values((await index.json()).entries).some(entry => entry.type === "story"));
const html = await (await fetch(base + "/")).text();
const asset = html.match(/(?:src|href)=["']([^"']+\.js)["']/)?.[1];
assert(asset);
const js = await fetch(new URL(asset, base));
assert.equal(js.status, 200);
assert.match(js.headers.get("content-type"), /javascript/);
assert.equal((await fetch(base + "/missing.js")).status, 404);
assert.equal(await (await fetch(base + "/nested/route")).text(), html);
JS
