export function evidenceAllowed(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    url.origin === "https://github.com" &&
    !url.search &&
    !url.hash &&
    !url.username &&
    !url.password &&
    /^\/KhallilB\/kbui\/(?:actions\/runs|releases\/tag|commit|pull|issues)\/[\w.-]+$/.test(
      url.pathname,
    )
  );
}

export function publicCopyIssues(text: string, privateNames: string[]): string[] {
  const issues: string[] = [];
  if (/(?:\/(?:Users|home)\/[\w.-]+\/|~\/\.(?:claude|codex|agents)\/)/.test(text))
    issues.push("local path");
  if (/\bCI token (?:has|expires|is scoped)\b/i.test(text)) issues.push("credential details");
  if (/control\s+room|faceted\s+operations/i.test(text)) issues.push("product wording");
  const folded = text.toLowerCase();
  if (privateNames.some((name) => folded.includes(name.toLowerCase())))
    issues.push("private reference");
  return issues;
}
