export type Token = {
  $type: string;
  $value: string;
  $extensions?: { "kb.dark"?: string; "kb.forced"?: string };
};
export type TokenTree = { [key: string]: Token | TokenTree };

export type Flat = { id: string; path: string[]; token: Token };

const KEY = /^[A-Za-z0-9_-]+$/;

export function flatten(tree: TokenTree, prefix: string[] = []): Flat[] {
  return Object.entries(tree).flatMap(([key, node]) => {
    if (key.startsWith("$")) return [];
    if (!KEY.test(key)) throw new Error(`Invalid token key "${key}"`);
    const path = [...prefix, key];
    if ("$value" in node) {
      if (typeof node.$value !== "string") {
        throw new Error(`Token ${path.join(".")} has non-string $value`);
      }
      return [{ id: path.join("."), path, token: node as Token }];
    }
    return flatten(node as TokenTree, path);
  });
}

export const varName = (path: string[]) => `--kb-${path.join("-")}`;
