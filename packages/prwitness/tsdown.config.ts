import { defineConfig } from "tsdown";

// One ESM file for the CLI: fewer modules to load at startup. Runtime dependencies stay external (installed by npm).
// dist/cli.js must stay next to ../package.json and ../skills, which the CLI finds relative to itself.
export default defineConfig({
  entry: ["src/cli.ts"],
  format: "esm",
  platform: "node",
  target: "node22",
  sourcemap: true,
  dts: false,
  clean: true,
  fixedExtension: false, // dist/cli.js: the bin path and init's generated commands use it
});
