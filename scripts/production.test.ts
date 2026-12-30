import { expect, test } from "bun:test";
import { verifyDeployment } from "./verify-production.mts";

const url = "https://kbui.kcb.pro/setup/";
const sha = "a".repeat(40);
function probe(revision: string, type = "text/javascript", status = 200) {
  return verifyDeployment(url, sha, async (path: string) => {
    if (path === url)
      return new Response(
        `<title>Get started — kbui</title><meta name="kbui-revision" content="${revision}"><script type="module" src="/assets/polyfill.js"></script><script type="module" src="/assets/setup.js"></script>`,
      );
    if (path.endsWith("/assets/polyfill.js"))
      return new Response("export {}", { headers: { "content-type": "text/javascript" } });
    expect(path).toBe("https://kbui.kcb.pro/assets/setup.js");
    return new Response("export {}", { status, headers: { "content-type": type } });
  });
}
test("production rejects an older page with the expected title", async () => {
  await expect(probe("b".repeat(40))).rejects.toThrow("revision");
});
test("production rejects HTML or partial responses for the entry script even when the polyfill loads", async () => {
  await expect(probe(sha, "text/html")).rejects.toThrow("asset");
  await expect(probe(sha, "text/javascript", 206)).rejects.toThrow("asset");
  await probe(sha);
});
