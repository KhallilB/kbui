import assert from "node:assert/strict";
import test from "node:test";
import { cleanupPreview, sweepPreviews } from "./cleanup-preview.mjs";

// Mirrors github-script's Context: `repo` is a prototype getter that object spread drops.
class Context {
  ref = "refs/heads/main";
  payload = { number: 59 };
  get repo() {
    return { owner: "example", repo: "ui" };
  }
}
const context = new Context();
const sha = "a".repeat(40);
const version = (id, pr = 59) => ({ id, annotations: { "workers/message": `PR ${pr} ${sha}` } });
const ids = [1, 2, 3].map((n) => `abcd0000-0000-4000-8000-${String(n).padStart(12, "0")}`);

function fixture({
  state = "closed",
  fork = false,
  pages = [[version(ids[0])]],
  active,
  history = active
    ? [{ versions: active.map((version_id) => ({ version_id, percentage: 100 })) }]
    : [],
  pageCount = true,
  latest,
  states = {},
  open = [],
  deployments = [],
} = {}) {
  const calls = [];
  const deleted = [];
  const inactive = [];
  const removedDeployments = [];
  const github = {
    paginate: async (method, parameters) => (await method(parameters)).data,
    rest: {
      repos: {
        listDeployments: async ({ environment, ...repo }) => {
          assert.deepEqual(repo, { ...context.repo, per_page: 100 });
          assert.equal(environment, "kbui-preview");
          return { data: deployments };
        },
        createDeploymentStatus: async ({ deployment_id, state }) => {
          assert.equal(state, "inactive");
          inactive.push(deployment_id);
        },
        deleteDeployment: async ({ deployment_id }) => {
          // GitHub refuses to delete an active deployment.
          assert.ok(inactive.includes(deployment_id));
          removedDeployments.push(deployment_id);
        },
      },
      pulls: {
        list: async ({ state }) => {
          assert.equal(state, "open");
          return { data: open.map((ref) => ({ head: { ref } })) };
        },
        get: async ({ pull_number, ...repo }) => {
          assert.deepEqual(repo, context.repo);
          return {
            data: {
              state: states[pull_number] ?? state,
              head: { repo: { full_name: fork ? "other/ui" : "example/ui" } },
            },
          };
        },
      },
    },
  };
  const fetch = async (url, options) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, "https://api.cloudflare.com");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    calls.push(`${options.method} ${parsed.pathname}${parsed.search}`);
    if (options.method === "DELETE") {
      const id = parsed.pathname.split("/").at(-1);
      assert.ok(pages.flat().some((item) => item.id === id));
      if (id === latest) {
        const errors = [{ code: 10339, message: "The latest version cannot be deleted." }];
        return Response.json({ success: false, errors }, { status: 409 });
      }
      deleted.push(id);
      return Response.json({ success: true });
    }
    if (parsed.pathname.endsWith("/deployments")) {
      return Response.json({
        success: true,
        result: { deployments: history },
      });
    }
    assert.equal(
      parsed.pathname,
      "/client/v4/accounts/test-account/workers/workers/kbui-site-preview/versions",
    );
    const page = Number(parsed.searchParams.get("page"));
    return Response.json({
      success: true,
      result: pages[page - 1].filter((item) => !deleted.includes(item.id)),
      ...(pageCount && { result_info: { page, total_pages: pages.length } }),
    });
  };
  return {
    calls,
    deleted,
    removedDeployments,
    options: {
      github,
      context,
      fetch,
      env: { CLOUDFLARE_ACCOUNT_ID: "test-account", CLOUDFLARE_API_TOKEN: "test-token" },
    },
  };
}

test("closing or merging removes every matching PR version across pages, leaving other PRs", async () => {
  const f = fixture({ pages: [[version(ids[0]), version(ids[1], 590)], [version(ids[2])]] });
  assert.equal(await cleanupPreview(f.options), true);
  assert.deepEqual(f.deleted, [ids[0], ids[2]]);
  const firstDelete = f.calls.findIndex((call) => call.startsWith("DELETE"));
  assert.ok(f.calls.slice(0, firstDelete).some((call) => call.includes("page=2")));
  assert.ok(
    f.calls
      .filter((call) => call.startsWith("DELETE"))
      .every((call) => call.includes("/workers/workers/kbui-site-preview/versions/")),
  );
});

test("listing without a page count reads pages until a short page", async () => {
  const others = Array.from({ length: 99 }, (_, n) =>
    version(`10000000-0000-4000-8000-${String(n).padStart(12, "0")}`, 590),
  );
  const f = fixture({ pages: [[version(ids[0]), ...others], [version(ids[2])]], pageCount: false });
  assert.equal(await cleanupPreview(f.options), true);
  assert.deepEqual(f.deleted, [ids[0], ids[2]]);
});

test("newest worker upload is left for the next upload to supersede", async () => {
  const f = fixture({ pages: [[version(ids[0]), version(ids[1])]], latest: ids[1] });
  assert.equal(await cleanupPreview(f.options), true);
  assert.deepEqual(f.deleted, [ids[0]]);
});

test("reopened and fork PRs never contact Cloudflare", async () => {
  for (const input of [{ state: "open" }, { fork: true }]) {
    const f = fixture(input);
    assert.equal(await cleanupPreview(f.options), false);
    assert.deepEqual(f.calls, []);
  }
});

test("retries and PRs without previews succeed without additional deletion", async () => {
  const f = fixture();
  await cleanupPreview(f.options);
  await cleanupPreview(f.options);
  assert.deepEqual(f.deleted, [ids[0]]);
  const empty = fixture({ pages: [[]] });
  assert.equal(await cleanupPreview(empty.options), true);
  assert.deepEqual(empty.deleted, []);
});

test("unrecognized upload metadata never authorizes deletion", async () => {
  const f = fixture({
    pages: [
      [
        { id: ids[0] },
        { id: ids[1], annotations: { "workers/message": "PR 59 manual deployment" } },
      ],
    ],
  });
  await cleanupPreview(f.options);
  assert.deepEqual(f.deleted, []);
});

test("matching version serving live traffic blocks cleanup before any deletion", async () => {
  const f = fixture({
    pages: [[version(ids[0]), version(ids[1])]],
    active: [ids[1].toUpperCase()],
  });
  await assert.rejects(cleanupPreview(f.options), /serving live traffic/);
  assert.deepEqual(f.deleted, []);
});

test("an empty deployment history has no live traffic", async () => {
  const f = fixture({ history: [] });
  await cleanupPreview(f.options);
  assert.deepEqual(f.deleted, [ids[0]]);
});

test("incomplete deployment records block deletion even alongside valid records", async () => {
  for (const history of [
    [{}],
    [{ versions: null }],
    [{ versions: [{ version_id: ids[1] }, {}] }],
    [{ versions: [{ version_id: "invalid" }] }],
    [{ versions: [] }],
    [{ versions: [{ version_id: ids[1] }] }, {}],
  ]) {
    const f = fixture({ history });
    await assert.rejects(cleanupPreview(f.options), /Invalid Cloudflare/);
    assert.deepEqual(f.deleted, []);
  }
});

test("malformed later pages cannot authorize partial cleanup", async () => {
  for (const item of [
    {},
    version("invalid", 60),
    version(ids[0].toUpperCase()),
    version([ids[1]]),
    { id: ids[1], annotations: { "workers/message": [`PR 59 ${sha}`] } },
  ]) {
    const f = fixture({ pages: [[version(ids[0])], [item]] });
    await assert.rejects(cleanupPreview(f.options), /Invalid Cloudflare/);
    assert.deepEqual(f.deleted, []);
  }
});

test("partial Cloudflare successes and inconsistent page metadata block deletion", async () => {
  for (const total_pages of [2, undefined]) {
    const f = fixture({ pages: ids.map((id) => [version(id)]) });
    const original = f.options.fetch;
    f.options.fetch = (url, options) =>
      url.includes("?page=2")
        ? Response.json({
            success: true,
            result: [version(ids[1])],
            result_info: { page: 2, total_pages },
          })
        : original(url, options);
    await assert.rejects(cleanupPreview(f.options), /Cloudflare/);
    assert.deepEqual(f.deleted, []);
  }
  for (const patch of [
    { errors: [{ code: 10000 }] },
    { result_info: { page: 1, total_pages: 1, total_count: 2 } },
    { errors: { code: 10000 } },
    { result_info: { page: 2, total_pages: 2 } },
    { result_info: { page: 1, total_pages: "2" } },
    { result_info: "invalid" },
    { result_info: { page: 1, total_pages: 0 } },
    { result_info: { page: 1, count: 2 } },
    { result_info: { page: 1, per_page: 1, count: 1 } },
  ]) {
    const f = fixture();
    const original = f.options.fetch;
    f.options.fetch = (url, options) =>
      url.includes("?page=")
        ? Response.json({ success: true, result: [version(ids[0])], ...patch })
        : original(url, options);
    await assert.rejects(cleanupPreview(f.options), /Cloudflare/);
    assert.deepEqual(f.deleted, []);
  }
});

test("API rejection and malformed listings fail instead of reporting cleanup success", async () => {
  for (const response of [
    Response.json(
      { success: false, errors: [{ code: 10000, message: "Authentication error" }] },
      { status: 403 },
    ),
    Response.json({ success: true, result: {} }),
    Response.json({ success: true, result: [] }, { status: 206 }),
  ]) {
    const f = fixture();
    f.options.fetch = async () => response;
    await assert.rejects(cleanupPreview(f.options));
    assert.deepEqual(f.deleted, []);
  }
});

test("delete failure stays visible and preserves later versions for a retry", async () => {
  const f = fixture({ pages: [[version(ids[0]), version(ids[1])]] });
  const original = f.options.fetch;
  f.options.fetch = (url, options) =>
    options.method === "DELETE"
      ? Promise.resolve(Response.json({ success: false }, { status: 500 }))
      : original(url, options);
  await assert.rejects(cleanupPreview(f.options), /Cloudflare/);
  assert.deepEqual(f.deleted, []);
});

test("accepted deletion must remove versions from Cloudflare before cleanup succeeds", async () => {
  const f = fixture();
  const original = f.options.fetch;
  f.options.fetch = (url, options) =>
    options.method === "DELETE"
      ? Promise.resolve(Response.json({ success: true }))
      : original(url, options);
  await assert.rejects(cleanupPreview(f.options), /still contains PR preview versions/);
});

test("missing credentials and unsafe version identifiers fail before deletion", async () => {
  const missing = fixture();
  missing.options.env = {};
  await assert.rejects(cleanupPreview(missing.options), /CLOUDFLARE/);
  assert.deepEqual(missing.calls, []);
  const unsafe = fixture({ pages: [[version("latest")]] });
  await assert.rejects(cleanupPreview(unsafe.options), /version ID/);
  assert.deepEqual(unsafe.deleted, []);
});

test("sweep removes versions of every closed PR and leaves open PRs", async () => {
  const f = fixture({
    pages: [[version(ids[0]), version(ids[1], 60), version(ids[2], 61)]],
    states: { 60: "open" },
  });
  assert.deepEqual(await sweepPreviews(f.options), { versions: [59, 61], deployments: 0 });
  assert.deepEqual(f.deleted, [ids[0], ids[2]]);
});

test("sweep keeps cleaning other PRs when one PR is blocked, then reports it", async () => {
  const f = fixture({ pages: [[version(ids[0]), version(ids[2], 61)]], active: [ids[0]] });
  await assert.rejects(sweepPreviews(f.options), /PR 59: .*serving live traffic/);
  assert.deepEqual(f.deleted, [ids[2]]);
});

test("sweep keeps only the newest deployment record of each open PR and of its own run", async () => {
  const f = fixture({
    pages: [[]],
    open: ["feat/open"],
    deployments: [
      { id: 1, ref: "feat/open", created_at: "2026-12-02T00:00:00Z" },
      { id: 2, ref: "feat/closed", created_at: "2026-12-03T00:00:00Z" },
      { id: 3, ref: "feat/open", created_at: "2026-12-01T00:00:00Z" },
      { id: 4, ref: "main", created_at: "2026-12-04T00:00:00Z" },
      { id: 5, ref: "main", created_at: "2026-11-30T00:00:00Z" },
    ],
  });
  assert.deepEqual(await sweepPreviews(f.options), { versions: [], deployments: 3 });
  assert.deepEqual(f.removedDeployments, [2, 3, 5]);
});
