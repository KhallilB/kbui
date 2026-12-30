/** Collects root and path-prefixed releases emitted by googleapis/release-please-action@v4. */
exports.collectReleasedTrains = function collectReleasedTrains(outputs) {
  const paths = outputs.paths_released ? JSON.parse(outputs.paths_released) : [];
  const trains = [];
  for (const path of paths) {
    const prefix = path === "." ? "" : `${path}--`;
    if (outputs[`${prefix}release_created`] !== "true") continue;
    const tag_name = outputs[`${prefix}tag_name`];
    const version = outputs[`${prefix}version`];
    if (!tag_name?.trim()) throw new Error(`Missing tag_name for ${path}`);
    if (!version?.trim()) throw new Error(`Missing version for ${path}`);
    trains.push({ path, tag_name, version, is_root: path === "." });
  }
  return trains;
};
