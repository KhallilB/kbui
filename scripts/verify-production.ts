import { pathToFileURL } from "node:url";

export async function verifyDeployment(
  url: string,
  revision: string,
  get: (url: string) => Promise<Response> = (path) =>
    fetch(path, { signal: AbortSignal.timeout(15000) }),
) {
  const page = await get(url);
  const html = await page.text();
  if (!page.ok || !html.includes("<title>Get started — kbui</title>"))
    throw new Error("Expected setup page");
  if (!revision || !html.includes(`<meta name="kbui-revision" content="${revision}">`))
    throw new Error("Deployment revision mismatch");
  const src = html.match(/<script\b[^>]*\bsrc=["']([^"']+\.js)["']/i)?.[1];
  if (!src || new URL(src, url).origin !== new URL(url).origin)
    throw new Error("Missing local script asset");
  const asset = await get(new URL(src, url).href);
  if (
    !asset.ok ||
    !/(application|text)\/javascript/i.test(asset.headers.get("content-type") ?? "") ||
    !(await asset.text()).trim()
  )
    throw new Error(`Invalid script asset ${src}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2];
  const sha = process.env.GITHUB_SHA;
  if (!url || !sha) throw new Error("Expected setup URL and GITHUB_SHA");
  await verifyDeployment(url, sha);
}
