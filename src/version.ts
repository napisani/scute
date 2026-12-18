import manifest from "../package.json" with { type: "json" };

export const SCUTE_VERSION = manifest.version;
