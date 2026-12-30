export async function verifyRule(
  label: string,
  expected: string | undefined,
  run: () => Promise<void>,
) {
  if (expected === undefined) return run();
  try {
    await run();
  } catch (error) {
    if (!(error instanceof Error) || error.message !== expected) throw error;
    return;
  }
  throw new Error(`${label} now passes, remove its gap`);
}
