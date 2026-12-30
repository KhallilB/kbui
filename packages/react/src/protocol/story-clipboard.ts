export async function withClipboard(
  writeText: (value: string) => Promise<void>,
  run: () => Promise<void>,
) {
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  try {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    await run();
  } finally {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
}
