const worker = "kbui-site-preview";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

function validVersionId(id) {
  return typeof id === "string" && uuid.test(id);
}

export async function cleanupPreview({
  github,
  context,
  fetch = globalThis.fetch,
  env = process.env,
}) {
  const number = context.payload.number;
  if (!Number.isSafeInteger(number) || number <= 0) throw new Error("Invalid PR number");
  const { data: pr } = await github.rest.pulls.get({ ...context.repo, pull_number: number });
  if (
    pr.state !== "closed" ||
    pr.head.repo?.full_name !== `${context.repo.owner}/${context.repo.repo}`
  ) {
    return false;
  }
  const { request, listVersions, base, versionsPath } = cloudflare({ fetch, env });
  const message = new RegExp(`^PR ${number} [a-f0-9]{40}$`);

  async function listMatchingVersions() {
    const matches = [];
    for (const version of await listVersions()) {
      if (!message.test(version.annotations?.["workers/message"] ?? "")) continue;
      matches.push(version.id);
    }
    return matches;
  }

  // Snapshot all pages before deletion shifts pagination.
  const versions = await listMatchingVersions();
  if (versions.length === 0) return true;
  const { result } = await request(`${base}/scripts/${worker}/deployments`);
  if (!Array.isArray(result?.deployments)) throw new Error("Invalid Cloudflare deployment listing");
  for (const deployment of result.deployments) {
    if (
      !Array.isArray(deployment?.versions) ||
      deployment.versions.length === 0 ||
      deployment.versions.some((version) => !validVersionId(version?.version_id))
    ) {
      throw new Error("Invalid Cloudflare deployment versions");
    }
  }
  const active = new Set(
    result.deployments[0]?.versions.map(({ version_id }) => version_id.toLowerCase()),
  );
  if (versions.some((id) => active.has(id.toLowerCase()))) {
    throw new Error("Refusing to delete a preview version serving live traffic");
  }
  const kept = [];
  for (const id of versions) {
    try {
      await request(`${versionsPath}/${id}`, "DELETE");
    } catch (error) {
      // Cloudflare refuses to delete the newest upload (10339); the next upload supersedes it.
      if (!error.codes?.includes(10339)) throw error;
      kept.push(id);
    }
  }
  if ((await listMatchingVersions()).some((id) => !kept.includes(id)))
    throw new Error("Cloudflare still contains PR preview versions; retry cleanup");
  return true;
}

// The only cleanup path: removes closed PRs' versions and stale GitHub deployment records.
export async function sweepPreviews({
  github,
  context,
  fetch = globalThis.fetch,
  env = process.env,
}) {
  const numbers = new Set();
  for (const version of await cloudflare({ fetch, env }).listVersions()) {
    const match = /^PR (\d+) [a-f0-9]{40}$/.exec(version.annotations?.["workers/message"] ?? "");
    if (match) numbers.add(Number(match[1]));
  }
  const cleaned = [];
  const failures = [];
  for (const number of [...numbers].sort((a, b) => a - b)) {
    try {
      const pr = { repo: context.repo, payload: { number } };
      if (await cleanupPreview({ github, context: pr, fetch, env })) cleaned.push(number);
    } catch (error) {
      failures.push(`PR ${number}: ${error.message}`);
    }
  }
  let deployments = 0;
  try {
    deployments = await sweepDeploymentRecords({ github, context });
  } catch (error) {
    failures.push(`Deployment records: ${error.message}`);
  }
  if (failures.length > 0) throw new Error(`Preview sweep incomplete\n${failures.join("\n")}`);
  return { versions: cleaned, deployments };
}

async function sweepDeploymentRecords({ github, context }) {
  // List records before open PRs: any listed record's PR is then already in the open set.
  const records = await github.paginate(github.rest.repos.listDeployments, {
    ...context.repo,
    environment: "kbui-preview",
    per_page: 100,
  });
  const pulls = await github.paginate(github.rest.pulls.list, {
    ...context.repo,
    state: "open",
    per_page: 100,
  });
  // The sweep's own job also records a deployment on its branch; keep the running one.
  const open = new Set([
    ...pulls.map((pull) => pull.head.ref),
    context.ref.replace(/^refs\/heads\//, ""),
  ]);
  const newest = new Set();
  let removed = 0;
  for (const record of records.toSorted((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (open.has(record.ref) && !newest.has(record.ref)) {
      newest.add(record.ref);
      continue;
    }
    const target = { ...context.repo, deployment_id: record.id };
    await github.rest.repos.createDeploymentStatus({ ...target, state: "inactive" });
    await github.rest.repos.deleteDeployment(target);
    removed++;
  }
  return removed;
}

function cloudflare({ fetch, env }) {
  const account = env.CLOUDFLARE_ACCOUNT_ID;
  const token = env.CLOUDFLARE_API_TOKEN;
  if (!account || !token)
    throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in kbui-preview");
  const base = `/accounts/${encodeURIComponent(account)}/workers`;
  const versionsPath = `${base}/workers/${worker}/versions`;

  async function request(path, method = "GET") {
    const response = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(30_000),
    });
    const body = await response.json();
    if (body?.errors !== undefined && !Array.isArray(body.errors))
      throw new Error("Invalid Cloudflare error list");
    if (!response.ok || response.status === 206 || body?.success !== true || body.errors?.length) {
      const error = new Error(
        `Cloudflare ${method} ${path} failed (${response.status}): ${JSON.stringify(body.errors ?? [])}`,
      );
      error.codes = Array.isArray(body.errors) ? body.errors.map((item) => item?.code) : [];
      throw error;
    }
    return body;
  }

  async function listVersions() {
    const versions = [];
    const perPage = 100;
    const ids = new Set();
    let expectedCount;
    let expectedPages;
    for (let page = 1; ; page++) {
      const body = await request(`${versionsPath}?page=${page}&per_page=${perPage}`);
      if (!Array.isArray(body.result)) throw new Error("Invalid Cloudflare version listing");
      for (const version of body.result) {
        if (!validVersionId(version?.id)) throw new Error("Invalid Cloudflare version ID");
        const id = version.id.toLowerCase();
        if (ids.has(id)) throw new Error("Invalid Cloudflare listing: repeated version ID");
        ids.add(id);
        const message = version.annotations?.["workers/message"];
        if (message !== undefined && typeof message !== "string")
          throw new Error("Invalid Cloudflare version message");
        versions.push(version);
      }
      // Cloudflare may omit total_pages; a short page is then the last.
      const info = body.result_info;
      const total = info?.total_pages;
      const count = info?.total_count;
      const empty = page === 1 && total === 0 && versions.length === 0;
      if (
        (info !== undefined && (!info || typeof info !== "object" || Array.isArray(info))) ||
        (info?.page !== undefined && info.page !== page) ||
        (info?.per_page !== undefined && info.per_page !== perPage) ||
        (expectedPages !== undefined && total !== expectedPages) ||
        (info?.count !== undefined && info.count !== body.result.length) ||
        (count !== undefined &&
          (!Number.isSafeInteger(count) ||
            count < versions.length ||
            (expectedCount !== undefined && count !== expectedCount))) ||
        (total !== undefined && !empty && (!Number.isSafeInteger(total) || total < page))
      ) {
        throw new Error("Invalid Cloudflare version pagination");
      }
      expectedCount ??= count;
      expectedPages ??= total;
      if (total !== undefined ? page >= total : body.result.length < perPage) {
        if (expectedCount !== undefined && versions.length !== expectedCount)
          throw new Error("Incomplete Cloudflare version listing. Retry cleanup.");
        return versions;
      }
    }
  }

  return { request, listVersions, base, versionsPath };
}
