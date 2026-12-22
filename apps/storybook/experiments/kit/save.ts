import { useEffect, useState } from "react";

interface Host {
  use(name: "downloads"): Promise<{
    save(file: { filename: string; data: Blob }): Promise<unknown>;
  } | null>;
}
export type SaveFile = (name: string, data: Blob) => Promise<unknown>;

const byLink: SaveFile = async (name, data) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
};

/** How to save a file here, or null while the host page has not said it may. */
export function useSaveFile() {
  const [save, setSave] = useState<SaveFile | null>(null);
  useEffect(() => {
    const host = (globalThis as { claude?: Host }).claude;
    let gone = false;
    if (!host) setSave(() => byLink);
    else
      host.use("downloads").then(
        (downloads) => {
          if (!gone && downloads)
            setSave(() => (filename: string, data: Blob) => downloads.save({ filename, data }));
        },
        () => {},
      );
    return () => {
      gone = true;
    };
  }, []);
  return save;
}
