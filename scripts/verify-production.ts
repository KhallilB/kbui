import { pathToFileURL } from "node:url";

export async function verifyDeployment(
  url: string,
  revision: string,
  get: (url: string) => Promise<Response> = (path) =>
    fetch(path, { redirect: "error", signal: AbortSignal.timeout(15000) }),
) {
  const page = await get(url);
  const html = await page.text();
  if (page.status !== 200 || !html.includes("<title>Get started — kbui</title>"))
    throw new Error("Expected setup page");
  if (!revision || !html.includes(`<meta name="kbui-revision" content="${revision}">`))
    throw new Error("Deployment revision mismatch");
  const scripts = [...html.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi)];
  if (!scripts.length) throw new Error("Missing local script asset");
  const pageUrl = new URL(url);
  for (const [, src] of scripts) {
    const script = src && new URL(src, pageUrl);
    if (!script || script.origin !== pageUrl.origin)
      throw new Error(`Expected a local script asset: ${src}`);
    const asset = await get(script.href);
    if (
      asset.status !== 200 ||
      !/^(application|text)\/javascript(?:;|$)/i.test(asset.headers.get("content-type") ?? "") ||
      !(await asset.text()).trim()
    )
      throw new Error(`Invalid script asset ${src}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2];
  const sha = process.env.GITHUB_SHA;
  if (!url || !sha) throw new Error("Expected setup URL and GITHUB_SHA");
  await verifyDeployment(url, sha);
}
